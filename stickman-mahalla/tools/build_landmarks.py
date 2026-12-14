#!/usr/bin/env python3
"""GLB -> siqilgan SMB1 aktivlari (3 ta LOD).  O'yin bevosita GLB ni emas, shularni yuklaydi.

Ishlatish (kerak: numpy, meshoptimizer):
    pip install numpy meshoptimizer
    python3 tools/build_landmarks.py burj  /yo'l/burj.glb  site/models
    python3 tools/build_landmarks.py nest  /yo'l/nest.glb  site/models

Chiqish: <out>/<nom>_0.bin (to'liq tafsilot), _1.bin (o'rta), _2.bin (uzoqdan).
Format SMB1:  'SMB1' | u32 jsonUzunligi | json | (4 baytga to'ldirish) | ikkilik ma'lumot
  har bir qism uchun:  pozitsiya u16x3 (qism bbox ichida kvantlangan) | normal i8x3 | indeks u16
Binar tartib JSON.parts[i].off = {p, n, i} (ikkilik blok boshidan bayt siljishi).
"""
import sys, os, json, struct
import numpy as np
import meshoptimizer as mo

CT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load_glb(fn):
    d = open(fn, 'rb').read()
    off, js, bn = 12, None, None
    while off < len(d):
        cl, ct = struct.unpack('<I4s', d[off:off + 8])
        if ct == b'JSON':
            js = json.loads(d[off + 8:off + 8 + cl])
        else:
            bn = d[off + 8:off + 8 + cl]
        off += 8 + cl
    return js, bn


def accessor(js, bn, i):
    a = js['accessors'][i]
    bv = js['bufferViews'][a['bufferView']]
    fmt, sz = CT[a['componentType']]
    n = NC[a['type']]
    stride = bv.get('byteStride', sz * n)
    base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.ndarray((a['count'], n), dtype=np.dtype(fmt).newbyteorder('<'), buffer=bn, offset=base, strides=(stride, sz))
    return np.array(arr)


def node_matrix(nd):
    if 'matrix' in nd:
        return np.array(nd['matrix'], dtype=np.float64).reshape(4, 4).T  # glTF sutun-tartibli
    t = np.array(nd.get('translation', [0, 0, 0]), dtype=np.float64)
    q = nd.get('rotation', [0, 0, 0, 1])
    s = np.array(nd.get('scale', [1, 1, 1]), dtype=np.float64)
    x, y, z, w = q
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4)
    M[:3, :3] = R * s
    M[:3, 3] = t
    return M


def flatten(js, bn):
    """Barcha primitivlarni dunyo koordinatalarida (y-yuqori) qaytaradi."""
    out = []

    def walk(n, parent):
        nd = js['nodes'][n]
        M = parent @ node_matrix(nd)
        if 'mesh' in nd:
            for p in js['meshes'][nd['mesh']]['primitives']:
                at = p['attributes']
                pos = accessor(js, bn, at['POSITION']).astype(np.float64)
                nor = accessor(js, bn, at['NORMAL']).astype(np.float64) if 'NORMAL' in at else None
                idx = accessor(js, bn, p['indices']).reshape(-1).astype(np.uint32) if 'indices' in p else np.arange(len(pos), dtype=np.uint32)
                P = pos @ M[:3, :3].T + M[:3, 3]
                N = None
                if nor is not None:
                    NM = np.linalg.inv(M[:3, :3]).T
                    N = nor @ NM.T
                    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
                # ko'zgu (manfiy determinant) bo'lsa sim yo'nalishini almashtiramiz
                if np.linalg.det(M[:3, :3]) < 0:
                    idx = idx.reshape(-1, 3)[:, ::-1].reshape(-1)
                out.append(dict(mat=p.get('material', 0), pos=P, nor=N, idx=idx))
        for c in nd.get('children', []):
            walk(c, M)

    for s in js['scenes'][js.get('scene', 0)]['nodes']:
        walk(s, np.eye(4))
    return out


def weld(pos, nor, idx):
    """Bir xil (pozitsiya+normal) nuqtalarni birlashtiradi."""
    key = np.concatenate([np.round(pos * 1e4).astype(np.int64), np.round(nor * 100).astype(np.int64)], axis=1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    return pos[first], nor[first], inv[idx].astype(np.uint32)


def compact(pos, nor, idx):
    used = np.unique(idx)
    remap = np.full(len(pos), -1, dtype=np.int64)
    remap[used] = np.arange(len(used))
    return pos[used], nor[used], remap[idx].astype(np.uint32)


def simplify(pos, nor, idx, ratio, err):
    """Butun materialni bitta mash sifatida soddalashtiradi (qism chegaralari yorilmaydi).
    Chegara qulflanmaydi (LOCK_BORDER modelda ko'p ochiq qirra bo'lgani uchun deyarli hech narsa kamaytirmaydi)."""
    target = max(36, int(len(idx) * ratio) // 3 * 3)
    dst = np.zeros(len(idx), dtype=np.uint32)
    P = np.ascontiguousarray(pos, dtype=np.float32)
    n = mo.simplify(dst, idx.astype(np.uint32), P, target_index_count=target, target_error=err, options=mo.SIMPLIFY_PRUNE)
    return dst[:n]


def split_by_y(pos, nor, idx, max_tris=20000):
    """Uchburchaklarni balandlik bo'yicha tartiblab bo'laklarga ajratadi (har biri <= 65535 nuqta).
    Foyda: kuzatuvchi minora tagida tursa, yuqori bo'laklar kesib tashlanadi."""
    tri = idx.reshape(-1, 3)
    cy = pos[tri][:, :, 1].mean(axis=1)
    order = np.argsort(cy, kind='stable')
    chunks = []
    for s in range(0, len(order), max_tris):
        t = tri[order[s:s + max_tris]].reshape(-1)
        chunks.append(compact(pos, nor, t))
    return chunks


def write_bin(path, meta, parts):
    blob = bytearray()

    def put(arr):
        off = len(blob)
        blob.extend(arr.tobytes())
        while len(blob) % 4:
            blob.append(0)
        return off

    jparts = []
    for pt in parts:
        pos, nor, idx = pt['pos'], pt['nor'], pt['idx']
        mn, mx = pos.min(axis=0), pos.max(axis=0)
        ext = np.maximum(mx - mn, 1e-6)
        q = np.round((pos - mn) / ext * 65535).astype(np.uint16)
        n8 = np.clip(np.round(nor * 127), -127, 127).astype(np.int8)
        assert len(pos) <= 65536, len(pos)
        jparts.append(dict(mat=pt['mat'], nv=int(len(pos)), ni=int(len(idx)), min=[float(v) for v in mn], ext=[float(v) for v in ext],
                           off=dict(p=put(q), n=put(n8), i=put(idx.astype(np.uint16)))))
    meta = dict(meta, parts=jparts)
    js = json.dumps(meta, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    with open(path, 'wb') as f:
        f.write(b'SMB1' + struct.pack('<I', len(js)) + js + bytes(blob))
    return os.path.getsize(path)


def main():
    name, glb, outdir = sys.argv[1], sys.argv[2], sys.argv[3]
    js, bn = load_glb(glb)
    prims = flatten(js, bn)
    mats = []
    for m in js['materials']:
        pbr = m.get('pbrMetallicRoughness', {})
        mats.append(dict(name=m.get('name', ''), color=pbr.get('baseColorFactor', [1, 1, 1, 1])[:3],
                         metal=pbr.get('metallicFactor', 1.0), rough=pbr.get('roughnessFactor', 1.0)))
    allp = np.concatenate([p['pos'] for p in prims])
    mn, mx = allp.min(axis=0), allp.max(axis=0)
    cx, cz = (mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2
    shift = np.array([cx, mn[1], cz])
    print(f'{name}: bbox size', np.round(mx - mn, 2), 'yMin', round(float(mn[1]), 3))

    # material bo'yicha bitta mashga birlashtiramiz (qismlar orasidagi chegaralar yo'qoladi)
    groups = {}
    for p in prims:
        pos = p['pos'] - shift
        nor = p['nor'] if p['nor'] is not None else np.tile([0, 1, 0], (len(pos), 1))
        g = groups.setdefault(p['mat'], dict(pos=[], nor=[], idx=[], base=0))
        g['pos'].append(pos)
        g['nor'].append(nor)
        g['idx'].append(p['idx'].astype(np.int64) + g['base'])
        g['base'] += len(pos)
    welded = []
    for mat, g in groups.items():
        pos, nor, idx = weld(np.concatenate(g['pos']), np.concatenate(g['nor']), np.concatenate(g['idx']).astype(np.uint32))
        welded.append(dict(mat=mat, pos=pos, nor=nor, idx=idx))
    tot0 = sum(len(w['idx']) // 3 for w in welded)
    print('  uchburchaklar (LOD0):', tot0, ' nuqtalar:', sum(len(w['pos']) for w in welded))

    size = (mx - mn)
    # bino bazasining izi: pastki 5% balandlikdagi nuqtalarning x/z chegarasi (to'qnashuv uchun)
    low = np.concatenate([w['pos'][w['pos'][:, 1] < size[1] * 0.05] for w in welded])
    foot = [float(low[:, 0].min()), float(low[:, 0].max()), float(low[:, 2].min()), float(low[:, 2].max())]
    print('  baza izi (x0,x1,z0,z1):', np.round(foot, 3))
    meta_base = dict(name=name, mats=mats, size=[float(v) for v in size], height=float(size[1]), foot=foot,
                     source='Sketchfab CC-BY-4.0: ' + js['asset'].get('extras', {}).get('title', ''),
                     author=js['asset'].get('extras', {}).get('author', ''))
    os.makedirs(outdir, exist_ok=True)
    # LOD sozlamalari: (uchburchaklar nisbati, xato)  — xato modelning o'lchamiga nisbatan
    LODS = [(1.0, 0), (float(os.environ.get('LOD1', 0.14)), 0.003), (float(os.environ.get('LOD2', 0.02)), float(os.environ.get('LOD2ERR', 0.06)))]
    for li, (ratio, err) in enumerate(LODS):
        parts, tris = [], 0
        for w in welded:
            if li == 0:
                pos, nor, idx = w['pos'], w['nor'], w['idx']
            else:
                sidx = simplify(w['pos'], w['nor'], w['idx'], ratio, err)
                pos, nor, idx = compact(w['pos'], w['nor'], sidx)
            if len(idx) < 3:
                continue
            for cp, cn, ci in split_by_y(pos, nor, idx):
                tris += len(ci) // 3
                parts.append(dict(mat=w['mat'], pos=cp, nor=cn, idx=ci))
        sz = write_bin(os.path.join(outdir, f'{name}_{li}.bin'), dict(meta_base, lod=li, tris=tris), parts)
        print(f'  LOD{li}: {tris:7d} uchburchak, {len(parts)} qism, {sz / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
