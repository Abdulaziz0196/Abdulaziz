"""SHIFT 09 PBR teksturalari (takrorlanuvchi). Ishga tushirish: python3 textures.py <chiqish papkasi>"""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; rng = np.random.default_rng(9)
def noise(n, beta, lo=0):
    f = np.fft.fftfreq(n) * n; r = np.hypot(*np.meshgrid(f, f)); r[0, 0] = 1
    a = r ** (-beta / 2); a[r < lo] = 0; a[0, 0] = 0
    x = np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) * a).real
    return x / x.std()
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def mask(n, draw, blur=0):
    im = Image.new('L', (n * 3, n * 3)); d = ImageDraw.Draw(im)
    for ox in range(3):
        for oy in range(3): draw(d, ox * n, oy * n)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im.crop((n, n, 2 * n, 2 * n)), float) / 255
def cracks(n, k, step):
    P = []
    for _ in range(k):
        x, y = rng.uniform(0, n, 2); a = rng.uniform(0, 6.28); p = [(x, y)]
        for _ in range(rng.integers(12, 34)): a += rng.normal(0, .24); x += np.cos(a) * step; y += np.sin(a) * step; p.append((x, y))
        P.append(p)
    return mask(n, lambda d, ox, oy: [d.line([(a + ox, b + oy) for a, b in p], fill=255, width=2) for p in P], .7)
def save(name, col, h, rough, metal, ao, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-gx, gy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
    im = lambda a, s, q: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{out}/{name}_{s}.jpg', quality=q, optimize=True)
    im(col, 'c', 82); im(v * .5 + .5, 'n', 84); im(np.dstack([ao, rough, metal]), 'r', 80)
mix = lambda a, b, t: a * (1 - t[..., None]) + np.array(b) * t[..., None]

n = 1024; big, mid, fine = noise(n, 3.2), noise(n, 2.1, 6), noise(n, .7, 40)
def seams(d, ox, oy, w=5):
    for p in (0, n // 2):
        d.line([(ox, oy + p), (ox + n, oy + p)], fill=255, width=w); d.line([(ox + p, oy), (ox + p, oy + n)], fill=255, width=w)
seam, seamS = mask(n, seams, 1.2), mask(n, lambda d, a, b: seams(d, a, b, 26), 12)
dot = lambda r, bl: mask(n, lambda d, ox, oy: [d.ellipse([ox + x - r, oy + y - r, ox + x + r, oy + y + r], fill=255) for x in (70, 442, 582, 954) for y in (90, 422, 602, 934)], bl)
holes, holesS = dot(11, 1.5), dot(22, 9)
pores = sm(noise(n, 1.1, 30), 2.1, 2.7); cr = cracks(n, 9, 13)
# oqib tushgan namlik izlari
st = np.repeat(noise(n, 1.6)[:1], n, 0); st = sm(st, .7, 2) * sm(noise(n, 3, 1), -.8, 1.2)
g = .47 + big * .035 + mid * .03 + fine * .014
col = np.dstack([g * 1.02, g, g * .955]); col = mix(col, (.2, .19, .17), st * .55); col = mix(col, (.36, .2, .1), sm(big + mid * .5, 1.5, 2.6) * .5)
col = mix(col, (.12, .12, .115), np.clip(seam * .9 + seamS * .3 + holes * .85 + holesS * .25 + cr * .75 + pores * .45, 0, 1))
save('wall', col, mid * .25 + fine * .12 - seam * 3 - holes * 4 - cr * 1.6 - pores * 1.3, .84 + mid * .04 - st * .35, np.zeros((n, n)), 1 - np.clip(seamS * .5 + holesS * .5, 0, .8), 1.0)
# pol: silliqlangan beton, ko'lmaklar
big, mid, fine = noise(n, 3), noise(n, 2, 6), noise(n, .8, 40); cr = cracks(n, 12, 12); wet = sm(big + mid * .22, .55, 1.0); scr = cracks(n, 30, 9)
g = .36 + big * .03 + mid * .032 + fine * .016; col = np.dstack([g * 1.01, g, g * .96]); col = mix(col, (.17, .155, .135), sm(-big + mid * .6, .6, 2) * .6); col = mix(col, (.12, .125, .125), wet * .55); col = mix(col, (.5, .49, .46), scr * .16)
col = mix(col, (.07, .07, .07), np.clip(seam + seamS * .3 + cr * .8, 0, 1))
save('floor', col, (mid * .25 + fine * .14) * (1 - wet * .93) - seam * 3 - cr * 1.5, .74 + mid * .07 - wet * .64, np.zeros((n, n)), 1 - seamS * .5, 1.0)
# bo'yalgan, qirilgan, zanglagan metall
n = 1024; big, mid, fine = noise(n, 3), noise(n, 2, 4), noise(n, .7, 30); chip = sm(mid + big * .5, 1.35, 1.6); edge = sm(mid + big * .5, 1.1, 1.4) - chip; rust = sm(noise(n, 2.4, 2), .3, 1.6); br = np.repeat(noise(n, .6)[:, :1], n, 1)
g = .74 + big * .035 + mid * .035 + fine * .018 + br * .01; col = np.dstack([g, g, g]); col = mix(col, (.42, .23, .12), np.clip(chip * rust * 1.2 + edge * .5, 0, .92)); col = mix(col, (.62, .62, .62), chip * (1 - rust))
save('metal', col, mid * .1 + fine * .1 - chip * .9, .47 + mid * .05 + chip * rust * .4 + fine * .03, np.clip(.35 + chip * (1 - rust) * .6 - chip * rust * .3, 0, 1), np.ones((n, n)), .9)
