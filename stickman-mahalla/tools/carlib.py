#!/usr/bin/env python3
"""Mashina generatori uchun umumiy kutubxona (numpy + scikit-image + meshoptimizer).

G'oya: mashina korpusi SDF (signed distance field) bilan ta'riflanadi -> marching cubes -> silliq setka.
So'ng setka "hudud funksiyalari" bilan aniq (iso-chiziq bo'ylab) bo'laklarga kesiladi: eshik, kapot, bagaj,
oyna, chiroq... Harakatlanuvchi panellarga qalinlik (ichki qobiq) beriladi.
"""
import json
import struct
import numpy as np
import meshoptimizer as mo
from skimage.measure import marching_cubes

# ------------------------------------------------------------------ SDF yordamchilari


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def rrect(px, py, cx, cy, hx, hy, r):
    """yumaloq to'rtburchak (2D) masofasi"""
    r = np.minimum(r, np.minimum(hx, hy))
    qx = np.abs(px - cx) - (hx - r)
    qy = np.abs(py - cy) - (hy - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def rbox(x, y, z, c, h, r):
    """yumaloq quti (3D)"""
    qx = np.abs(x - c[0]) - (h[0] - r)
    qy = np.abs(y - c[1]) - (h[1] - r)
    qz = np.abs(z - c[2]) - (h[2] - r)
    return (np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
            + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r)


def ellipsoid(x, y, z, c, r):
    px, py, pz = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]
    k0 = np.sqrt(px * px + py * py + pz * pz)
    k1 = np.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def capsule(x, y, z, a, b, r):
    a = np.asarray(a, float)
    b = np.asarray(b, float)
    pa = np.stack([x - a[0], y - a[1], z - a[2]], -1)
    ba = b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    d = pa - h[..., None] * ba
    return np.sqrt((d ** 2).sum(-1)) - r


def torus_x(x, y, z, c, R, r):
    """o'qi x bo'ylab bo'lgan halqa"""
    q = np.hypot(y - c[1], z - c[2]) - R
    return np.hypot(q, x - c[0]) - r


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ setka olish


def mesh_sdf(fn, lo, hi, h, chunk=40):
    """fn(X,Y,Z)->d.  Qaytaradi: V (n,3), F (m,3), outward-oriented."""
    xs = np.arange(lo[0], hi[0] + h, h)
    ys = np.arange(lo[1], hi[1] + h, h)
    zs = np.arange(lo[2], hi[2] + h, h)
    vol = np.empty((len(xs), len(ys), len(zs)), np.float32)
    Y, Z = np.meshgrid(ys, zs, indexing='ij')
    for i in range(0, len(xs), chunk):
        xc = xs[i:i + chunk]
        X = xc[:, None, None] * np.ones((1, len(ys), len(zs)))
        Yb = np.broadcast_to(Y[None], X.shape)
        Zb = np.broadcast_to(Z[None], X.shape)
        vol[i:i + chunk] = fn(X, Yb, Zb).astype(np.float32)
    V, F, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h))
    V = V + np.array([xs[0], ys[0], zs[0]])
    V = V.astype(np.float64)
    F = F.astype(np.int64)
    # yo'nalishni tekshirish: yuza normali gradient bilan mos bo'lishi kerak
    e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]
    fn_ = np.cross(e1, e2)
    cen = V[F].mean(1)
    g = grad(fn, cen)
    if (np.einsum('ij,ij->i', fn_, g) > 0).mean() < 0.5:
        F = F[:, ::-1].copy()
    return V, F


def grad(fn, P, eps=0.004):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    gx = fn(x + eps, y, z) - fn(x - eps, y, z)
    gy = fn(x, y + eps, z) - fn(x, y - eps, z)
    gz = fn(x, y, z + eps) - fn(x, y, z - eps)
    g = np.stack([gx, gy, gz], -1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def project(fn, P, it=2):
    """nuqtalarni SDF yuzasiga yaqinlashtirish (Nyuton)"""
    for _ in range(it):
        d = fn(P[:, 0], P[:, 1], P[:, 2])
        P = P - grad(fn, P)[:] * d[:, None]
    return P


def normals_sdf(fn, P):
    return grad(fn, P)


def face_normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def vertex_normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    acc = np.zeros_like(V)
    for k in range(3):
        np.add.at(acc, F[:, k], n)
    return acc / np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12)


# ------------------------------------------------------------------ kesish


class Mesh:
    """V positions, F faces; N va C ixtiyoriy atributlar"""

    def __init__(self, V, F, N=None):
        self.V = np.asarray(V, float)
        self.F = np.asarray(F, np.int64)
        self.N = N

    def compact(self):
        if len(self.F) == 0:
            return Mesh(np.zeros((0, 3)), np.zeros((0, 3), np.int64), np.zeros((0, 3)))
        used = np.unique(self.F)
        remap = -np.ones(len(self.V), np.int64)
        remap[used] = np.arange(len(used))
        N = self.N[used] if self.N is not None else None
        return Mesh(self.V[used], remap[self.F], N)

    @property
    def tris(self):
        return len(self.F)


def clip_mesh(V, F, f, level=0.0):
    """f (har vertexda skalyar). f>=level -> 'ichki'.  Qaytaradi: V2 (yangi vertexlar bilan), F_in, F_out."""
    f = f - level
    inside = f >= 0
    ins = inside[F]
    cnt = ins.sum(1)
    Fin = [F[cnt == 3]]
    Fout = [F[cnt == 0]]
    mixed = np.nonzero((cnt == 1) | (cnt == 2))[0]
    newV = []
    cache = {}
    nv0 = len(V)

    def edge(a, b):
        key = (a, b) if a < b else (b, a)
        r = cache.get(key)
        if r is None:
            fa, fb = f[a], f[b]
            t = fa / (fa - fb)
            p = V[a] + t * (V[b] - V[a])
            r = nv0 + len(newV)
            newV.append(p)
            cache[key] = r
        return r

    tin, tout = [], []
    for ti in mixed:
        a, b, c = F[ti]
        ia, ib, ic = ins[ti]
        if cnt[ti] == 1:
            # bitta ichki vertex
            if ib:
                a, b, c = b, c, a
            elif ic:
                a, b, c = c, a, b
            ab, ac = edge(a, b), edge(a, c)
            tin.append((a, ab, ac))
            tout.append((ab, b, c))
            tout.append((ab, c, ac))
        else:
            # bitta tashqi vertex
            if not ia:
                a, b, c = b, c, a
            elif not ib:
                a, b, c = c, a, b
            # endi c tashqarida, a,b ichkarida
            bc, ca = edge(b, c), edge(c, a)
            tin.append((a, b, bc))
            tin.append((a, bc, ca))
            tout.append((c, ca, bc))
    V2 = np.vstack([V] + [np.array(newV)]) if newV else V
    if tin:
        Fin.append(np.array(tin, np.int64))
    if tout:
        Fout.append(np.array(tout, np.int64))
    return V2, np.vstack(Fin), np.vstack(Fout)


def clip_by(mesh, f_of_points, level=0.0, fn=None):
    """mesh ni f_of_points(P)>=level bo'yicha ikkiga ajratadi. Yangi vertexlar SDF yuzasiga yopishtiriladi."""
    V = mesh.V
    f = f_of_points(V)
    V2, Fi, Fo = clip_mesh(V, mesh.F, f, level)
    if fn is not None and len(V2) > len(V):
        newp = project(fn, V2[len(V):], 1)
        V2 = V2.copy()
        V2[len(V):] = newp
    return Mesh(V2, Fi).compact(), Mesh(V2, Fo).compact()


# ------------------------------------------------------------------ qalinlik (ichki qobiq)


def boundary_edges(F):
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    key = np.sort(e, axis=1)
    k = key[:, 0] * (key.max() + 1) + key[:, 1]
    u, inv, cnt = np.unique(k, return_inverse=True, return_counts=True)
    single = cnt[inv] == 1
    return e[single]  # yo'nalishli (tri bo'yicha)


def thicken(V, N, F, t, keep=None):
    """tashqi bo'lak uchun ichki nusxa (normal bo'ylab -t) va qirralar.
    Qaytaradi: (Vi, Ni, Fi)  ichki yuza (teskari yo'nalish)
               (Vs, Ns, Fs)  qirra devorlari (alohida vertexlar, tekis normal)"""
    Vi = V - N * t
    Fi = F[:, ::-1].copy()
    be = boundary_edges(F)
    if keep is not None and len(be):
        mid = (V[be[:, 0]] + V[be[:, 1]]) / 2
        be = be[keep(mid)]
    Vs, Ns, Fs = [], [], []
    k = 0
    for a, b in be:
        p0, p1, p2, p3 = V[a], V[b], Vi[b], Vi[a]
        nn = np.cross(p3 - p0, p1 - p0)
        l = np.linalg.norm(nn)
        if l < 1e-14:
            continue
        nn = nn / l
        Vs += [p0, p1, p2, p3]
        Ns += [nn, nn, nn, nn]
        Fs += [(k, k + 2, k + 1), (k, k + 3, k + 2)]
        k += 4
    if not Vs:
        return Vi, -N, Fi, np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), np.int64)
    return Vi, -N, Fi, np.array(Vs), np.array(Ns), np.array(Fs, np.int64)


# ------------------------------------------------------------------ soddalashtirish


def simplify_sloppy(V, F, tris, err=0.5):
    """topologiyaga qaramaydigan qo'pol soddalashtirish (qorong'i/ingichka detallar uchun)"""
    if len(F) <= tris:
        return V, F
    dst = np.zeros(len(F) * 3, np.uint32)
    P = np.ascontiguousarray(V, np.float32)
    n = mo.simplify_sloppy(dst, F.astype(np.uint32).ravel(), P, target_index_count=tris * 3, target_error=err)
    m = Mesh(V, dst[:n].reshape(-1, 3).astype(np.int64)).compact()
    return m.V, m.F


def simplify(V, F, tris, err=0.01, lock=True):
    if len(F) <= tris:
        return V, F
    opt = mo.SIMPLIFY_PRUNE | (mo.SIMPLIFY_LOCK_BORDER if lock else 0)
    dst = np.zeros(len(F) * 3, np.uint32)
    P = np.ascontiguousarray(V, np.float32)
    n = mo.simplify(dst, F.astype(np.uint32).ravel(), P, target_index_count=tris * 3, target_error=err, options=opt)
    Fn = dst[:n].reshape(-1, 3).astype(np.int64)
    m = Mesh(V, Fn).compact()
    return m.V, m.F


# ------------------------------------------------------------------ yig'ish


def merge(meshes):
    """[(V,N,C,F)] -> birlashgan"""
    Vs, Ns, Cs, Fs = [], [], [], []
    off = 0
    for V, N, C, F in meshes:
        Vs.append(V)
        Ns.append(N)
        Cs.append(C)
        Fs.append(F + off)
        off += len(V)
    if not Vs:
        return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), np.int64)
    return np.vstack(Vs), np.vstack(Ns), np.vstack(Cs), np.vstack(Fs)


def lathe(profile, seg, axis_x=True, closed=False):
    """profile: [(r, x)] (radius, o'q bo'ylab joy). Aylantirib setka yasaydi. Qaytaradi V, N, F (tashqi normal)."""
    prof = np.asarray(profile, float)
    m = len(prof)
    # profil tangenslari -> normal (r, x) tekisligida
    tang = np.gradient(prof, axis=0)
    nrm = np.stack([tang[:, 1], -tang[:, 0]], -1)  # (dr, dx) -> (dx, -dr)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    V, N = [], []
    for s in range(seg + 1):
        a = 2 * np.pi * s / seg
        ca, sa = np.cos(a), np.sin(a)
        for i in range(m):
            r, x = prof[i]
            V.append((x, r * ca, r * sa))
            N.append((nrm[i, 1], nrm[i, 0] * ca, nrm[i, 0] * sa))
    V = np.array(V)
    N = np.array(N)
    F = []
    for s in range(seg):
        for i in range(m - 1):
            a = s * m + i
            b = a + 1
            c = a + m
            d = c + 1
            F.append((a, c, b))
            F.append((b, c, d))
    return V, N, np.array(F, np.int64)


# ------------------------------------------------------------------ eksport


def pack_parts(parts, path, meta):
    """parts: [{name, mat, group, lod, V, N, C, F}]  -> SMC1 fayl"""
    blob = bytearray()
    plist = []

    def align():
        while len(blob) % 4:
            blob.append(0)

    for p in parts:
        V, N, C, F = p['V'], p['N'], p['C'], p['F']
        if len(F) == 0:
            continue
        # 65k dan oshsa bo'lamiz
        if len(V) > 65000:
            raise ValueError('qism juda katta: %s %d' % (p['name'], len(V)))
        mn = V.min(0)
        ext = np.maximum(V.max(0) - mn, 1e-6)
        q = np.round((V - mn) / ext * 65535).astype(np.uint16)
        n8 = np.round(np.clip(N, -1, 1) * 127).astype(np.int8)
        c8 = np.round(np.clip(C, 0, 1) * 255).astype(np.uint8)
        align()
        op = len(blob)
        blob += q.tobytes()
        align()
        on = len(blob)
        blob += n8.tobytes()
        align()
        oc = len(blob)
        blob += c8.tobytes()
        align()
        oi = len(blob)
        blob += F.astype(np.uint16).tobytes()
        plist.append(dict(name=p['name'], mat=p['mat'], group=p['group'], lod=p['lod'], nv=int(len(V)), ni=int(F.size),
                          min=[float(v) for v in mn], ext=[float(v) for v in ext],
                          off=dict(p=op, n=on, c=oc, i=oi)))
    meta = dict(meta)
    meta['parts'] = plist
    js = json.dumps(meta, separators=(',', ':')).encode()
    while (12 + len(js)) % 4:
        js += b' '
    with open(path, 'wb') as f:
        f.write(b'SMC1' + struct.pack('<I', len(js)) + js + bytes(blob))
    return len(js) + len(blob)


def write_debug_glb(parts, path, colors=None):
    """tekshirish uchun: har bir qism alohida primitive"""
    mats = {}
    prims = []
    blob = bytearray()
    views, accs = [], []

    def add(arr, target, ctype, typ, mn=None, mx=None):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=arr.nbytes, target=target))
        blob.extend(arr.tobytes())
        a = dict(bufferView=len(views) - 1, componentType=ctype, count=int(len(arr)) if typ != 'SCALAR' else int(arr.size), type=typ)
        if mn is not None:
            a['min'], a['max'] = mn, mx
        accs.append(a)
        return len(accs) - 1

    matdefs = []
    for p in parts:
        V, N, C, F = p['V'], p['N'], p['C'], p['F']
        if len(F) == 0:
            continue
        mk = p['mat']
        if mk not in mats:
            mats[mk] = len(matdefs)
            m = dict(name=mk, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0.3, roughnessFactor=0.35), doubleSided=True)
            if mk == 'glass':
                m['pbrMetallicRoughness'].update(baseColorFactor=[0.05, 0.08, 0.1, 0.4], metallicFactor=0.1, roughnessFactor=0.05)
                m['alphaMode'] = 'BLEND'
            if mk == 'lamp':
                m['emissiveFactor'] = [0.15, 0.15, 0.1]
            matdefs.append(m)
        pa = add(V.astype(np.float32), 34962, 5126, 'VEC3', V.min(0).tolist(), V.max(0).tolist())
        na = add(N.astype(np.float32), 34962, 5126, 'VEC3')
        ca = add(C.astype(np.float32), 34962, 5126, 'VEC3')
        ia = add(F.astype(np.uint32).ravel(), 34963, 5125, 'SCALAR')
        prims.append(dict(attributes=dict(POSITION=pa, NORMAL=na, COLOR_0=ca), indices=ia, material=mats[mk]))
    gl = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)],
              meshes=[dict(primitives=prims)], materials=matdefs, accessors=accs, bufferViews=views,
              buffers=[dict(byteLength=len(blob))])
    js = json.dumps(gl).encode()
    while len(js) % 4:
        js += b' '
    while len(blob) % 4:
        blob.append(0)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
