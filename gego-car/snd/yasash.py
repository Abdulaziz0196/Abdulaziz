# Haqiqiy yozuvlardan (CC0, manbalar: snd/MANBA.md) o'yin uchun ovoz halqalarini yasaydi.
# python3 yasash.py <mp3 papka> [ovoz]   -> snd/<ovoz>.js
# Usul: yozuvdagi aylanish chizig'i kuzatiladi, bo'lak bir xil balandlikka cho'ziladi, so'ng motor sikliga moslab ulanadi.
import sys, subprocess, json, base64, os, tempfile
import numpy as np
SR = 32000
def rd(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
# way: [vaqt, Hz] kuzatiladigan garmonika; o: shu garmonika bir aylanishda necha marta; on/off: gaz bor/yo'q bo'laklar
S = {
 'merc': dict(id=505321, o=4, idle=900, red=5300, hp=32, idleT=[(0, .34), (5.75, 6.2, 76)],
   on=[[(.32, 62), (.4, 90), (.5, 135), (.6, 150)], [(1.72, 138), (1.85, 165), (2.0, 190)], [(2.97, 145), (3.1, 175), (3.25, 225), (3.35, 232), (3.5, 224)]],
   off=[[(4.0, 160), (4.5, 126), (4.7, 112)], [(4.8, 172), (5.0, 151), (5.25, 132), (5.5, 110), (5.75, 84), (6.1, 75)]], R=[900, 1500, 2300, 3300], F=[900, 1300, 1700, 2300]),
 'bmw': dict(id=499770, o=3, idle=1200, red=7300, hp=32, idleT=[(7.1, 7.7)],
   on=[[(9.33, 212), (9.6, 288), (9.78, 310)], [(10.5, 214), (10.7, 298), (10.85, 312)], [(11.72, 200), (11.95, 288), (12.1, 312)], [(15.27, 110), (15.45, 168), (15.65, 245)], [(16.7, 155), (16.88, 200), (17.05, 265), (17.25, 296)]],
   off=[[(9.8, 308), (10.4, 212)], [(10.9, 310), (11.65, 200)], [(12.15, 310), (12.9, 208), (13.3, 165)], [(17.45, 285), (18, 192), (18.4, 158)]], R=[1200, 2600, 3700, 4900, 6100], F=[1200, 3300, 4300, 5500]),
 'bmw320': dict(id=173005, o=3, idle=780, red=5200, hp=28, idleT=[(3, 5.6)],
   on=[[(5.8, 45), (6.1, 98)], [(6.85, 72), (7.2, 118)], [(7.5, 98), (8, 122)], [(8.25, 109), (8.6, 126), (9, 128), (9.9, 117)], [(14.9, 40), (15.1, 85)], [(16.45, 76), (17, 124)], [(17.3, 111), (17.6, 148), (18, 155), (18.5, 156), (19.05, 180)]],
   off=[[(10, 114), (10.5, 95), (11, 76), (12, 47)], [(19.15, 176), (19.6, 150), (20.5, 95), (21.5, 56), (23, 38)]], R=[780, 1350, 2100, 2800, 3450], F=[780, 1300, 2000, 2900]),
 'ferrari': dict(id=241083, o=4, idle=1170, red=7000, hp=40, idleT=[(18.6, 19.9)],
   on=[[(4.4, 90), (4.6, 140), (4.95, 230), (5.1, 252)], [(6.7, 98), (7, 130), (7.4, 180), (8.1, 190), (8.4, 255), (8.6, 298)], [(12, 105), (13.5, 112), (14, 111), (14.5, 140), (15, 156), (15.8, 168)]],
   off=[[(5.2, 246), (5.5, 190), (6.2, 107)], [(8.7, 285), (9, 205), (10, 99)], [(16.2, 285), (16.4, 240), (17, 150), (17.5, 92)]], R=[1170, 1700, 2500, 3300, 4100], F=[1170, 1800, 2700, 3700]),
 'gego': dict(id=457560, o=2.5, idle=1240, red=8200, hp=45, idleT=[(0, .55)],
   on=[[(.8, 70), (1, 95), (2, 190), (2.6, 207), (3, 270), (3.55, 330)], [(3.9, 238), (4.5, 270), (5, 308), (5.65, 333)], [(6, 253), (7, 290), (7.9, 317)], [(8.25, 256), (10.1, 285)]],
   off=[], R=[1240, 2500, 3800, 5200, 6500, 7800], F=[]),
}
def track(d, way):
    t0, t1 = way[0][0], way[-1][0]; T = np.arange(t0, t1, .008); g = np.interp(T, *zip(*way)); N = 3072; w = np.hanning(N); c = np.linspace(-.075, .075, 61); fr = np.fft.rfftfreq(N * 4, 1 / SR); C = []
    for t, f in zip(T, g):
        a = int(t * SR) - N // 2; x = np.pad(d, (N, N))[a + N:a + 2 * N]
        m = np.log1p(np.abs(np.fft.rfft(x * w, N * 4)) * 4); m /= m[:2000].max() + 1e-9; C.append(sum(q * np.interp(f * (1 + c) * h, fr, m) for h, q in ((.5, .3), (1, 1), (1.5, .3), (2, .8), (3, .7), (4, .4))) - 1.2 * np.abs(c) * 4)
    C = np.array(C); D = C[0].copy(); B = []
    for i in range(1, len(C)):
        P = np.stack([np.roll(D, k) - .03 * abs(k) for k in range(-3, 4)]); 
        for j, k in enumerate(range(-3, 4)):
            if k > 0: P[j, :k] = -9e9
            if k < 0: P[j, k:] = -9e9
        b = P.argmax(0); B.append(np.arange(61) - (b - 3)); D = C[i] + P.max(0)
    p = [int(D.argmax())]
    for b in B[::-1]: p.append(int(b[p[-1]]))
    f = g * (1 + c[np.array(p[::-1])]); f = np.convolve(np.pad(f, 6, 'edge'), np.ones(13) / 13, 'valid'); return T, f
def warp(d, T, f, o, rpm):  # bo'lakni bir xil aylanishga keltiradi
    s = np.arange(int(T[0] * SR), int(T[-1] * SR)); fi = np.interp(s / SR, T, f); ph = np.cumsum(fi / o) / SR; n = int(ph[-1] * 60 / rpm * SR); q = np.interp(np.arange(n) / SR * rpm / 60, ph, s); i = np.clip(q.astype(int), 1, len(d) - 3); u = q - i
    a, b, c, e = d[i - 1], d[i], d[i + 1], d[i + 2]; return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - e + u * (3 * (b - c) + e - a))), np.interp(q / SR, T, f) / o * 60
def loop(pool, rpm, rnd, sec=2.0):
    cyc = 120 / rpm * SR; G = int(round(max(2 if cyc > .1 * SR else 3, np.ceil(.11 * SR / cyc)) * cyc)); G = min(G, max(len(x) for x, _ in pool) - 2); H = G // 2; n = int(round(np.ceil(sec * SR / H) * H / cyc) * cyc); k = n // H; n = int(round(k * H / cyc) * cyc); w = np.sin(np.pi * (np.arange(G) + .5) / G) ** 2
    L = np.zeros(n); W = np.zeros(n); cand = []
    for x, r in pool:
        for a in range(0, len(x) - G, max(1, int(cyc / 2))):
            m = r[a + G // 2] / rpm; 
            if .72 < m < 1.38: cand.append((abs(np.log(m)), x, a))
    if not cand: return None
    cand.sort(key=lambda c: c[0]); cand = cand[:max(10, sum(c[0] < .13 for c in cand))]; last = None; R = int(cyc / 2)
    for j in range(k):
        pos = j * n // k; ix = (pos + np.arange(G)) % n; best = None
        for _ in range(9):
            c = cand[rnd.integers(len(cand))]
            if last is not None and c[1] is last[1] and abs(c[2] - last[2]) < G // 2 and len(cand) > 6: continue
            a0 = c[2]; ref = L[ix[:H]] / np.maximum(W[ix[:H]], .05); x = c[1]; lo = max(0, a0 - R); hi = min(len(x) - G, a0 + R)
            if hi <= lo: a, s = a0, 0
            elif W[ix[:H]].max() < .1: a, s = a0, 1
            else:
                v = x[lo:hi + H]; z = np.correlate(v, ref, 'valid'); e = np.sqrt(np.convolve(v * v, np.ones(H), 'valid') * (ref @ ref)) + 1e-9; z = z / e; b = int(z.argmax()); a, s = lo + b, z[b]
            if best is None or s > best[0]: best = (s, x, a, c)
        if best is None: c = cand[0]; best = (0, c[1], c[2], c)
        x = best[1][best[2]:best[2] + G]; e = np.sqrt((x * x).mean()) + 1e-9; L[ix[:len(x)]] += x / e * w; W[ix[:len(x)]] += w; last = best[3]
    L /= np.maximum(W, .3); return L / (np.sqrt((L * L).mean()) + 1e-9)
def hpf(x, f):
    X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * (q ** 4 / (q ** 4 + f ** 4)), len(x))
def pack(parts):  # har halqaning ikki chetiga davomi qo'shiladi: mp3 kechikishi eshitilmaydi
    P = int(.12 * SR); o = [np.zeros(int(.05 * SR))]; meta = []; at = len(o[0])
    for r, x, on in parts: y = np.concatenate([x[-P:], x, x[:P]]); meta.append([r, round((at + P) / SR, 6), round(len(x) / SR, 6), on]); o += [y, np.zeros(P)]; at += len(y) + P
    y = np.concatenate(o); pk = np.abs(y).max(); return np.tanh(y * .19) if pk * .19 < 3 else np.tanh(y * .16), meta
def mp3(y, br='112k'):
    with tempfile.TemporaryDirectory() as t: subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', br, t + '/a.mp3'], input=y.astype(np.float32).tobytes(), check=True); return open(t + '/a.mp3', 'rb').read()
if __name__ == '__main__':
    src, names = sys.argv[1], sys.argv[2:] or [*S, 'pops']; here = os.path.dirname(os.path.abspath(__file__))
    for nm in names:
        if nm == 'pops':
            d = hpf(rd(f'{src}/797835.mp3'), 90); o = [np.zeros(1600)]; M = []; at = 1600
            for t in (1.23, 1.42, 1.58, 1.78, 1.98, 2.19, 2.62, 5.29, 6.92, 7.12):
                a = int((t - .012) * SR); a += int(np.abs(d[a:a + 1000]).argmax()) - 160; x = d[a:a + int(.17 * SR)].copy(); x[:40] *= np.linspace(0, 1, 40); x *= np.exp(-np.maximum(0, np.arange(len(x)) / SR - .05) * 22); x /= np.abs(x).max(); M.append([round(at / SR, 6), round(len(x) / SR, 6)]); o += [x * .9, np.zeros(1600)]; at += len(x) + 1600
            b = mp3(np.concatenate(o)); js = dict(pops=M)
        else:
            c = S[nm]; d = hpf(rd(f'{src}/{c["id"]}.mp3'), c['hp']); rnd = np.random.default_rng(7); parts = []; fi = c['idle'] / 60 * c['o']
            idl = [warp(d, *track(d, [(q[0], (*q, fi)[2]), (q[1], (*q, fi)[2])]), c['o'], c['idle']) for q in c['idleT']]; seg = {k: [track(d, w) for w in c[k]] for k in ('on', 'off')}
            for k, rs in (('on', c['R']), ('off', c['F'])):
                for r in rs:
                    pool = idl if r == c['idle'] else [warp(d, T, f, c['o'], r) for T, f in seg[k]]; x = loop(pool, r, rnd)
                    if x is None: print(nm, k, r, 'YOQ'); continue
                    parts.append((r, x, int(k == 'on')))
            y, M = pack(parts); b = mp3(y); js = dict(idle=c['idle'], red=c['red'], loops=M)
        js['mp3'] = base64.b64encode(b).decode(); open(f'{here}/{nm}.js', 'w').write('export default ' + json.dumps(js, separators=(',', ':')) + ';\n'); print(nm, len(b) // 1024, 'KB', js.get('loops') or js.get('pops'))
