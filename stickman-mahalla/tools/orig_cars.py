#!/usr/bin/env python3
"""ASL mashinalar: zip (Stickman Mahalla v2.8) ichidagi asl mashina setkalarini SMC1 aktivlariga aylantiradi.

Asl setkalar (orig_cars_data.json): har biri ~7-9k uchburchak, vertex ranglari (liveriya, panjara, chiroqlar, g'ildirak
disklari, salon) pishirilgan. Bu skript ularni o'zgartirmasdan:
  * materiallarga ajratadi: paint (rang bilan bo'yaladigan oq/kumush qismlar), trim (qora/plastik/liveriya), lamp, glass;
  * eshiklar, kapot va bagajni aniq kesish bilan alohida (ochiladigan) panellarga ajratadi, ichiga qorong'i "tub" qo'yadi;
  * uzoq masofa uchun LOD1/LOD2 (soddalashtirilgan) yasaydi.
Ishlatish:  python3 tools/orig_cars.py [kind ...] --outdir site/models/cars/asl
"""
import os
import sys
import json
import base64
import argparse
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from carlib import Mesh, clip_mesh, boundary_edges, simplify, simplify_sloppy, pack_parts, write_debug_glb, merge  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
KINDS = ['malibu', 'pone', 'gt3a', 'gt3b', 'rbr']
NAMES = dict(malibu='Malibu', pone='Project One', gt3a='AMG GT3', gt3b='AMG GT3 II', rbr='Red Bull AMG')


def decode(k):
    D = json.load(open(os.path.join(HERE, 'orig_cars_data.json')))
    r = D[k]
    u = base64.b64decode(r['b'])
    nv, ni, ng = np.frombuffer(u[:12], np.uint32)
    o = 12
    p = np.frombuffer(u, np.int16, nv * 3, o).reshape(-1, 3) / float(r['q'])
    o += nv * 6
    n = np.frombuffer(u, np.int8, nv * 3, o).reshape(-1, 3) / 127.0
    o += nv * 3
    c = np.frombuffer(u, np.uint8, nv * 3, o).reshape(-1, 3) / 255.0
    o += nv * 3
    ix = np.frombuffer(u, np.uint16, ni + ng, o).astype(np.int64)
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    return p, n, c ** 2.2, ix[:ni].reshape(-1, 3), ix[ni:].reshape(-1, 3), float(r['h'])


# ------------------------------------------------------------------ materiallarga ajratish
def classify(c, F):
    """har bir uchburchak uchun 'paint' | 'trim' | 'lamp' (rang bo'yicha)"""
    tc = (c[F].mean(1)) ** (1 / 2.2)           # sRGB
    mx, mn = tc.max(1), tc.min(1)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    lum = tc.mean(1)
    lamp = (mx > 0.40) & (sat > 0.80)
    paint = (lum > 0.40) & (sat < 0.5) & ~lamp
    cls = np.where(lamp, 'lamp', np.where(paint, 'paint', 'trim'))
    return cls


def paint_gain(c, F, cls):
    """bo'yoq rangi: asl vertex ranglari ~0.4 chiziqli (kulrang) -> tint bilan ko'paytirilganda qorong'i chiqadi; normallaymiz"""
    m = cls == 'paint'
    if not m.any():
        return 1.0
    lum = c[F[m]].mean(2).ravel()
    return 0.92 / max(np.percentile(lum, 90), 0.05)


# ------------------------------------------------------------------ kesish (atributlari bilan)
def pack9(p, n, c):
    return np.hstack([p, n, c])


def clip9(V9, F, f_of_points, level=0.0):
    """V9 (nv,9) = [p, n, c]; f(P)>=level 'ichki'. Atributlar chiziqli interpolyatsiya qilinadi."""
    f = f_of_points(V9[:, :3])
    V2, Fi, Fo = clip_mesh(V9, F, f, level)
    V2 = V2.copy()
    nn = V2[:, 3:6]
    V2[:, 3:6] = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-6)
    return V2, Fi, Fo


def compact9(V9, F):
    if len(F) == 0:
        return np.zeros((0, 9)), np.zeros((0, 3), np.int64)
    used = np.unique(F)
    remap = -np.ones(len(V9), np.int64)
    remap[used] = np.arange(len(used))
    return V9[used], remap[F]


def box_f(lo, hi):
    """qutiga nisbatan 'ichki' = musbat (eng yaqin chegaragacha masofa, taxminiy)"""
    lo = np.array(lo, float)
    hi = np.array(hi, float)

    def f(P):
        return np.minimum(P - lo, hi - P).min(1)
    return f


# ------------------------------------------------------------------ yig'ish
def mk_part(name, mat, group, V9, F, lod=0, cg=1.0):
    V9, F = compact9(V9, F)
    if len(F) == 0:
        return None
    C = np.clip(V9[:, 6:9] * cg, 0, 1)
    return dict(name=name, mat=mat, group=group, lod=lod, V=V9[:, :3], N=V9[:, 3:6], C=C, F=F)


def split_mats(V9, F, cls, glass, group, prefix, cg, lod=0):
    """F ni cls bo'yicha ajratib partlar ro'yxati; glass = (Vg, Fg) yoki None"""
    out = []
    for mat in ('paint', 'trim', 'lamp'):
        m = cls == mat
        if m.any():
            p = mk_part('%s_%s' % (prefix, mat), mat, group, V9, F[m], lod, cg if mat == 'paint' else 1.0)
            if p:
                out.append(p)
    if glass is not None and len(glass[1]):
        g = glass[0].copy()
        g[:, 6:9] = (0.16, 0.26, 0.34)
        p = mk_part('%s_glass' % prefix, 'glass', group, g, glass[1], lod)
        if p:
            out.append(p)
    return out


def decimate(parts, ratio, lod, err=0.02, floor=120):
    """LOD: har bir bo'lakni (mat bo'yicha) soddalashtirish; atributlar eng yaqin vertexdan"""
    out = []
    for p in parts:
        n0 = len(p['F'])
        tgt = max(floor, int(n0 * ratio))
        if p['mat'] == 'glass':
            tgt = max(40, int(n0 * ratio * 0.7))
        V, F = p['V'], p['F']
        if n0 > tgt:
            V2, F2 = simplify(V, F, tgt, err, False)
            if len(F2) > 1.6 * tgt:
                V2, F2 = simplify_sloppy(V, F, tgt, err * 4)
        else:
            V2, F2 = V, F
        if len(F2) == 0:
            continue
        if V2 is V:
            out.append(dict(p, lod=lod))
            continue
        t = cKDTree(V)
        _, i = t.query(V2)
        N2 = p['N'][i]
        C2 = p['C'][i]
        out.append(dict(name=p['name'], mat=p['mat'], group=p['group'], lod=lod, V=V2, N=N2, C=C2, F=F2))
    return out


def merge_by_mat(parts, lod):
    buckets = {}
    for p in parts:
        buckets.setdefault((p['group'], p['mat']), []).append(p)
    out = []
    for (g, mat), lst in buckets.items():
        V, N, C, F = merge([(p['V'], p['N'], p['C'], p['F']) for p in lst])
        out.append(dict(name='%s_%s' % (g, mat), mat=mat, group=g, lod=lod, V=V, N=N, C=C, F=F))
    return out


# ------------------------------------------------------------------ panellar
def _walls(V, Vi, F, col):
    """yamoq chegarasi bo'ylab devor (yamoq -> surilgan nusxa)"""
    be = boundary_edges(F)
    Vs, Fs = [], []
    k = 0
    for a, b in be:
        p0, p1, p2, p3 = V[a], V[b], Vi[b], Vi[a]
        nn = np.cross(p3 - p0, p1 - p0)
        l = np.linalg.norm(nn)
        if l < 1e-12:
            continue
        nn /= l
        for q in (p0, p1, p2, p3):
            Vs.append(np.concatenate([q, nn, col]))
        Fs += [(k, k + 2, k + 1), (k, k + 3, k + 2)]
        k += 4
    if not Fs:
        return np.zeros((0, 9)), np.zeros((0, 3), np.int64)
    return np.array(Vs), np.array(Fs, np.int64)


def shifted(V9, F, d, ratio, col, flip_n):
    """yamoqning d vektor bo'ylab surilgan (soddalashtirilgan) nusxasi + chegara devorlari. d - butun panel uchun bitta
    yo'nalish (asl normallar g'ijim, shuning uchun ularga tayanmaymiz)."""
    V, N = V9[:, :3], V9[:, 3:6]
    Vi, Fi = V, F
    tgt = max(24, int(len(F) * ratio))
    if len(F) > tgt:
        Vi, Fi = simplify(V, F, tgt, 0.03, True)
        if len(Fi) > 1.8 * tgt:
            Vi, Fi = simplify_sloppy(V, F, tgt, 0.1)
    Vs = Vi + np.asarray(d, float)
    nn = np.tile(-np.asarray(d, float) / np.linalg.norm(d), (len(Vs), 1)) * (1 if not flip_n else -1)
    body = np.hstack([Vs, nn, np.tile(col, (len(Vs), 1))])
    # devorlar: asl (soddalashtirilmagan) chegaradan surilganiga
    wv, wf = _walls(V, V + np.asarray(d, float), F, col)
    off = len(body)
    return np.vstack([body, wv]) if len(wv) else body, (np.vstack([Fi, wf + off]) if len(wf) else Fi)


def recolor(p, n, c, F, mask, col):
    """mask bo'yicha uchburchaklarni alohida vertexlarga ajratib, rangini col ga almashtiradi"""
    idx = np.nonzero(mask)[0]
    if not len(idx):
        return p, n, c, F
    old = F[idx].ravel()
    nv0 = len(p)
    p2 = np.vstack([p, p[old]])
    n2 = np.vstack([n, n[old]])
    c2 = np.vstack([c, np.tile(col, (len(old), 1))])
    F2 = F.copy()
    F2[idx] = (nv0 + np.arange(len(old))).reshape(-1, 3)
    return p2, n2, c2, F2


def fix_malibu(p, n, c, F):
    """asl Malibu ning yon, kapot va bagaj sirtlari qora bo'lib qolgan (g'ijimlangan asl ma'lumot): oq bo'yoqqa qaytaramiz"""
    P = p[F]
    cen = P.mean(1)
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
    lum = (c[F].mean(1) ** (1 / 2.2)).mean(1)
    dark = lum < 0.2
    side = (np.abs(fn[:, 0]) > 0.45) & (np.abs(cen[:, 0]) > 0.62) & (cen[:, 1] > 0.30) & (cen[:, 1] < 1.0) & (np.abs(cen[:, 2]) < 1.3)
    hood = (np.abs(fn[:, 1]) > 0.5) & (cen[:, 1] > 0.6) & (cen[:, 2] > 0.9) & (cen[:, 2] < 1.95) & (np.abs(cen[:, 0]) < 0.8)
    trunk = (np.abs(fn[:, 1]) > 0.5) & (cen[:, 1] > 0.7) & (cen[:, 2] < -1.4) & (cen[:, 2] > -2.25) & (np.abs(cen[:, 0]) < 0.8)
    m = dark & (side | hood | trunk)
    return recolor(p, n, c, F, m, np.array([0.7, 0.7, 0.72]))


FIXES = dict(malibu=fix_malibu)


def build(kind, spec, verbose=True):
    p, n, c, F, G, h = decode(kind)
    if kind in FIXES:
        p, n, c, F = FIXES[kind](p, n, c, F)
    cls = classify(c, F)
    cg = paint_gain(c, F, cls)
    V9 = pack9(p, n, c)
    parts = []
    panels = {}
    rest_V, rest_F, rest_cls = V9, F, cls
    glass_V, glass_F = V9, G
    for nm, box, pivot, axis, angle in spec.get('panels', []):
        f = box_f(*box)
        Vc, Fin, Fout = clip9(rest_V, rest_F, f, 0.0)
        rest_V, rest_F = Vc, Fout
        cin = classify(Vc[:, 6:9], Fin) if len(Fin) else np.array([])
        Vg, Gin, Gout = clip9(glass_V, glass_F, f, 0.0)
        glass_V, glass_F = Vg, Gout
        parts += split_mats(Vc, Fin, cin, (Vg, Gin), nm, nm, cg)
        panels[nm] = dict(pivot=list(map(float, pivot)), axis=list(map(float, axis)), angle=float(angle))
        inward = -np.sign(box[0][0] + box[1][0]) * np.array([1.0, 0, 0]) if nm.startswith('door') else np.array([0, -1.0, 0])
        Vt, Ft = shifted(Vc, Fin, inward * spec.get('panel_t', 0.05), 0.35, np.array((0.03, 0.03, 0.035)), True)
        mp = mk_part(nm + '_in', 'trim', nm, Vt, Ft)
        if mp:
            parts.append(mp)
        Vl, Fl = shifted(Vc, Fin, inward * spec.get('liner_d', 0.20), 0.2, np.array((0.02, 0.02, 0.025)), False)
        mp = mk_part(nm + '_tub', 'trim', 'body', Vl, Fl)
        if mp:
            parts.append(mp)
    rest_cls = classify(rest_V[:, 6:9], rest_F)
    parts += split_mats(rest_V, rest_F, rest_cls, (glass_V, glass_F), 'body', 'body', cg)
    return dict(parts=parts, panels=panels, h=h, V=p, cg=cg)


def far_lods(B):
    """yopiq mashina uchun LOD1/LOD2 (panellar bilan birga, hammasi bitta guruhda)"""
    solid = []
    for p in B['parts']:
        if p['name'].endswith('_in') or p['name'].endswith('_tub'):
            continue
        solid.append(dict(p, group='body'))
    L1 = decimate(solid, 0.42, 1)
    L2 = decimate(solid, 0.13, 2, err=0.05, floor=60)
    return merge_by_mat(L1, 1) + merge_by_mat(L2, 2)


def export(kind, spec, outdir):
    B = build(kind, spec)
    near = B['parts']
    # yaqin bo'laklar: har bir (guruh, mat) bo'yicha birlashtirish
    near_m = []
    buckets = {}
    for p in near:
        buckets.setdefault((p['group'], p['mat']), []).append(p)
    for (g, mat), lst in buckets.items():
        V, N, C, F = merge([(q['V'], q['N'], q['C'], q['F']) for q in lst])
        near_m.append(dict(name='%s_%s' % (g, mat), mat=mat, group=g, lod=0, V=V, N=N, C=C, F=F))
    far = far_lods(B)
    h = B['h']
    sc = min(0.7, (spec.get('roof', h) - 0.35) / 1.85)
    meta = dict(id=kind, name=NAMES[kind], len=2.3, width=float(np.abs(B['V'][:, 0]).max() * 2),
                height=round(spec.get('roof', h), 3), sc=round(sc, 3), by=0.3, camY=round(0.3 + 1.7 * sc, 3),
                wheels=dict(R=0.33, zf=spec.get('zf', 1.36), zr=spec.get('zr', -1.3), x=0.9, w=0.22),
                panels=B['panels'], orig=True)
    os.makedirs(outdir, exist_ok=True)
    n1 = pack_parts(near_m, os.path.join(outdir, kind + '_near.bin'), dict(meta, kind='near'))
    n2 = pack_parts(far, os.path.join(outdir, kind + '_far.bin'), dict(meta, kind='far'))
    tn = sum(len(p['F']) for p in near_m)
    t1 = sum(len(p['F']) for p in far if p['lod'] == 1)
    t2 = sum(len(p['F']) for p in far if p['lod'] == 2)
    print('%-7s near %6.0f KB (%5d tri)  far %5.0f KB (LOD1 %d, LOD2 %d)' % (kind, n1 / 1024, tn, n2 / 1024, t1, t2))
    return B, near_m, far


SPECS = {k: {} for k in KINDS}
try:
    from orig_specs import SPECS  # noqa: E402,F811
except ImportError:
    pass

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('kinds', nargs='*')
    ap.add_argument('--outdir', default=os.path.join(HERE, '..', 'site', 'models', 'cars', 'asl'))
    ap.add_argument('--glb')
    ap.add_argument('--lod', type=int, default=0)
    a = ap.parse_args()
    for k in (a.kinds or KINDS):
        B, near, far = export(k, SPECS.get(k, {}), a.outdir)
        if a.glb:
            use = near if a.lod == 0 else [p for p in far if p['lod'] == a.lod]
            write_debug_glb(use, a.glb.replace('.glb', '_%s.glb' % k))
