// Barcha belgi va teksturalar kod bilan chiziladi, tashqi rasm yo'q.
import * as THREE from 'three';
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// GEGO yozuvi: x,y - markaz, h - balandlik
export function word(g, x, y, h, color, gap = .28) {
  const w = h * 1.45, s = h * .2, W = 4 * w + 3 * gap * h; let X = x - W / 2;
  g.save(); g.strokeStyle = color; g.lineWidth = s; g.lineJoin = 'round'; g.lineCap = 'butt';
  const t = y - h / 2 + s / 2, b = y + h / 2 - s / 2, r = h * .22;
  for (const ch of 'GEGO') {
    const l = X + s / 2, R = X + w - s / 2; g.beginPath();
    if (ch === 'O') g.roundRect(l, t, R - l, b - t, r);
    if (ch === 'E') { g.moveTo(X + w, t); g.lineTo(l + r, t); g.arcTo(l, t, l, t + r, r); g.lineTo(l, b - r); g.arcTo(l, b, l + r, b, r); g.lineTo(X + w, b); g.moveTo(l, y); g.lineTo(X + w * .93, y); }
    if (ch === 'G') { g.moveTo(X + w, t); g.lineTo(l + r, t); g.arcTo(l, t, l, t + r, r); g.lineTo(l, b - r); g.arcTo(l, b, l + r, b, r); g.lineTo(R - r, b); g.arcTo(R, b, R, b - r, r); g.lineTo(R, y); g.lineTo(X + w * .5, y); }
    g.stroke(); X += w + gap * h;
  }
  g.restore();
}
// Qalqon-G belgisi
export function shield(g, x, y, h, color) {
  g.save(); g.translate(x, y); g.scale(h, h); g.strokeStyle = color; g.lineWidth = .13; g.lineJoin = 'miter'; g.beginPath();
  g.moveTo(.62, -.42); g.lineTo(-.28, -.42); g.lineTo(-.55, -.12); g.lineTo(-.08, .42); g.lineTo(.34, -.03); g.lineTo(-.06, -.03); g.stroke(); g.restore();
}
export function wordTex(color = '#fff', gap) { const [c, g] = cv(1024, 192); word(g, 512, 96, 130, color, gap); return tex(c); }
export function shieldTex(color = '#fff') { const [c, g] = cv(256, 256); shield(g, 128, 128, 170, color); return tex(c); }
export function carbon() {
  const n = 128, q = n / 8, [c, g] = cv(n, n);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const over = ((i + j) & 3) < 2, l = g.createLinearGradient(over ? i * q : 0, over ? 0 : j * q, over ? (i + 1) * q : 0, over ? 0 : (j + 1) * q);
    const [a, b] = over ? ['#24282c', '#3a4046'] : ['#14171a', '#22262a'];
    l.addColorStop(0, a); l.addColorStop(.5, b); l.addColorStop(1, a); g.fillStyle = l; g.fillRect(i * q, j * q, q + 1, q + 1);
  }
  return tex(c, true);
}
export function honey() {
  const [c, g] = cv(120, 208); g.fillStyle = '#020303'; g.fillRect(0, 0, 120, 208); g.strokeStyle = '#2b3137'; g.lineWidth = 13;
  const hex = (x, y) => { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + 69 * Math.sin(i * Math.PI / 3), y + 69 * Math.cos(i * Math.PI / 3)); g.closePath(); g.stroke(); };
  for (const [x, y] of [[0, 0], [120, 0], [60, 104], [0, 208], [120, 208]]) hex(x, y);
  const t = tex(c, true); return t;
}
export function label(t) {
  const [c, g] = cv(640, 112); g.font = '600 58px "Saira",sans-serif'; const w = g.measureText(t).width + 56; g.fillStyle = 'rgba(4,14,24,.9)'; g.beginPath(); g.roundRect(320 - w / 2, 8, w, 96, 20); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 320, 58); return tex(c);
}
export function stars() { const [c, g] = cv(1024, 1024); g.fillStyle = '#04070b'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 150; i++) { const a = Math.random() ** 3; g.fillStyle = `rgba(150,215,255,${.35 + a * .65})`; g.beginPath(); g.arc(Math.random() * 1024, Math.random() * 1024, 0.5 + a * 1.1, 0, 7); g.fill(); } return tex(c, true); }

/* ---------- Realistik yuza teksturalari ---------- */
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77);
// Balandlik massividan normal xarita (takrorlanuvchi)
function normalMap(n, h, k) {
  const [c, g] = cv(n, n), im = g.createImageData(n, n), at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = (at(x - 1, y) - at(x + 1, y)) * k, b = (at(x, y + 1) - at(x, y - 1)) * k, l = 1 / Math.hypot(a, b, 1), i = (y * n + x) * 4;
    im.data[i] = (a * l * .5 + .5) * 255; im.data[i + 1] = (-b * l * .5 + .5) * 255; im.data[i + 2] = (l * .5 + .5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function noise(n, cells) { // silliq takrorlanuvchi shovqin
  const g = Float32Array.from({ length: cells * cells }, rnd), o = new Float32Array(n * n), s = t => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0, a = s(u - i), b = s(v - j), q = (p, r) => g[(r % cells) * cells + p % cells]; o[y * n + x] = (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }
  return o;
}
export function leather() {
  const n = 256, m = 17, p = Array.from({ length: m * m }, () => [rnd(), rnd()]), h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * m, v = y / n * m, i = u | 0, j = v | 0; let a = 9, b = 9;
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const q = p[((j + dj + m) % m) * m + (i + di + m) % m], d = Math.hypot(i + di + q[0] - u, j + dj + q[1] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    h[y * n + x] = Math.min(1, (b - a) * 3.2);
  }
  return normalMap(n, h, .8);
}
export function suede() { const a = noise(256, 128), b = noise(256, 32); return normalMap(256, a.map((v, i) => v + b[i] * .8), .75); }
export function perf() { const n = 128, h = new Float32Array(n * n).fill(1); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const [a, b] of [[32, 32], [96, 96]]) if (Math.hypot(x - a, y - b) < 13) h[y * n + x] = 0; return normalMap(n, h, 2.2); }
export function perfMap() { const [c, g] = cv(128, 128); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#111'; for (const [a, b] of [[32, 32], [96, 96]]) { g.beginPath(); g.arc(a, b, 12, 0, 7); g.fill(); } return tex(c, true); }
export function stitch() { const [c, g] = cv(64, 8); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(6, 0, 42, 8, 4); g.fill(); return tex(c, true); }
export function carpet() { const [c, g] = cv(256, 256); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 8 + rnd() * 26 | 0; g.fillStyle = `rgb(${v},${v + 1},${v + 3})`; g.fillRect(rnd() * 256, rnd() * 256, 1.5, 3); } return tex(c, true); }
export function marble() {
  const n = 1024, [c, g] = cv(n, n); g.fillStyle = '#3a3f45'; g.fillRect(0, 0, n, n); g.filter = 'blur(22px)';
  for (let i = 0; i < 90; i++) { const v = 34 + rnd() * 48 | 0; g.fillStyle = `rgba(${v},${v + 3},${v + 7},.5)`; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 30 + rnd() * 150, 15 + rnd() * 60, rnd() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 70; i++) { let x = rnd() * n, y = rnd() * n, a = .5 + rnd() * .7; g.filter = `blur(${i % 4 ? .8 : 3}px)`; g.strokeStyle = `rgba(178,188,198,${.08 + rnd() * .3})`; g.lineWidth = .6 + rnd() * 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 26; k++) { a += (rnd() - .5) * .9; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y); } g.stroke(); }
  return tex(c, true);
}
export function concrete() { const n = 512, [c, g] = cv(n, n), a = noise(n, 8), b = noise(n, 64), d = noise(n, 256), im = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = 62 + a[i] * 46 + b[i] * 24 + d[i] * 18; im.data.set([v, v * 1.02, v * 1.05, 255], i * 4); } g.putImageData(im, 0, 0); return tex(c, true); }
export function rubberSide() { const [c, g] = cv(2048, 64); g.fillStyle = '#17181a'; g.fillRect(0, 0, 2048, 64); g.fillStyle = '#3c4044'; g.font = 'bold 34px sans-serif'; for (let i = 0; i < 2; i++) { word(g, 260 + i * 1024, 32, 30, '#5a6066'); g.fillText('355/30 R21', 640 + i * 1024, 44); } return tex(c, true); }

const font = (w, s) => `${w} ${s}px Saira, "Helvetica Neue", Arial, sans-serif`;
export function screen() {
  const W = 1024, H = 1456, [c, g] = cv(W, H), b = g.createRadialGradient(W / 2, 560, 40, W / 2, 560, 900); b.addColorStop(0, '#0b3158'); b.addColorStop(.55, '#041222'); b.addColorStop(1, '#01050a'); g.fillStyle = b; g.fillRect(0, 0, W, H);
  g.fillStyle = '#dcefff'; g.font = font(500, 42); g.textAlign = 'left'; g.fillText('10:24', 60, 84); g.textAlign = 'right'; g.fillText('22°C', W - 60, 84);
  g.shadowColor = '#2aa7ff'; g.shadowBlur = 60; shield(g, W / 2 + 10, 440, 330, '#57c2ff'); g.shadowBlur = 24; word(g, W / 2, 720, 88, '#ffffff'); g.shadowBlur = 0;
  g.strokeStyle = 'rgba(90,180,240,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 890); g.lineTo(W - 60, 890); g.moveTo(60, 1270); g.lineTo(W - 60, 1270); g.stroke();
  g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#eaf6ff'; g.textAlign = 'center';
  const card = (i, t, d) => { const x = 60 + i * 308, y = 925; g.fillStyle = 'rgba(40,110,170,.28)'; g.beginPath(); g.roundRect(x, y, 288, 310, 28); g.fill(); g.save(); g.translate(x + 144, y + 125); g.beginPath(); d(); g.stroke(); g.restore(); g.fillStyle = '#dcefff'; g.font = font(500, 40); g.fillText(t, x + 144, y + 268); };
  card(0, 'Xarita', () => { g.moveTo(0, -58); g.lineTo(46, 55); g.lineTo(0, 28); g.lineTo(-46, 55); g.closePath(); });
  card(1, 'Musiqa', () => { g.moveTo(-22, 42); g.lineTo(-22, -48); g.lineTo(44, -60); g.lineTo(44, 30); g.moveTo(-22, 42); g.arc(-40, 42, 18, 0, 7); g.moveTo(44, 30); g.arc(26, 30, 18, 0, 7); });
  card(2, 'Telefon', () => { g.moveTo(-48, -40); g.bezierCurveTo(-52, 10, 0, 62, 48, 52); g.lineTo(52, 22); g.lineTo(24, 8); g.lineTo(10, 22); g.bezierCurveTo(-6, 14, -18, 0, -24, -14); g.lineTo(-10, -30); g.lineTo(-24, -56); g.closePath(); });
  for (let i = 0; i < 5; i++) { const x = 140 + i * 186; g.lineWidth = 6; g.strokeStyle = i === 2 ? '#57c2ff' : '#9cc3dc'; g.beginPath(); if (i === 0) { g.moveTo(x - 26, 1364); g.lineTo(x, 1340); g.lineTo(x + 26, 1364); g.moveTo(x - 18, 1360); g.lineTo(x - 18, 1390); g.lineTo(x + 18, 1390); g.lineTo(x + 18, 1360); } else if (i === 2) { shield(g, x, 1366, 58, '#57c2ff'); } else if (i === 4) { g.arc(x, 1366, 24, 0, 7); g.moveTo(x, 1342); g.lineTo(x, 1366); } else { g.arc(x, 1366, 25, -.9, 4.1); } g.stroke(); }
  const t = tex(c); t.anisotropy = 16; return t;
}
let clBg;
export function clusterDraw(g, { kmh = 0, gear = 'P', rpm = 0 } = {}) {
  if (!clBg) { const [c, g] = cv(1536, 620); clBg = c; g.fillStyle = '#01040a'; g.fillRect(0, 0, 1536, 620); const b = g.createRadialGradient(768, 330, 20, 768, 330, 520); b.addColorStop(0, '#0a2f57'); b.addColorStop(1, 'rgba(1,4,10,0)'); g.fillStyle = b; g.fillRect(0, 0, 1536, 620);
    for (let i = 0; i <= 40; i++) { const a = Math.PI * (.78 + 1.44 * i / 40), r = i % 5 ? 196 : 180; g.strokeStyle = i > 35 ? '#ff4a3a' : i % 5 ? '#5f8fb0' : '#e6f4ff'; g.lineWidth = i % 5 ? 3 : 6; g.beginPath(); g.moveTo(768 + Math.cos(a) * 207, 335 + Math.sin(a) * 207); g.lineTo(768 + Math.cos(a) * r, 335 + Math.sin(a) * r); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = '#a9cfe8'; g.font = font(500, 42); g.fillText('km/h', 768, 462); word(g, 768, 58, 42, '#57c2ff'); g.textAlign = 'left'; ['SPORT', 'COMFORT', 'RACE'].forEach((t, i) => { g.fillStyle = i ? '#8fb2c8' : '#fff'; g.font = font(i ? 400 : 600, 48); g.fillText(t, 1130, 240 + i * 92); g.strokeStyle = i ? '#3c5d74' : '#ffb03a'; g.lineWidth = 6; g.beginPath(); g.arc(1090, 224 + i * 92, 15, 0, 7); g.stroke(); });
    g.strokeStyle = '#38aeff'; g.lineWidth = 7; g.beginPath(); g.moveTo(270, 170); g.lineTo(230, 330); g.lineTo(300, 460); g.lineTo(470, 460); g.stroke(); g.fillStyle = '#a9cfe8'; g.font = font(500, 40); g.fillText('100%', 290, 330); g.fillText('520 km', 290, 392); }
  g.drawImage(clBg, 0, 0); g.lineCap = 'butt'; g.lineWidth = 22; g.strokeStyle = '#0c3a63'; g.beginPath(); g.arc(768, 335, 226, Math.PI * .78, Math.PI * 2.22); g.stroke(); if (rpm > .01) { g.strokeStyle = rpm > .9 ? '#ff4a3a' : '#38aeff'; g.beginPath(); g.arc(768, 335, 226, Math.PI * .78, Math.PI * (.78 + 1.44 * Math.min(1, rpm))); g.stroke(); }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = font(600, 190); g.fillText(kmh, 768, 396); g.font = font(600, 66); g.fillText(gear, 768, 548);
}
export function cluster() { const [c, g] = cv(1536, 620); clusterDraw(g); const t = tex(c); t.anisotropy = 16; return t; }
export function wheelBtn() { const [c, g] = cv(256, 128); g.fillStyle = '#07090c'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#d7ebf8'; g.lineWidth = 5; g.lineCap = 'round'; for (const [x, d] of [[46, 0], [128, 1], [210, 2]]) { g.beginPath(); if (d === 0) { g.moveTo(x - 14, 64); g.lineTo(x + 14, 64); } if (d === 1) g.arc(x, 64, 17, 0, 7); if (d === 2) { g.moveTo(x - 14, 64); g.lineTo(x + 14, 64); g.moveTo(x, 50); g.lineTo(x, 78); } g.stroke(); } return tex(c); }
