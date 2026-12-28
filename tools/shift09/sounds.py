"""SHIFT 09 tovushlari: CC0 yozuvlardan bitta fayl (sprayt) yig'adi.
Manba: npm paketi game-sound-effects 0.2.6 (Kenney, OpenGameArt va Freesound yozuvlari, hammasi CC0 1.0).
Ishga tushirish: python3 -I sounds.py <paket>/public/sounds docs/shift09   (ffmpeg va numpy kerak)
Natija: assets/sfx.mp3 va sfxmap.js (har tovushning boshlanishi va uzunligi, soniyada)."""
import subprocess, sys, numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]; SR = 44100
def load(f):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{f}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).astype(float)
def cut(x, a=0, b=None, fi=.002, fo=.03):
    x = x[int(a * SR):None if b is None else int(b * SR)].copy(); n, m = max(1, int(fi * SR)), min(len(x), max(1, int(fo * SR)))
    x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def band(x, lo=0, hi=1e9, k=2):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6; g = 1 / np.sqrt(1 + (f / hi) ** (2 * k)) * (1 / np.sqrt(1 + (lo / f) ** (2 * k)) if lo else 1); return np.fft.irfft(F * g, len(x))
def norm(x, p=.8): return x / (np.abs(x).max() + 1e-9) * p
def drive(x, k): return np.tanh(x / (np.abs(x).max() + 1e-9) * k)  # telefon karnayi past tovushni chiqarmaydi: ustki tonlar qo'shiladi
def speed(x, r): return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
def mix(*a):
    n = max(len(x) + int(t * SR) for x, t, _ in a); y = np.zeros(n)
    for x, t, v in a: i = int(t * SR); y[i:i + len(x)] += x * v
    return y
imp = lambda n, i: load(f'impact-sounds/{n}_00{i}'); og = lambda n: load('opengameart/' + n); rpg = lambda n: load('rpg-audio/' + n); fs = lambda n: load('freesound/' + n); sci = lambda n: load('sci-fi-sounds/' + n)
def onset(x, a, b, w=.004):  # [a, b] oralig'idagi eng kuchli zarbaning boshi
    s = x[int(a * SR):int(b * SR)]; return a + max(0, np.argmax(np.abs(s) > np.abs(s).max() * .25) / SR - w)

S = {}
S['step'] = [norm(band(cut(rpg(f'footstep0{i}'), .062 if i == 3 else 0), 50), .8) for i in range(10)]
S['thud'] = [norm(drive(cut(imp('footstep_concrete', i)), 2.5), .8) for i in range(5)]
S['gear'] = [norm(cut(rpg('clothBelt'), .02, .42, fo=.1), .6), norm(cut(rpg('clothBelt2'), .02, .42, fo=.1), .6), norm(cut(rpg('handleSmallLeather'), .05), .6), norm(cut(rpg('cloth4'), .03), .6)]
S['metal'] = [norm(cut(imp('impactMetal_heavy', i))) for i in range(5)]
S['plate'] = [norm(cut(imp('impactPlate_heavy', i), 0, .5, fo=.2)) for i in range(3)]
S['clang'] = [norm(cut(og(f'clang-{i}'), 0, 1.6, fo=.7)) for i in (1, 2, 3)]
S['punch'] = [norm(drive(cut(imp('impactPunch_heavy', i), 0, .4, fo=.15), 2.5)) for i in range(3)]
S['kick'] = [norm(drive(mix((cut(imp('impactPunch_medium', i), 0, .3, fo=.15), 0, 1), (cut(imp('impactSoft_medium', i)), .012, .9), (band(cut(imp('footstep_concrete', i)), 700), .012, .35)), 2)) for i in range(3)]
S['net'] = [norm(cut(rpg('cloth1'), .03, .5, fo=.2), .7), norm(cut(rpg('cloth4'), .04, .38, fo=.15), .7)]
S['post'] = [norm(mix((cut(imp('impactBell_heavy', 1), 0, 1.3, fo=.8), 0, .8), (cut(imp('impactMetal_heavy', 1)), 0, .8)))]
S['creak'] = [norm(cut(rpg(f'creak{i}'), 0, None, fo=.08), .7) for i in (1, 2, 3)]
S['gate'] = [norm(cut(fs('gate-2'), 0, 3.1, fo=.6)), norm(cut(fs('gate-3'), 0, 3.3, .1, .8))]
S['boom'] = [norm(cut(drive(sci('lowFrequency_explosion_000'), 3.5), 0, 1.95, fo=.8), .9)]
S['hiss'] = [norm(cut(og(f'hiss-{i}'), 0, .82, fo=.4), .6) for i in (1, 2)]
d = []
for f, a in (('drip-2', 1.45), ('drip-2', 0), ('drip-3', .7), ('drip-3', 2.55), ('drip-4', 1.2), ('drip-4', 2.6)):
    x = band(fs(f), 300); o = onset(x, a, a + .7); d.append(norm(cut(x, o, o + .34, fo=.2), .7))
S['drip'] = d
S['cheer'] = [norm(mix((cut(og('applause-1'), .7, 4.9, .25, 2.4), .05, .75), (cut(band(speed(og('crowd-1'), 1.12), 250), 1, 4.6, .12, 2.2), 0, 1.4)), .85)]
S['aww'] = [norm(cut(band(speed(og('crowd-1'), .8), 150, 1100), 2, 3.7, .12, 1.0), .7)]
S['alarm'] = [norm(cut(band(og('siren-1'), 200, 3800), 3.45, 4.9, .05, .35), .7)]
S['heart'] = [norm(cut(drive(og('heartbeat-1'), 5), 0, .95, fo=.2), .9)]
S['lever'] = [norm(cut(og('lever-1'))), norm(cut(og('lever-2')))]
S['latch'] = [norm(cut(rpg('metalLatch'))), norm(cut(og('unlock-4'), .13))]
S['take'] = [norm(mix((cut(rpg('metalClick'), .06), 0, .8), (cut(rpg('beltHandle2'), .08), .05, .5)))]
S['servo'] = [norm(cut(band(speed(sci(f'engineCircular_00{i}'), 1.2), 120, 2600), .3 + i * .2, .9 + i * .2, .06, .2), .6) for i in (1, 2)]
S['breath'] = [norm(cut(og('breath-1'), 0, None, fo=.1), .6), norm(cut(og('breath-2'), 0, None, fo=.08), .6)]
S['spark'] = [norm(cut(og('electric-1'), a, a + .55, .004, .25), .7) for a in (.1, 1.1)]
S['whoosh'] = [norm(cut(og('whoosh-4'), .0, .6, .03, .4), .6)]
S['radio'] = [norm(cut(band(sci('computerNoise_003'), 500, 4000), a, a + .16, .004, .05), .5) for a in (.1, .9, 1.7)]
S['click'] = [norm(cut(load('ui-audio/click1'), 0, .2)), norm(cut(load('ui-audio/switch3'), 0, .25))]
S['good'] = [norm(cut(load('interface-sounds/confirmation_002'), 0, .9, fo=.25), .7)]
S['bad'] = [norm(mix((cut(load('interface-sounds/error_006')), 0, 1), (cut(load('interface-sounds/error_008')), 0, .8), (cut(load('interface-sounds/error_008')), .16, .8)), .7)]
t = np.arange(int(.5 * SR)) / SR; w = sum(np.sin(2 * np.pi * f * t + 2.2 * np.sin(2 * np.pi * 31 * t)) for f in (2620, 2790)); e = np.clip(t / .02, 0, 1) * np.clip((.5 - t) / .06, 0, 1); S['whistle'] = [norm(w * e * (.75 + .25 * np.sin(2 * np.pi * 31 * t)) + np.random.default_rng(3).normal(size=len(t)) * .12 * e, .55)]
def loop(x, a, n, f):  # uzluksiz takrorlanadigan bo'lak: oxiri boshiga silliq qo'shiladi
    k, m, i = int(f * SR), int(n * SR), int(a * SR); y = x[i:i + m + k].copy(); q = np.linspace(0, 1, k); y[:k] = y[:k] * np.sqrt(q) + y[m:m + k] * np.sqrt(1 - q); return y[:m]
hum = norm(loop(band(fs('generator-2'), 35, 420), 1, 7, 1.2), .6); S['hum'] = [np.concatenate([hum[-int(.15 * SR):], hum, hum[:int(.15 * SR)]])]

gap = np.zeros(int(.06 * SR)); mark = np.zeros(int(.4 * SR)); mark[int(.1 * SR):int(.1 * SR) + 6] = .95; out, pos, M = [mark], len(mark), {}
for k, v in S.items():
    M[k] = []
    for x in v: M[k].append([round(pos / SR, 4), round(len(x) / SR, 4)]); out += [x, gap]; pos += len(x) + len(gap)
y = np.concatenate(out).astype(np.float32)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/assets/sfx.mp3'], input=y.tobytes(), check=True)
open(f'{OUT}/sfxmap.js', 'w').write('// tools/shift09/sounds.py yozgan: nom -> [boshlanishi, uzunligi] variantlari. MARK: fayl boshidagi belgi vaqti (kechikishni topish uchun)\nexport const MARK = .1, MAP = {\n' + ',\n'.join(f"  {k}: {str(v).replace(' ', '')}" for k, v in M.items()) + ' };\n')
print(f'{pos / SR:.1f} soniya, {sum(map(len, S.values()))} ta tovush')
