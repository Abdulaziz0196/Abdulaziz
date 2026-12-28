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
  const t = tex(c, true); t.repeat.set(5, 5); return t;
}
export function honey() {
  const [c, g] = cv(120, 208); g.fillStyle = '#020303'; g.fillRect(0, 0, 120, 208); g.strokeStyle = '#2b3137'; g.lineWidth = 13;
  const hex = (x, y) => { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + 69 * Math.sin(i * Math.PI / 3), y + 69 * Math.cos(i * Math.PI / 3)); g.closePath(); g.stroke(); };
  for (const [x, y] of [[0, 0], [120, 0], [60, 104], [0, 208], [120, 208]]) hex(x, y);
  const t = tex(c, true); t.repeat.set(9, 5.2); return t;
}
export function screen() {
  const [c, g] = cv(512, 720); const b = g.createRadialGradient(256, 300, 20, 256, 300, 460); b.addColorStop(0, '#0a2c52'); b.addColorStop(1, '#02060c');
  g.fillStyle = b; g.fillRect(0, 0, 512, 720); shield(g, 256, 230, 190, '#4fc3ff'); word(g, 256, 400, 52, '#fff');
  g.fillStyle = '#bfe6ff'; g.font = '30px sans-serif'; g.textAlign = 'center'; ['Xarita', 'Musiqa', 'Telefon'].forEach((t, i) => { g.fillText(t, 96 + i * 160, 610); g.fillStyle = '#4fc3ff'; g.fillRect(66 + i * 160, 545, 60, 6); g.fillStyle = '#bfe6ff'; });
  return tex(c);
}
export function cluster() {
  const [c, g] = cv(768, 320); g.fillStyle = '#02060c'; g.fillRect(0, 0, 768, 320); g.strokeStyle = '#1f9dff'; g.lineWidth = 9;
  g.beginPath(); g.arc(384, 175, 122, Math.PI * .8, Math.PI * 2.2); g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 118px sans-serif'; g.fillText('0', 384, 205); g.font = '28px sans-serif'; g.fillText('km/h', 384, 246); g.font = 'bold 34px sans-serif'; g.fillText('P', 384, 292);
  word(g, 384, 26, 22, '#4fc3ff'); g.font = '27px sans-serif'; g.textAlign = 'left'; ['SPORT', 'COMFORT', 'RACE'].forEach((t, i) => { g.fillStyle = i ? '#9fb8c8' : '#4fc3ff'; g.fillText(t, 570, 130 + i * 52); });
  g.lineWidth = 4; g.beginPath(); g.moveTo(200, 60); g.lineTo(60, 160); g.lineTo(200, 280); g.stroke(); return tex(c);
}
export function label(t) {
  const [c, g] = cv(640, 112); g.font = '600 58px "Saira",sans-serif'; const w = g.measureText(t).width + 56; g.fillStyle = 'rgba(4,14,24,.9)'; g.beginPath(); g.roundRect(320 - w / 2, 8, w, 96, 20); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 320, 58); return tex(c);
}
export function stars() { const [c, g] = cv(512, 512); g.fillStyle = '#020407'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 260; i++) { const a = Math.random(); g.fillStyle = `rgba(150,215,255,${.35 + a * .65})`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, .7 + a * 1.4, 0, 7); g.fill(); } return tex(c, true); }
