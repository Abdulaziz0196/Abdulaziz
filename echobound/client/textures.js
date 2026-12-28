import * as THREE from 'three';
import { rng } from '../shared/world.js';

// Takrorlanadigan (tile) shovqin
function tileNoise(size, cells, seed, octaves = 4) {
  const out = new Float32Array(size * size); let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, r = rng(seed + o * 77), g = Float32Array.from({ length: n * n }, r);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * n, fy = y / size * n, ix = fx | 0, iy = fy | 0;
      let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = g[iy * n + ix], b = g[iy * n + (ix + 1) % n], c = g[(iy + 1) % n * n + ix], d = g[(iy + 1) % n * n + (ix + 1) % n];
      out[y * size + x] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
    }
    sum += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

function toTexture(size, fn, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), im = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const p = fn(i % size, (i / size) | 0, i); im.data[i * 4] = p[0]; im.data[i * 4 + 1] = p[1]; im.data[i * 4 + 2] = p[2]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function normalMap(h, size, k) {
  const at = (x, y) => h[((y + size) % size) * size + (x + size) % size];
  return toTexture(size, (x, y) => {
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1);
    return [(dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255];
  });
}

export function makeTextures() {
  const S = 512, n = tileNoise(S, 4, 5, 6), fine = tileNoise(S, 64, 9, 3), P2 = S / 4;
  // Shamol yo'nalishidagi qor to'lqinlari
  const snowH = n.map((v, i) => { const y = (i / S) | 0; return v * 0.7 + fine[i] * 0.075 + 0.09 * Math.sin((y / S * 7 + v * 2.2) * 6.283); });
  const panelH = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const px = x % P2, py = y % P2, seam = Math.min(px, P2 - 1 - px, py, P2 - 1 - py);
    const rivet = Math.hypot((px % 28) - 14, Math.min(py, P2 - 1 - py) - 9) < 2.2 ? 0.5 : 0;
    panelH[y * S + x] = (seam < 2 ? 0 : 1) + rivet + fine[y * S + x] * 0.05;
  }
  return {
    snowN: normalMap(snowH, S, 13),
    rockN: normalMap(tileNoise(S, 6, 21, 5), S, 11),
    panelN: normalMap(panelH, S, 1.1),
    // Ob-havo yemirgan bo'yoq: vertikal oqmalar, zang, chok iflosi
    panel: toTexture(S, (x, y, i) => { const py = y % P2, px = x % P2, d = Math.min(px, P2 - 1 - px, py, P2 - 1 - py), seam = d < 2 ? .42 : 1 - .16 * Math.exp(-d / 7), streak = n[((y >> 3) % S) * S + (x * 2) % S], g = .66 + n[i] * .34 - Math.max(0, streak - .5) * .7 * (py / P2), rust = Math.max(0, n[(i * 3 + 9000) % n.length] - .66) * 2.6, v = 255 * seam * g; return [v * (1 - rust * .15), v * (1 - rust * .55), v * (1 - rust * .8)]; }, true),
    snow: toTexture(S, (x, y, i) => { const v = 226 + n[i] * 26 + (fine[i] - .5) * 46 + (Math.sin(i * 12.9898) * 43758.5 % 1) * 13; return [v, v, Math.min(255, v + 3)]; }, true),
  };
}

export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Kiyim: paxtali kurtka choklari, to'qima, mo'yna
export function makeCloth() {
  const S = 512, n = tileNoise(S, 6, 41, 4), w = tileNoise(S, 20, 43, 3), fine = tileNoise(S, 128, 45, 1), q = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, v = (y / S * 4 + (n[i] - .5) * .1) % 1, d = Math.min(v, 1 - v) * 2, puff = Math.sqrt(Math.min(1, d * 1.15)), pucker = w[y * S + ((x * 3) % S)] * (1 - d) ** 2;
    q[i] = puff * 1.1 + pucker * .7 + w[i] * .28 + fine[i] * .03 - (d < .035 ? .25 : 0);
  }
  const weave = new Float32Array(S * S).map((_, i) => { const x = i % S, y = (i / S) | 0; return .5 * Math.abs(Math.sin(x * Math.PI / 4)) * ((y >> 2) & 1 ? 1 : .6) + .5 * Math.abs(Math.sin(y * Math.PI / 4)) + n[i] * 3; });
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'), r = rng(3);
  for (let i = 0; i < 90; i++) { const x = 14 + r() * 100, k = 60 + r() * 60 | 0, l = 60 + r() * 62; g.strokeStyle = `hsl(${28 + r() * 10} ${18 + r() * 18}% ${38 + k / 2.6}%)`; g.lineWidth = 1.2 + r() * 1.6; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + (r() - .5) * 26, 128 - l * .6, x + (r() - .5) * 46, 128 - l); g.stroke(); }
  const fur = new THREE.CanvasTexture(c); fur.colorSpace = THREE.SRGBColorSpace;
  return { quiltN: normalMap(q, S, 5), weaveN: normalMap(weave, S, 1.6), quilt: toTexture(S, (x, y, i) => { const v = 255 * Math.min(1, .62 + q[i] * .27 + (n[i] - .5) * .18); return [v, v, v]; }, true), fur };
}

// Archa shoxi: ignabarglar va ustidagi qor
export function branchTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d'), r = rng(12); g.scale(2, 2); g.lineCap = 'round';
  const twig = (x, y, a, len, w, depth) => {
    const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len; g.strokeStyle = '#3a2c20'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
    if (depth) for (let i = 1; i <= 15; i++) { const t = i / 16; for (const q of [-1, 1]) twig(x + (ex - x) * t, y + (ey - y) * t, a + q * (.85 + r() * .25), Math.min(118, (1 - t) * len * .42 + 16) * (.75 + r() * .35), 2, 0); }
    const n = len / 2.1; for (let i = 0; i < n; i++) for (const q of [-1, 1]) { const t = i / n, px = x + (ex - x) * t, py = y + (ey - y) * t, b = a + q * (.6 + r() * .5), l = 8 + r() * 7, k = r(); g.strokeStyle = `rgb(${34 + k * 34},${58 + k * 42},${44 + k * 26})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * l, py - Math.cos(b) * l); g.stroke(); }
    if (r() < .72) { const s = .15 + r() * .3; for (let i = 0; i < len * 1.7; i++) { const t = s + r() * (.95 - s); g.fillStyle = `rgba(${222 + r() * 25},${232 + r() * 18},248,${.5 + r() * .4})`; g.beginPath(); g.ellipse(x + (ex - x) * t + (r() - .5) * 12, y + (ey - y) * t + (r() - .5) * 9, .7 + r() * 2.1, .6 + r() * 1.5, r() * 3, 0, 7); g.fill(); } }
  };
  twig(128, 508, 0, 470, 7, 1);
  // Shaffof joylarga ham igna rangi beriladi, aks holda chetlarida qora hoshiya paydo bo'ladi
  const im = g.getImageData(0, 0, 512, 1024), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 90) { d[i] = 62; d[i + 1] = 84; d[i + 2] = 72; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), 512, 1024); t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; return t;
}
export function footTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(2.5px)';
  g.fillStyle = 'rgba(38,58,104,.62)'; g.beginPath(); g.ellipse(32, 44, 17, 32, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(32, 98, 14, 18, 0, 0, 7); g.fill();
  g.filter = 'blur(1px)'; g.fillStyle = 'rgba(16,28,62,.4)'; for (let y = 20; y < 112; y += 9) if (y < 70 || y > 84) g.fillRect(20, y, 24, 3.5);
  g.filter = 'blur(2px)'; g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.beginPath(); g.ellipse(32, 46, 21, 37, 0, .2, 2.6); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
