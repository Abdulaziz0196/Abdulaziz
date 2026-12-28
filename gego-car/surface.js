// Sirt vositalari: splayn to'r, sirtni sohalarga aniq kesish, qalinlik berish.
// O'qlar: +x old tomon, +y tepa, +z o'ng tomon. Birlik: metr.
import * as THREE from 'three';

let nextId = 1;
const V = (x, y, z, a, b, c) => ({ x, y, z, a, b, c, id: nextId++ });

// Notekis qadamli Hermite splayn. ks - tugunlar, ps - qiymatlar.
function hermite(ks, ps, t, ghost) {
  const n = ks.length; let i = 0;
  while (i < n - 2 && t > ks[i + 1]) i++;
  const h = ks[i + 1] - ks[i], s = (t - ks[i]) / h;
  const slope = j => (ps[j + 1] - ps[j]) / (ks[j + 1] - ks[j]);
  const tan = j => {
    if (j === 0) return ghost === undefined ? slope(0) : ghost;
    if (j === n - 1) return slope(n - 2);
    const h0 = ks[j] - ks[j - 1], h1 = ks[j + 1] - ks[j];
    return (slope(j - 1) * h1 + slope(j) * h0) / (h0 + h1);
  };
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * ps[i] + (s3 - 2 * s2 + s) * h * tan(i) + (3 * s2 - 2 * s3) * ps[i + 1] + (s3 - s2) * h * tan(i + 1);
}

// [[x,qiymat],...] jadvalidan silliq funksiya
export function curve(pairs) {
  const p = [...pairs].sort((a, b) => a[0] - b[0]), k = p.map(q => q[0]), v = p.map(q => q[1]);
  return x => hermite(k, v, Math.min(Math.max(x, k[0]), k[k.length - 1]));
}

// Nazorat nuqtalari to'ridan [qator][ustun] = [x,y,z] silliq to'r
export function loft(rows, nu, nv, sym = true) {
  const R = rows.length, C = rows[0].length, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const ku = [0], kv = [0];
  for (let i = 1; i < R; i++) { let s = 0; for (let k = 0; k < C; k++) s += d(rows[i][k], rows[i - 1][k]); ku.push(ku[i - 1] + Math.max(s / C, .04)); }
  for (let k = 1; k < C; k++) { let s = 0; for (let i = 0; i < R; i++) s += d(rows[i][k], rows[i][k - 1]); kv.push(kv[k - 1] + Math.max(s / R, .04)); }
  const cols = [];
  for (let i = 0; i <= nu; i++) {
    const t = ku[R - 1] * i / nu;
    cols.push(rows[0].map((_, k) => [0, 1, 2].map(c => hermite(ku, rows.map(r => r[k][c]), t))));
  }
  return cols.map(q => Array.from({ length: nv + 1 }, (_, j) => {
    const t = kv[C - 1] * j / nv;
    return [0, 1, 2].map(c => hermite(kv, q.map(p => p[c]), t, c === 2 || !sym ? undefined : 0));
  }));
}

// Nuqtalar to'ridan uchburchaklar
// ref berilsa: erkin sirt, tashqi tomoni ref nuqtaga qaraydi. Berilmasa: o'ng yarim (z>=0)
export function mesh(P, ref) {
  const I = P.length, J = P[0].length, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const G = P.map((r, i) => r.map((p, j) => {
    const u = sub(P[Math.min(i + 1, I - 1)][j], P[Math.max(i - 1, 0)][j]), v = sub(r[Math.min(j + 1, J - 1)], r[Math.max(j - 1, 0)]);
    let n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
    if (!ref && p[2] < 1e-6) n[2] = 0;
    const l = Math.hypot(...n) || 1;
    return V(p[0], p[1], ref ? p[2] : Math.max(p[2], 0), n[0] / l, n[1] / l, n[2] / l);
  }));
  // O'ng yarim kuzovda normallar tashqariga (+z) qarashi kerak
  let out = 0; for (const r of G) for (const v of r) out += ref ? v.a * (ref[0] - v.x) + v.b * (ref[1] - v.y) + v.c * (ref[2] - v.z) : v.c;
  if (out < 0) for (const r of G) for (const v of r) { v.a = -v.a; v.b = -v.b; v.c = -v.c; }
  const T = [];
  for (let i = 0; i < I - 1; i++) for (let j = 0; j < J - 1; j++) {
    const a = G[i][j], b = G[i + 1][j], c = G[i + 1][j + 1], e = G[i][j + 1];
    T.push([a, c, b], [a, e, c]);
  }
  // Yo'nalish tekshiruvi: normal va aylanish tartibi mos bo'lsin
  let s = 0;
  for (const [a, b, c] of T) {
    const u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - a.x, c.y - a.y, c.z - a.z];
    s += (u[1] * v[2] - u[2] * v[1]) * a.a + (u[2] * v[0] - u[0] * v[2]) * a.b + (u[0] * v[1] - u[1] * v[0]) * a.c;
  }
  return s < 0 ? T.map(([a, b, c]) => [a, c, b]) : T;
}

// f>0 qismini aniq chegara bilan qoldiradi
export function clip(T, f) {
  const val = new Map(), cut = new Map(), out = [];
  const F = v => { let q = val.get(v); if (q === undefined) val.set(v, q = f(v) || 1e-9); return q; };
  const mid = (a, b) => {
    const k = Math.min(a.id, b.id) * 67108864 + Math.max(a.id, b.id); let m = cut.get(k);
    if (!m) {
      const t = F(a) / (F(a) - F(b)), L = (p, q) => p + (q - p) * t;
      const n = [L(a.a, b.a), L(a.b, b.b), L(a.c, b.c)], l = Math.hypot(...n) || 1;
      cut.set(k, m = V(L(a.x, b.x), L(a.y, b.y), L(a.z, b.z), n[0] / l, n[1] / l, n[2] / l));
    }
    return m;
  };
  for (const t of T) {
    const s = t.map(v => F(v) > 0), c = s[0] + s[1] + s[2];
    if (c === 3) out.push(t);
    else if (c) {
      const i = c === 1 ? s.indexOf(true) : s.indexOf(false), a = t[i], b = t[(i + 1) % 3], d = t[(i + 2) % 3];
      const m = mid(a, b), n = mid(a, d);
      if (c === 1) out.push([a, m, n]); else out.push([m, b, d], [m, d, n]);
    }
  }
  return out;
}
// Ikkiga bo'lish: [ichi, tashqarisi], orada g yarim tirqish
export const split = (T, f, g = 0) => [clip(T, v => f(v) - g), clip(T, v => -f(v) - g)];

// Ko'pburchakgacha ishorali masofa (ichida musbat)
export function poly(pts) {
  return (x, y) => {
    let d = 1e9, w = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) w = !w;
    }
    return w ? d : -d;
  };
}

const TEX = 3.2; // karbon teksturasi zichligi, takror/metr
function build(tris) {
  const p = [], n = [], uv = [], idx = [], m = new Map();
  const add = v => {
    let i = m.get(v);
    if (i === undefined) {
      i = p.length / 3; m.set(v, i); p.push(v.x, v.y, v.z); n.push(v.a, v.b, v.c);
      Math.abs(v.a) > .75 ? uv.push(v.z * TEX, v.y * TEX) : uv.push(v.x * TEX, (Math.abs(v.b) > Math.abs(v.c) ? v.z : v.y) * TEX);
    }
    idx.push(i);
  };
  for (const t of tris) t.forEach(add);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); return g;
}
export const shift = (T, d) => {
  const m = new Map(), f = v => m.get(v) || (m.set(v, V(v.x + v.a * d, v.y + v.b * d, v.z + v.c * d, v.a, v.b, v.c)), m.get(v));
  return T.map(t => t.map(f));
};
// Chegara bo'ylab ichkariga devor
function rim(T, depth) {
  const e = new Map(), key = (a, b) => a.id * 67108864 + b.id;
  for (const t of T) for (let i = 0; i < 3; i++) e.set(key(t[i], t[(i + 1) % 3]), [t[i], t[(i + 1) % 3]]);
  const out = [];
  for (const [a, b] of e.values()) {
    if (e.has(key(b, a)) || (a.z < 1e-4 && b.z < 1e-4)) continue;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    let n = [dy * a.c - dz * a.b, dz * a.a - dx * a.c, dx * a.b - dy * a.a]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    const q = (v, k) => V(v.x - v.a * k, v.y - v.b * k, v.z - v.c * k, ...n);
    const A = q(a, 0), B = q(b, 0), C = q(b, depth), D = q(a, depth);
    out.push([A, C, B], [A, D, C]);
  }
  return out;
}
// Panel: tashqi yuz + ichki yuz va chetlar
export function panel(T, mat, inner, depth = .025) {
  const g = new THREE.Group(); if (!T.length) return g;
  const o = new THREE.Mesh(build(T), mat); o.castShadow = o.receiveShadow = true; g.add(o);
  if (inner) {
    const back = shift(T, -depth).map(([a, b, c]) => [a, c, b]);
    const f = new Map(), flip = v => f.get(v) || (f.set(v, V(v.x, v.y, v.z, -v.a, -v.b, -v.c)), f.get(v));
    g.add(new THREE.Mesh(build([...back.map(t => t.map(flip)), ...rim(T, depth)]), inner));
  }
  return g;
}
// Chuqurcha: yuzani ichkariga suradi va devorlarini yopadi
export function recess(T, mat, wall, depth) {
  const g = new THREE.Group(); if (!T.length) return g;
  g.add(new THREE.Mesh(build(shift(T, -depth)), mat));
  g.add(new THREE.Mesh(build(rim(T, depth)), wall)); return g;
}
// Sirtga tushirish: (y,z) yoki (x,y) yoki (x,z) bo'yicha eng tashqi nuqta
export function project(T, axis, sign, a, b, lift = .004) {
  const A = axis === 'x' ? ['z', 'y'] : axis === 'z' ? ['x', 'y'] : ['x', 'z']; let best = null, bv = -1e9;
  for (const [p, q, r] of T) {
    const px = p[A[0]], py = p[A[1]], qx = q[A[0]], qy = q[A[1]], rx = r[A[0]], ry = r[A[1]];
    if ((px > a && qx > a && rx > a) || (px < a && qx < a && rx < a) || (py > b && qy > b && ry > b) || (py < b && qy < b && ry < b)) continue;
    const D = (qy - ry) * (px - rx) + (rx - qx) * (py - ry); if (Math.abs(D) < 1e-12) continue;
    const u = ((qy - ry) * (a - rx) + (rx - qx) * (b - ry)) / D, v = ((ry - py) * (a - rx) + (px - rx) * (b - ry)) / D, w = 1 - u - v;
    if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
    const m = k => p[k] * u + q[k] * v + r[k] * w, s = m(axis) * sign;
    if (s > bv) { bv = s; best = new THREE.Vector3(m('x') + m('a') * lift, m('y') + m('b') * lift, m('z') + m('c') * lift); }
  }
  return best;
}
