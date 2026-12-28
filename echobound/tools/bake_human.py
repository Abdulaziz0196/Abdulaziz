"""MakeHuman (CC0) ma'lumotidan qishki kiyimli, skeletli odam yig'adi.
Foydalanish: python3 tools/bake_human.py <ara3d-data/assets papkasi>
Ma'lumot: `npm pack ara3d-data` (CC0-1.0). Natija: client/assets/human-{m,f}.bin va .webp
"""
import gzip, io, json, os, struct, sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'client', 'assets')
T = {'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1', 'Float32Array': '<f4'}
def pack(name):
    b = gzip.open(os.path.join(SRC, name)).read(); n = struct.unpack('<I', b[4:8])[0]; j = json.loads(b[8:8 + n]); o = 8 + n
    return j['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], o + a['offset']) for a in j['arrays']}
META, BASE = pack('base.pack'); TM, TA = pack('targets.pack')
BONES = [b['name'] for b in META['bones']]; PARENT = {b['name']: b['parent'] for b in META['bones']}
JN = ['hips', 'spine', 'chest', 'neck', 'head'] + [n + s for s in 'LR' for n in ('clav', 'up', 'lo', 'hand', 'thigh', 'shin', 'foot')]
JI = {n: i for i, n in enumerate(JN)}
def collapse(b):
    s = b[-1] if b[-2:] in ('.L', '.R') else ''
    while b:
        k = b.split('.')[0]
        for pre, to in (('spine05', 'hips'), ('spine04', 'spine'), ('spine03', 'spine'), ('spine0', 'chest'), ('breast', 'chest'), ('neck', 'neck'), ('head', 'head'), ('root', 'hips'), ('pelvis', 'hips')):
            if k.startswith(pre): return JI[to]
        for pre, to in (('clavicle', 'clav'), ('shoulder', 'clav'), ('upperarm', 'up'), ('lowerarm', 'lo'), ('wrist', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot')):
            if k.startswith(pre): return JI[to + s]
        b = PARENT[b]
CMAP = np.array([collapse(b) for b in BONES])
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def rot(axis, a):
    x, y, z = unit(np.asarray(axis, float)); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[x*x*C+c, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, y*y*C+c, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, z*z*C+c]])
def align(a, b):
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float)); return rot(np.cross(a, b), np.arccos(np.clip(a @ b, -1, 1)))
def normals(P, F):
    n = np.zeros_like(P); f = np.cross(P[F[:, 2]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 1]])
    for k in range(4): np.add.at(n, F[:, k], f)
    return unit(n)
def smooth(P, F, it, lam=.5, fix=None):
    e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]), 1), axis=0); e = e[e[:, 0] != e[:, 1]]
    d = np.bincount(e.ravel(), minlength=len(P)).astype(float)[:, None]; P = P.copy()
    for _ in range(it):
        s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]]); np.add.at(s, e[:, 1], P[e[:, 0]])
        Q = np.where(d > 0, P + lam * (s / np.maximum(d, 1) - P), P)
        if fix is not None: Q[fix] = P[fix]
        P = Q
    return P
def boundary(F):
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]); E = E[E[:, 0] != E[:, 1]]
    k = np.sort(E, 1); _, inv, cnt = np.unique(k, axis=0, return_inverse=True, return_counts=True); return E[cnt[inv.ravel()] == 1]

def bake(tag, sex, mix, skin, brow, muscle, extra, beard=0):
    P = BASE['positions'].reshape(-1, 3).astype(float).copy()
    def morph(name, w):
        o, n, s = TM['targets'][name][:3]; a = {k: v[o:o + n] for k, v in TA.items()}
        d = np.stack([(a[c + 'lo'].astype(np.uint16) | (a[c + 'hi'].astype(np.uint16) << 8)).astype(np.int16).cumsum().astype(np.int16) for c in 'xyz'], 1) * s # qiymatlar ketma-ket farq ko'rinishida
        P[a['idx'].astype(int).cumsum()] += d * w
    for race, w in mix.items(): morph(f'macrodetails/{race}-{sex}-young', w)
    for t in TM['targets']:
        if t.endswith(f'universal-{sex}-young-averagemuscle-averageweight'): morph(t, 1 - muscle)
        if t.endswith(f'universal-{sex}-young-maxmuscle-averageweight'): morph(t, muscle)
    for t, w in extra.items(): morph(t, w)
    def fit(name):
        m, a = pack(f'proxies/{name}.pack'); r, w, o = (a[k].reshape(-1, 3) for k in ('refs', 'weights', 'offsets'))
        s = np.array([abs(P[v1][i] - P[v2][i]) / den for i, (v1, v2, den) in enumerate(m['scale'])])
        v = (P[r.astype(int)] * w[..., None]).sum(1) + o * s
        FV, FT = a['faceVerts'].reshape(-1, 4).astype(int).copy(), a['faceUVs'].reshape(-1, 4).astype(int).copy(); tr = a['faceSizes'] == 3; FV[tr, 3] = FV[tr, 2]; FT[tr, 3] = FT[tr, 2]
        return dict(v=v, ref=r[np.arange(len(r)), w.argmax(1)].astype(int), F=FV, FU=FT, uv=a['uvs'].reshape(-1, 2))
    parts = {'boots': fit('shoes_shoes02'), 'eyes': fit('eyes_low-poly'), 'brow': fit(brow)}
    J = {k: P[v].mean(0) for k, v in META['joints'].items()}; head = {b['name']: J[b['head']] for b in META['bones']}
    # --- to'liq skelet bilan qo'llarni tushirish, barmoqlarni bukish
    R = {}
    for s, q in (('L', 1), ('R', -1)):
        a, b, c = head['upperarm01.' + s], head['lowerarm01.' + s], head['wrist.' + s]
        R1 = align(b - a, [q * .2, -1, .02]); R['upperarm01.' + s] = R1
        R['lowerarm01.' + s] = R1.T @ align(R1 @ (c - b), [q * .06, -1, .2]) @ R1
        f2, f5, mid = head['finger2-1.' + s], head['finger5-1.' + s], head['finger3-1.' + s]
        n = unit(np.cross(f2 - c, f5 - c)) * q
        for f in '2345':
            d = unit(head[f'finger{f}-2.{s}'] - head[f'finger{f}-1.{s}']); ax = np.cross(d, n)
            for k, ang in ((1, .3), (2, .45), (3, .25)): R[f'finger{f}-{k}.{s}'] = rot(ax, -ang if (rot(ax, .5) @ d) @ n > 0 else ang)
    for s, q in (('L', 1), ('R', -1)):
        d = unit(head['lowerleg01.' + s] - head['upperleg01.' + s]); R['upperleg01.' + s] = align(d, [d[0] * .35, d[1], d[2]])
    M = {}
    def world(b):
        if b in M: return M[b]
        A, t = world(PARENT[b]) if PARENT[b] else (np.eye(3), np.zeros(3)); r, h = R.get(b, np.eye(3)), head[b]
        M[b] = (A @ r, A @ (h - r @ h) + t); return M[b]
    A = np.stack([world(b)[0] for b in BONES]); t = np.stack([world(b)[1] for b in BONES])
    N = META['vertexCount']; W = np.zeros((N, len(BONES)))
    np.add.at(W, (np.repeat(np.arange(N), np.diff(BASE['wOff'].astype(int))), BASE['wBone'].astype(int)), BASE['wVal']); W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    def pose(v, w): return np.einsum('nb,bij,nj->ni', w, A, v) + w @ t
    posed = pose(P, W)
    for q in parts.values(): q['v'] = pose(q['v'], W[q['ref']])
    J2 = {b: world(b)[0] @ head[b] + world(b)[1] for b in BONES}
    # metr, oldinga = -z, yer = 0
    y0 = parts['boots']['v'][:, 1].min(); conv = lambda v: (np.asarray(v) - [0, y0, 0]) * [-.1, .1, -.1]
    posed = conv(posed); J2 = {k: conv(v) for k, v in J2.items()}
    for q in parts.values(): q['v'] = conv(q['v'])
    WC = np.zeros((N, len(JN))); [np.add.at(WC, (slice(None), CMAP[i]), W[:, i]) for i in range(len(BONES))]
    joint = {'hips': (J2['upperleg01.L'] + J2['upperleg01.R']) / 2, 'spine': J2['spine04'], 'chest': J2['spine02'], 'neck': J2['neck01'], 'head': J2['head']}
    for s in 'LR': joint.update({'clav' + s: J2['clavicle.' + s], 'up' + s: J2['upperarm01.' + s], 'lo' + s: J2['lowerarm01.' + s], 'hand' + s: J2['wrist.' + s], 'thigh' + s: J2['upperleg01.' + s], 'shin' + s: J2['lowerleg01.' + s], 'foot' + s: J2['foot.' + s]})

    BF = BASE['faceVerts'].reshape(-1, 4).astype(int).copy(); BU = BASE['faceUVs'].reshape(-1, 4).astype(int).copy()
    tr = (BF[:, 3] == 0) & (np.linalg.norm(posed[BF[:, 3]] - posed[BF[:, 2]], axis=1) > .03); BF[tr, 3] = BF[tr, 2]; BU[tr, 3] = BU[tr, 2] # uchburchaklar 0 bilan to'ldirilgan
    dom = WC.argmax(1); FC = posed[BF].mean(1)
    fw = WC[BF].mean(1); fd = fw.argmax(1); names = np.array(JN); fn = names[fd]
    arm = np.isin(fn, ['upL', 'upR', 'loL', 'loR']); leg = np.isin(fn, ['thighL', 'thighR', 'shinL', 'shinR']); tor = np.isin(fn, ['hips', 'spine', 'chest', 'clavL', 'clavR'])
    crotch = FC[np.isin(fn, ['hips', 'thighL', 'thighR']) & (abs(FC[:, 0]) < .012), 1].min(); hem = crotch + .035; neckY = joint['neck'][1]
    out = {k: [] for k in ('p', 'n', 'uv', 'c', 'w')}; groups = []; count = 0; cur = None
    def emit(group, v, F, uvc, w, color=(255, 255, 255), nrm=None):
        """F: nx4 to'rtburchak; uvc: nx4x2 burchak UV"""
        nonlocal count, cur
        nn = normals(v, F) if nrm is None else nrm; key = np.concatenate([F.reshape(-1, 1), np.round(uvc.reshape(-1, 2) * 4096)], 1).astype(np.int64)
        u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = u[:, 0]; inv = inv.reshape(-1, 4) + count
        col = np.asarray(color, float); col = np.broadcast_to(col, (len(v), 3))
        for k, x in (('p', v[vi]), ('n', nn[vi]), ('uv', uvc.reshape(-1, 2)[first]), ('c', col[vi]), ('w', w[vi])): out[k].append(x)
        tri = np.concatenate([inv[:, [0, 1, 2]], inv[:, [0, 2, 3]]]); tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        groups.append((group, tri)); count += len(vi)
    def cylUV(v, F, w, scale=.3):
        """balandlik + o'q atrofidagi burchak: choklar gorizontal yotadi"""
        d = names[w[F].mean(1).argmax(1)]; res = np.zeros((len(F), 4, 2))
        for keyset, tiles in ((('upL', 'loL', 'handL'), 2), (('upR', 'loR', 'handR'), 2), (('thighL', 'shinL', 'footL'), 2), (('thighR', 'shinR', 'footR'), 2), (('hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'clavR'), 4)):
            m = np.isin(d, keyset)
            if not m.any(): continue
            vs = v[F[m]]; ys = v[np.unique(F[m])]; bins = np.linspace(ys[:, 1].min(), ys[:, 1].max() + 1e-6, 9); ctr = []
            for i in range(8):
                q = ys[(ys[:, 1] >= bins[i]) & (ys[:, 1] < bins[i + 1])]; ctr.append((q.min(0) + q.max(0)) / 2 if len(q) else (ctr[-1] if ctr else ys.mean(0)))
            ctr = np.array(ctr); yc = (bins[:-1] + bins[1:]) / 2; cx, cz = np.interp(vs[..., 1], yc, ctr[:, 0]), np.interp(vs[..., 1], yc, ctr[:, 2])
            a = np.arctan2(vs[..., 0] - cx, vs[..., 2] - cz) / (2 * np.pi); a -= np.round(a - a[:, :1]); res[m] = np.stack([a * tiles, vs[..., 1] / scale], -1)
        return res
    def shell(mask, off, its, group, color=(255, 255, 255), rim=.025, wr=0, hold=True):
        F = BF[mask]; ids, F = np.unique(F, return_inverse=True); F = F.reshape(-1, 4); v = posed[ids]; w = WC[ids]
        o = off(ids, v, w); b = np.unique(boundary(F)); v = smooth(v, F, its, .5, b if hold else None); n = smooth(normals(v, F), F, 4); n = unit(n)
        k = 1 + wr * (np.sin(v[:, 1] * 61 + v[:, 0] * 23) * np.cos(v[:, 2] * 47 + v[:, 1] * 29) + .5 * np.sin(v[:, 1] * 117 + v[:, 2] * 71)); v = v + n * (o * k)[:, None]
        w = smooth(w, F, 3); w /= w.sum(1, keepdims=True); E = boundary(F); m = len(v)
        if rim: # chetni ichkariga qayirish: qalinlik ko'rinadi
            v = np.concatenate([v, v - n * rim]); w = np.concatenate([w, w]); F = np.concatenate([F, np.stack([E[:, 1], E[:, 0], E[:, 0] + m, E[:, 1] + m], 1)])
        nr = normals(v, F); emit(group, v, F, cylUV(v, F, w), w, color, nr); return v[:m], F[:len(F) - (len(E) if rim else 0)], w[:m], n
    # --- kurtka
    wristY = {s: joint['hand' + s][1] for s in 'LR'}
    jm = (tor & (FC[:, 1] > hem)) | (leg & (FC[:, 1] > hem)) | arm | ((fn == 'neck') & (FC[:, 1] < neckY + .055))
    def joff(ids, v, w):
        a = w[:, [JI['upL'], JI['upR'], JI['clavL'], JI['clavR']]].sum(1); l = w[:, [JI['loL'], JI['loR']]].sum(1); o = .034 * (1 - a - l) + .025 * a + .021 * l
        for s in 'LR':
            k = np.clip((v[:, 1] - wristY[s]) / .05, 0, 1); o = np.where(w[:, JI['lo' + s]] + w[:, JI['hand' + s]] > .5, .009 + (o - .009) * k, o)
        return o + .008 * np.clip((hem + .1 - v[:, 1]) / .1, 0, 1) * (l < .3)
    JV, JF, JW, JNRM = shell(jm, joff, 34 if sex == 'male' else 16, 'jacket', wr=.1)
    # --- shim, qo'lqop
    btop = .1; GREY = (52, 57, 68); DARK = (34, 36, 42)
    pm = (leg | (fn == 'hips')) & (FC[:, 1] < hem + .03) & (FC[:, 1] > .062)
    shell(pm, lambda i, v, w: .012 + .012 * np.clip((v[:, 1] - btop) / .1, 0, 1) - .022 * np.clip((v[:, 1] - hem + .06) / .06, 0, 1) + 0.016 * np.clip((.13 - v[:, 1]) / .05, 0, 1), 8, 'gear', GREY, .02, .25)
    hm = np.isin(fn, ['handL', 'handR']) | (np.isin(fn, ['loL', 'loR']) & (np.minimum(abs(FC[:, 1] - wristY['L']), abs(FC[:, 1] - wristY['R'])) < .05))
    shell(hm, lambda i, v, w: np.full(len(v), .0055), 3, 'gear', DARK, 0)
    # --- bosh
    hd = joint['head']; hv = posed[dom == JI['head']]; HC = np.array([0, (hv[:, 1].min() + hv[:, 1].max()) / 2, (hv[:, 2].min() + hv[:, 2].max()) / 2 + .012])
    sm = np.isin(fn, ['head', 'neck']) & ~((FC[:, 2] > HC[2] + .035)) & (FC[:, 1] < HC[1] + .085)
    uvb = BASE['uvs'].reshape(-1, 2)[BU[sm]].astype(float); lo, hi = uvb.reshape(-1, 2).min(0), uvb.reshape(-1, 2).max(0)
    face = (FC[sm][:, 1] > HC[1] - .15); fu = uvb[(FC[sm][:, 2] < HC[2])]; 
    bn = normals(posed, BF)
    # soqol soyasi: og'iz atrofi va jag'
    ry_, rz_ = posed[:, 1] - HC[1], HC[2] - posed[:, 2]; x_ = abs(posed[:, 0]); jaw = np.clip((-.072 - ry_ + .6 * np.clip(x_ - .035, 0, 1)) / .02, 0, 1); mus = np.clip((-.048 - ry_) / .006, 0, 1) * np.clip((.034 - x_) / .01, 0, 1); lip = np.exp(-((ry_ + .068) / .009) ** 2 - (x_ / .024) ** 2)
    bd = np.maximum(jaw, mus) * np.clip((rz_ + .03) / .04, 0, 1) * np.clip((ry_ + .16) / .03, 0, 1) * (1 - lip) * beard
    emit('skin', posed, BF[sm], uvb, WC, 255 * (1 - bd[:, None] * np.array([.34, .32, .27])), nrm=bn)
    # to'qilgan qalpoq
    cap = np.isin(fn, ['head']) & (FC[:, 1] > HC[1] + .052 - .05 * np.clip((FC[:, 2] - HC[2] + .03) / .05, 0, 1)) & (np.linalg.norm((FC - HC) / np.array([.075, .115, .095]), axis=1) > .8)
    shell(cap, lambda i, v, w: np.full(len(v), .0125), 7, 'gear', (62, 50, 46), .012, hold=False)
    im = Image.open(f'{SRC}/textures/skin_{skin}.jpg').convert('RGB'); S = im.size[0]
    for name, g in (('eyes', 'eyes'), ('brow', 'brow'), ('boots', 'boots')):
        q = parts[name]; v = q['v']; c = (255, 255, 255)
        if name == 'boots': v = v + normals(v, q['F']) * .005; v[:, 1] -= v[:, 1].min(); c = np.where(v[:, 1:2] > .078, 34, 175) * np.ones((1, 3))
        emit(g, v, q['F'], q['uv'][q['FU']].astype(float), WC[q['ref']], c)
    # --- qalpoq (kapyushon), mo'yna
    nu, nt = 28, 12; hw = np.zeros((1, len(JN))); hw[0, JI['head']] = 1; r = (hv.max(0) - hv.min(0)) / 2; rx, ry, rz = r[0] * 1 + .03, r[1] + .028, r[2] + .034; rx = max(rx, .115)
    TH = np.deg2rad(112); th = np.linspace(.02, TH, nt); ph = np.linspace(0, 2 * np.pi, nu + 1)[:-1]; g = []
    for a in th:
        for b in ph:
            s, c = np.sin(b), np.cos(b); low = max(0, -s); wob = 1 + .018 * np.sin(5 * b + 3 * a) + .014 * np.sin(9 * a + b * 2)
            g.append(HC + [rx * np.sin(a) * c * wob * (1 + .1 * low), ry * np.sin(a) * s * wob * (1 + .16 * low) - .01, rz * np.cos(a) * wob + .012 * low])
    g = np.array(g); F = np.array([[i * nu + k, i * nu + (k + 1) % nu, (i + 1) * nu + (k + 1) % nu, (i + 1) * nu + k] for i in range(nt - 1) for k in range(nu)]); 
    if (normals(g, F)[nu * 6 + 7] @ (g[nu * 6 + 7] - HC)) < 0: F = F[:, ::-1]
    uv = np.array([[[((k + d) / nu) * 4, (i + e) / nt * 1.2] for d, e in ((0, 0), (1, 0), (1, 1), (0, 1))] for i in range(nt - 1) for k in range(nu)])
    low = np.clip((HC[1] - .1 - g[:, 1]) / .08, 0, 1)[:, None] * .7; w = np.repeat(hw, len(g), 0) * (1 - low); w[:, JI['neck']] += low[:, 0]; emit('jacket', g, F, uv, w); emit('gear', HC + (g - HC) * [.93, .94, .95], F[:, ::-1], uv[:, ::-1], w, (40, 38, 40))
    ring = g[-nu:]; inner = HC + (ring - HC) * [.84, .86, 1] + [0, 0, .05]; vv = np.concatenate([ring, inner]); F = np.array([[k, (k + 1) % nu, (k + 1) % nu + nu, k + nu] for k in range(nu)]); F = np.concatenate([F, F[:, ::-1]]); emit('gear', vv, F, np.zeros((len(F), 4, 2)), np.repeat(hw, len(vv), 0), DARK)
    rnd = np.random.default_rng(5); fv, fF, fuv = [], [], []
    for lay in range(3):
        for k in range(120):
            b = 2 * np.pi * (k + rnd.random()) / 120; x = b / (2 * np.pi) * nu; i = int(x) % nu; p = ring[i] + (ring[(i + 1) % nu] - ring[i]) * (x % 1); o = unit((p - HC) * [1, 1, 0]); tan = np.array([-o[1], o[0], 0])
            tilt = (.1 + lay * .65) + rnd.normal(0, .16); d = unit(o * np.sin(tilt + .15) - np.array([0, 0, 1]) * np.cos(tilt + .15) * (1 if lay < 2 else .4) + tan * rnd.normal(0, .25)); ln = .042 + rnd.random() * .02; hw2 = .0135; b0 = p - o * .006
            n0 = len(fv); fv += [b0 - tan * hw2, b0 + tan * hw2, b0 + d * ln + tan * hw2 * 1.5, b0 + d * ln - tan * hw2 * 1.5]; fF.append([n0, n0 + 1, n0 + 2, n0 + 3]); fuv.append([[0, 0], [1, 0], [1, 1], [0, 1]])
    fv = np.array(fv); emit('fur', fv, np.array(fF), np.array(fuv, float), np.repeat(hw, len(fv), 0), nrm=unit((fv - HC) * [1, 1, .4] + [0, .02, -.05]))
    # --- kurtka ustiga nur tushirib yopishtiriladigan detallar
    tri = np.concatenate([JF[:, [0, 1, 2]], JF[:, [0, 2, 3]]]); ta, tb, tc = JV[tri[:, 0]], JV[tri[:, 1]], JV[tri[:, 2]]; e1, e2 = tb - ta, tc - ta
    def cast(o, d):
        o, d = np.asarray(o, float), unit(np.asarray(d, float)); h = np.cross(d, e2); a = (e1 * h).sum(1); f = 1 / np.where(abs(a) < 1e-12, 1e-12, a); s = o - ta; u = f * (s * h).sum(1); q = np.cross(s, e1); v = f * (q @ d); t_ = f * (e2 * q).sum(1)
        ok = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0001) & (t_ > 0); 
        if not ok.any(): return None
        i = np.where(ok, t_, 9).argmin(); return o + d * t_[i], tri[i], unit(np.cross(e1[i], e2[i]))
    def patch(rows, thick, group, color):
        """rows: [[(nuqta, yo'nalish)...]...] -> sirtga yopishgan qalin tasma"""
        nr, nc = len(rows), len(rows[0]); hit = [[cast(*c) for c in r] for r in rows]
        if any(h is None for r in hit for h in r): return False
        top = np.array([h[0] + h[2] * thick for r in hit for h in r]); bot = np.array([h[0] - h[2] * .004 for r in hit for h in r]); w = np.array([JW[h[1]].mean(0) for r in hit for h in r]); v = np.concatenate([top, bot]); w = np.concatenate([w, w]); m = nr * nc
        F = [[i * nc + j, i * nc + j + 1, (i + 1) * nc + j + 1, (i + 1) * nc + j] for i in range(nr - 1) for j in range(nc - 1)]; F0 = np.array(F); flip = (np.cross(top[F0[0][1]] - top[F0[0][0]], top[F0[0][3]] - top[F0[0][0]]) @ hit[0][0][2]) < 0
        if flip: F = [f[::-1] for f in F]
        for a, b in boundary(np.array(F)): F.append([b, a, a + m, b + m])
        F = np.array(F); emit(group, v, F, np.stack([v[F][..., 0] / .3, v[F][..., 1] / .3], -1), w, color); return True
    front = lambda x, y: ((x, y, -.6), (0, 0, 1)); back = lambda x, y: ((x, y, .6), (0, 0, -1)); L = np.linspace
    ys = L(hem + .03, neckY + .0, 30)
    patch([[front(x, y) for x in (-.011, 0, .011)] for y in ys], .007, 'gear', (24, 25, 29))
    for q in (-1, 1):
        patch([[front(q * x, y) for x in L(.05, .13, 5)] for y in L(hem + .09, hem + .22, 6)], .009, 'jacket', (255, 255, 255)); patch([[front(q * x, y) for x in L(.047, .133, 5)] for y in L(hem + .2, hem + .235, 3)], .013, 'jacket', (235, 235, 235))
        cy = joint['chest'][1]; patch([[front(q * (x + .012 * np.sin(k * 3)), y) for x in L(.085, .122, 3)] for k, y in zip(L(0, 1, 12), L(cy - .09, neckY - .015, 12))], .011, 'gear', (46, 49, 57))
        e = joint['upL' if q < 0 else 'upR'][1] - .13; ax = JV[(JW[:, [JI['upL'], JI['upR']]].max(1) > .8) & (JV[:, 0] * q > 0) & (abs(JV[:, 1] - e) < .04)].mean(0)
        patch([[((ax[0] + .3 * np.sin(a), y, ax[2] + .3 * np.cos(a)), (-np.sin(a), 0, -np.cos(a))) for a in (L(.25, np.pi - .25, 10) * q)] for y in (e - .012, e + .012)], .003, 'gear', (150, 154, 158))
    patch([[front(x, y) for x in L(-.13, .13, 14)] for y in (cy + .0, cy + .02)], .013, 'gear', (46, 49, 57))
    # --- ryukzak
    def rbox(c, s, rad, color, grp='gear', bone='chest', n=5, bulge=0.):
        c, s = np.asarray(c, float), np.asarray(s, float) / 2; vs, Fs = [], []; g = np.sin(np.linspace(-1, 1, n) * np.pi / 2)
        for ax in range(3):
            for sg in (-1, 1):
                b = len(vs)
                for i in g:
                    for j in g:
                        p = np.zeros(3); p[ax] = sg; p[(ax + 1) % 3] = i; p[(ax + 2) % 3] = j; q = p * s; core = np.clip(q, -(s - rad), s - rad); dd = q - core; nrm_ = unit(dd + p * 1e-4); q = core + nrm_ * rad + p * (1 - i * i) * (1 - j * j) * bulge; vs.append(c + q)
                for i in range(n - 1):
                    for j in range(n - 1): f = [b + i * n + j, b + (i + 1) * n + j, b + (i + 1) * n + j + 1, b + i * n + j + 1]; Fs.append(f if sg > 0 else f[::-1])
        vs, Fs = np.array(vs), np.array(Fs); key = np.round(vs, 5); _, i1, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vs, Fs = vs[i1], inv.ravel()[Fs]; w = np.zeros((len(vs), len(JN))); w[:, JI[bone]] = 1
        ct = vs[Fs].mean(1) - c; un = np.stack([vs[Fs][..., 0] + vs[Fs][..., 2], vs[Fs][..., 1]], -1) / .3; emit(grp, vs, Fs, un, w, color)
    bz = max(cast((x, y, .7), (0, 0, -1))[0][2] for x in (0, .1, -.1) for y in L(cy - .12, neckY - .06, 5)); my = (cy - .16 + neckY - .02) / 2; hgt = neckY + .02 - (cy - .17); PK, PK2 = (58, 66, 60), (44, 49, 48)
    rbox((0, my, bz + .075), (.31, hgt, .19), .05, PK, bulge=.015); rbox((0, my - hgt * .16, bz + .185), (.24, hgt * .5, .075), .03, PK2, bulge=.01); rbox((0, neckY + .035, bz + .08), (.29, .07, .2), .032, PK2, bulge=.01)
    for q in (-1, 1): rbox((q * .175, my - hgt * .2, bz + .08), (.06, hgt * .5, .13), .025, PK2); rbox((q * .075, my + .02, bz + .176), (.022, hgt * .93, .012), .004, (28, 30, 33)); rbox((q * .075, my + .07, bz + .187), (.034, .026, .012), .004, (120, 124, 128))
    nseg = 14; vv, FF = [], []
    for i, x in enumerate((-.2, -.198, .198, .2)):
        rr = .0 if i in (0, 3) else .058
        for k in range(nseg): a = 2 * np.pi * k / nseg; vv.append([x, neckY + .1 + rr * np.sin(a), bz + .08 + rr * np.cos(a)])
    for i in range(3):
        for k in range(nseg): FF.append([i * nseg + k, (i + 1) * nseg + k, (i + 1) * nseg + (k + 1) % nseg, i * nseg + (k + 1) % nseg])
    vv, FF = np.array(vv), np.array(FF); nn = normals(vv, FF); FF = FF if (nn[nseg] @ (vv[nseg] - [0, neckY + .1, bz + .08])) > 0 else FF[:, ::-1]; w = np.zeros((len(vv), len(JN))); w[:, JI['chest']] = 1; emit('gear', vv, FF, np.stack([vv[FF][..., 0] / .3, vv[FF][..., 2] / .3], -1), w, (150, 128, 84))
    rbox((.15, neckY + .2, bz + .06), (.008, .34, .008), .003, (20, 20, 22)); lamp = [.15, neckY + .375, bz + .06]

    cat = {k: np.concatenate(v) for k, v in out.items()}
    # teri teksturasini faqat yuz qismigacha qirqish
    si = np.concatenate([t_.ravel() for g_, t_ in groups if g_ == 'skin']); si = np.unique(si); u = cat['uv'][si]; vis = cat['p'][si][:, 1] > neckY - .05; a, b = np.maximum(u[vis].min(0) - .005, 0), np.minimum(u[vis].max(0) + .005, 1)
    # og'iz ichi va til UV orollari ham kiradi; butun kvadrat 1024 gacha kichraytiriladi
    im.crop((int(a[0] * S), int((1 - b[1]) * S), int(b[0] * S), int((1 - a[1]) * S))).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/skin-{tag}.webp', quality=82); cat['uv'][si] = (u - a) / (b - a)
    order = ['jacket', 'gear', 'skin', 'eyes', 'brow', 'boots', 'fur']; idx = []; gr = []
    for g_ in order: x = np.concatenate([t_.ravel() for n_, t_ in groups if n_ == g_]); gr.append([g_, sum(map(len, idx)), len(x)]); idx.append(x)
    idx = np.concatenate(idx).astype('<u2'); assert count < 65536; w4 = np.argsort(-cat['w'], 1)[:, :4]; wv = np.take_along_axis(cat['w'], w4, 1); wv /= wv.sum(1, keepdims=True); wq = np.round(wv * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
    blobs = [('position', np.round(cat['p'] * 16000).astype('<i2')), ('normal', np.round(cat['n'] * 127).astype('i1')), ('uv', np.round(cat['uv'] * 4096).astype('<i2')), ('color', np.clip(cat['c'], 0, 255).astype('u1')), ('skinIndex', w4.astype('u1')), ('skinWeight', wq.astype('u1')), ('index', idx)]
    hdr = {'count': count, 'groups': gr, 'joints': {k: [round(float(x), 4) for x in v] for k, v in joint.items()}, 'lamp': [round(float(x), 4) for x in lamp], 'arrays': []}; body = b''
    for k, x in blobs: raw = x.tobytes(); hdr['arrays'].append([k, len(body), x.size]); body += raw + b'\0' * (-len(raw) % 4)
    h = json.dumps(hdr, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(f'{OUT}/human-{tag}.bin', 'wb').write(struct.pack('<I', len(h)) + h + body)
    print(tag, 'uchlar', count, 'uchburchak', len(idx) // 3, 'boyi', round(float(cat['p'][:, 1].max()), 2), {k: n // 3 for k, _, n in gr}, len(body) // 1024, 'KB')

os.makedirs(OUT, exist_ok=True)
bake('m', 'male', {'caucasian': .7, 'asian': .3}, 'middleage_caucasian_male', 'eyebrows_eyebrow006', .55, {k: v for k, v in {'head/head-square': .35, 'chin/chin-width-incr': .45, 'chin/chin-prominent-incr': .25, 'nose/nose-scale-horiz-incr': .2}.items() if k in TM['targets']}, 1)
bake('f', 'female', {'caucasian': .5, 'asian': .5}, 'young_caucasian_female', 'eyebrows_eyebrow003', 0, {})
tex = f'{SRC}/textures/'
Image.open(tex + 'eyes_brown.png').convert('RGB').resize((256, 256), Image.LANCZOS).save(f'{OUT}/eyes.webp', quality=85)
Image.open(tex + 'outfit_shoes02.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/boots.webp', quality=80)
for t_, b_ in (('m', 6), ('f', 3)): Image.open(tex + f'eyebrows_eyebrow{b_:03d}.png').convert('RGBA').resize((256, 256), Image.LANCZOS).save(f'{OUT}/brow-{t_}.webp', quality=85)
