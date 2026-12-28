// Avtomobil fizikasi: olti erkinlik darajali qattiq jism, to'rtta mustaqil osma, shina, dvigatel, uzatmalar qutisi, ezilish. SI birliklarda.
// Kuzov o'qlari: x - oldinga, y - tepaga, z - o'ngga. (x,y,z) - og'irlik markazi.
const G = 9.81, R = .355, L = 2.856, M = 1420, A = 1.63, B = L - A, H = .43, T = .82, IX = 540, IY = 2050, IZ = 1850;
const GEARS = [3.4, 2.25, 1.65, 1.28, 1.04, .88, .76], FINAL = 4.0, RED = 8500, IDLE = 950, SX = .10, SY = .125;
export const SPEC = { RED, IDLE, R, H };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), torque = n => { const x = n / 1000; return x < 2.5 ? 400 + x * 138 : x < 6.8 ? 745 + 45 * Math.sin((x - 2.5) / 4.3 * Math.PI) : Math.max(0, 745 - (x - 6.8) * 95); };
const W = [[A, T, 1], [-B, T, 0], [A, -T, 1], [-B, -T, 0]]; // old-o'ng, orqa-o'ng, old-chap, orqa-chap
const FS = [M * G * B / L / 2, M * G * A / L / 2], KS = [70000, 82000], CB = [5200, 6000], CR = [6800, 7600], ARB = [46000, 30000];
// Ezilish halqasi: kuzov atrofidagi nuqtalar (og'irlik markaziga nisbatan) va ichkariga yo'nalish
export const RING = [[2.66, 0, -1, 0], [2.64, .45, -1, 0], [2.64, -.45, -1, 0], [2.50, .88, -.8, -.6], [2.50, -.88, -.8, .6], [1.63, .99, 0, -1], [1.63, -.99, 0, 1], [.75, .97, 0, -1], [.75, -.97, 0, 1], [-.15, .98, 0, -1], [-.15, -.98, 0, 1], [-1.2, 1, 0, -1], [-1.2, -1, 0, 1], [-1.95, .90, .8, -.6], [-1.95, -.90, .8, .6], [-2.08, .45, 1, 0], [-2.08, -.45, 1, 0], [-2.1, 0, 1, 0]];
const CMAX = RING.map(p => p[2] ? .52 : .17), HULL = [[2.45, -.31, .75], [2.45, -.31, -.75], [-1.9, -.27, .8], [-1.9, -.27, -.8], [.3, -.32, .9], [.3, -.32, -.9], [2.3, .1, .8], [2.3, .1, -.8], [-1.9, .36, .85], [-1.9, .36, -.85], [.55, .72, .52], [.55, .72, -.52], [-.5, .8, .55], [-.5, .8, -.55], [1.2, .38, .9], [1.2, .38, -.9], [-2.0, .72, .9], [-2.0, .72, -.9]];
export class Car {
  constructor() { this.assist = true; this.repair(); this.reset(0, 0, 0); }
  repair() { this.crush = RING.map(() => 0); this.dm = { pull: 0, power: 1, total: 0 }; }
  reset(x, z, th) { Object.assign(this, { x, y: H + ground(x, z).h, z, q: [0, Math.sin(th / 2), 0, Math.cos(th / 2)], vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, st: 0, si: 0, thr: 0, brk: 0, gear: 1, rpm: IDLE, cut: 0, hold: 0, ax: 0, ay: 0, slip: [0, 0, 0, 0], sy: [0, 0, 0, 0], w: [0, 0, 0, 0], rot: [0, 0, 0, 0], load: [0, 0, 0, 0], surf: [1, 1, 1, 1], comp: [0, 0, 0, 0], air: 0, hits: [], scrape: 0 }); this.axes(); }
  launch(kmh, gear = 3) { const v = kmh / 3.6; this.vx = this.F[0] * v; this.vz = this.F[2] * v; this.w.fill(v / R); this.gear = gear; this.axes(); }
  axes() { const [a, b, c, d] = this.q; this.F = [1 - 2 * (b * b + c * c), 2 * (a * b + c * d), 2 * (a * c - b * d)]; this.U = [2 * (a * b - c * d), 1 - 2 * (a * a + c * c), 2 * (b * c + a * d)]; this.S = [2 * (a * c + b * d), 2 * (b * c - a * d), 1 - 2 * (a * a + b * b)]; const { F, U, S } = this; this.u = this.vx * F[0] + this.vy * F[1] + this.vz * F[2]; this.v = this.vx * S[0] + this.vy * S[1] + this.vz * S[2]; this.r = this.wx * U[0] + this.wy * U[1] + this.wz * U[2]; this.th = Math.atan2(-F[2], F[0]); }
  get kmh() { return Math.hypot(this.vx, this.vz) * 3.6; }
  at(a, b, c) { const { F, U, S } = this; return [this.x + F[0] * a + U[0] * b + S[0] * c, this.y + F[1] * a + U[1] * b + S[1] * c, this.z + F[2] * a + U[2] * b + S[2] * c]; }
  vel(p) { const x = p[0] - this.x, y = p[1] - this.y, z = p[2] - this.z; return [this.vx + this.wy * z - this.wz * y, this.vy + this.wz * x - this.wx * z, this.vz + this.wx * y - this.wy * x]; }
  // Nuqtaga kuch qo'shish
  push(p, fx, fy, fz) { const x = p[0] - this.x, y = p[1] - this.y, z = p[2] - this.z; this.fx += fx; this.fy += fy; this.fz += fz; this.tx += y * fz - z * fy; this.ty += z * fx - x * fz; this.tz += x * fy - y * fx; }
  // Shu nuqta va yo'nalishdagi teskari massa
  im(p, n) { const x = p[0] - this.x, y = p[1] - this.y, z = p[2] - this.z, a = y * n[2] - z * n[1], b = z * n[0] - x * n[2], c = x * n[1] - y * n[0], { F, U, S } = this; return 1 / M + (a * F[0] + b * F[1] + c * F[2]) ** 2 / IX + (a * U[0] + b * U[1] + c * U[2]) ** 2 / IY + (a * S[0] + b * S[1] + c * S[2]) ** 2 / IZ; }
  step(dt, inp, solids) {
    const s = this; s.axes(); const speed = Math.abs(s.u), up = s.U[1]; let gas = inp.gas, brake = inp.brake; s.fx = s.fz = s.tx = s.ty = s.tz = 0; s.fy = -M * G;
    if (s.gear > 0 && s.u < .6 && brake > .2 && gas < .1) { s.hold += dt; if (s.hold > .3) { s.gear = -1; s.hold = 0; } } else if (s.gear < 0 && s.u > -.6 && gas > .2) { s.gear = 1; s.hold = 0; } else s.hold = 0;
    if (s.gear < 0) [gas, brake] = [brake * .5, gas];
    s.thr += clamp(gas - s.thr, -dt * 8, dt * 4.5); s.brk += clamp(brake - s.brk, -dt * 10, dt * 6);
    // Rul: qo'l tezligi, tezlikka qarab burchak, sirpanganda g'ildirak o'zi qarshi tomonga intiladi
    const back = Math.sign(inp.steer) !== Math.sign(s.si) || Math.abs(inp.steer) < Math.abs(s.si), sr = (back ? 5.2 : 3.1) - Math.min(1.3, speed / 50); s.si += clamp(inp.steer - s.si, -sr * dt, sr * dt);
    const lim = Math.min(.60, Math.atan(L * 14.5 / Math.max(speed * speed, 1)) + .045), beta = speed > 5 ? Math.atan2(s.v, speed) : 0, cs = clamp(-(Math.abs(beta) - .05) * Math.sign(beta) * .75, -.38, .38) * (Math.abs(beta) > .05 ? 1 : 0), want = clamp(s.si * lim + cs + s.dm.pull, -.62, .62); s.st += (want - s.st) * Math.min(1, dt * 22);
    const wr = (s.w[1] + s.w[3]) / 2, gr = s.gear < 0 ? -3.2 : GEARS[s.gear - 1], ratio = gr * FINAL, n = Math.abs(wr * ratio) * 9.549, slipN = IDLE + s.thr * 3400, tn = Math.max(n, n < slipN ? Math.max(IDLE, slipN * (.75 + .25 * n / slipN)) : 0); s.rpm += (Math.min(s.cut > 0 ? tn * .97 : tn, RED + 100) - s.rpm) * Math.min(1, dt * 16);
    if (s.cut > 0) s.cut -= dt; else if (s.gear > 0) { const upn = 5200 + 2950 * Math.max(s.thr, s.brk * .8); if (n > upn && s.gear < 7 && s.slip[1] < 2.2 && s.thr > .02) { s.gear++; s.cut = .1; s.shift = 1; } else if (s.gear > 1) { const nd = n * GEARS[s.gear - 2] / GEARS[s.gear - 1]; if (nd < 2500 + 3900 * s.thr + 1900 * s.brk) { s.gear--; s.cut = .08; s.shift = -1; } } }
    let tq = s.cut > 0 || n > RED ? 0 : s.thr * torque(Math.max(n, s.rpm * .9)) * s.dm.power; if (s.thr < .05 && n > 1300) tq = -40 - n * .010; if (s.gear < 0 && speed > 13) tq = 0;
    if (s.assist && !inp.hand && tq > 0) tq *= clamp(1.6 - (Math.max(s.lx1 || 0, s.lx3 || 0) * Math.sign(gr) - SX * .7) / (SX * .9), .1, 1);
    const lsd = clamp((s.w[1] - s.w[3]) * 170, -1400, 1400), comp0 = s.comp; let grounded = 0; const cN = [0, 0, 0, 0], P = [], Gd = [], N0 = [];
    for (let i = 0; i < 4; i++) { const [px, pz, fr] = W[i], p = s.at(px, -H, pz), g = ground(p[0], p[2], p[1] + .1); const e = .12, hx = ground(p[0] + e, p[2], p[1] + .1).h - ground(p[0] - e, p[2], p[1] + .1).h, hz = ground(p[0], p[2] + e, p[1] + .1).h - ground(p[0], p[2] - e, p[1] + .1).h; let nx = clamp(-hx / (2 * e), -.6, .6), nz = clamp(-hz / (2 * e), -.6, .6), l = Math.hypot(nx, 1, nz); P[i] = p; Gd[i] = g; N0[i] = [nx / l, 1 / l, nz / l]; const un = s.U[0] * N0[i][0] + s.U[1] * N0[i][1] + s.U[2] * N0[i][2]; cN[i] = un > .35 ? clamp((g.h - p[1]) * N0[i][1] / un, -.1, .2) : -.1; }
    for (let i = 0; i < 4; i++) {
      const [px, pz, front] = W[i], p = P[i], nn = N0[i], c = cN[i], fi = front ? 0 : 1, other = cN[i ^ 2]; s.comp[i] = c; const V = s.vel(p), vn = -(V[0] * nn[0] + V[1] * nn[1] + V[2] * nn[2]); let Fz = 0;
      if (c > -.099) { Fz = FS[fi] + KS[fi] * c + (vn > 0 ? CB[fi] : CR[fi]) * clamp(vn, -2.5, 2.5) + ARB[fi] * (c - other); if (c > .065) Fz += (c - .065) * 420000 + Math.max(0, vn) * 9000; Fz = clamp(Fz, 0, 42000); if (Fz > 0) grounded++; }
      s.load[i] = Fz; const g = Gd[i].g; s.surf[i] = g; const d = front ? s.st + (i ? .004 : -.004) : 0, cd = Math.cos(d), sd = Math.sin(d), { F, S } = s; let a = [cd * F[0] - sd * S[0], cd * F[1] - sd * S[1], cd * F[2] - sd * S[2]]; const dn = a[0] * nn[0] + a[1] * nn[1] + a[2] * nn[2]; a = [a[0] - nn[0] * dn, a[1] - nn[1] * dn, a[2] - nn[2] * dn]; const al = Math.hypot(...a) || 1; a = a.map(q => q / al); const b = [a[1] * nn[2] - a[2] * nn[1], a[2] * nn[0] - a[0] * nn[2], a[0] * nn[1] - a[1] * nn[0]];
      const vl = V[0] * a[0] + V[1] * a[1] + V[2] * a[2], vt = V[0] * b[0] + V[1] * b[1] + V[2] * b[2], mu = 1.36 * g * clamp(1 - .045 * (Fz / 3500 - 1), .7, 1.05), den = Math.max(Math.abs(vl), 2.6), den2 = Math.max(Math.abs(s.w[i] * R), den);
      const sx = (s.w[i] * R - vl) / den2; s.sy[i] += (-vt / den - s.sy[i]) * Math.min(1, Math.max(den, 6) * dt / .22); const syv = s.sy[i], k = Math.hypot(sx / SX, syv / SY) + 1e-6, mag = mu * Fz * Math.sin(1.42 * Math.atan(2.02 * k)), fl = mag * sx / SX / k, fr = mag * syv / SY / k;
      if (i === 1) s.lx1 = sx; if (i === 3) s.lx3 = sx; s.slip[i] = Fz > 200 && Math.hypot(vl, vt, s.w[i] * R) > 2.5 ? k : 0;
      let t = -fl * R - s.w[i] * .5 * (g < .8 ? 3 : 1); if (!front) t += tq * ratio * .5 * .92 - (i === 1 ? lsd : -lsd);
      const slope = 2.87 * mu * Fz / SX * R / den2 * (k < 1 ? 1 : .3), I = front ? 1.4 : 2.3, inv = dt / (I + dt * slope * R + (front ? 0 : dt * 170)); let nw = s.w[i] + t * inv, tb = s.brk * (front ? 4100 : 2100); if (s.assist && sx * Math.sign(vl) < -.115 && speed > 2) tb *= .2; if (!front && inp.hand) tb = Math.max(tb, 4800); const db = tb * inv; nw = Math.abs(nw) <= db ? 0 : nw - Math.sign(nw) * db; s.w[i] = nw; s.rot[i] = (s.rot[i] + nw * dt) % (Math.PI * 2);
      const rr = clamp(vl, -1, 1) * Fz * (g < .8 ? .11 : .013), X = fl - rr; s.push(p, nn[0] * Fz + a[0] * X + b[0] * fr, nn[1] * Fz + a[1] * X + b[1] * fr, nn[2] * Fz + a[2] * X + b[2] * fr);
    }
    s.air = grounded ? 0 : s.air + dt; s.down = grounded;
    // Aerodinamika
    const vv = Math.hypot(s.vx, s.vy, s.vz), dr = -.47 * vv; s.fx += dr * s.vx; s.fy += dr * s.vy; s.fz += dr * s.vz; if (up > .7) { const q = s.u * s.u, a = s.at(A, 0, 0), b = s.at(-B, 0, 0), k = s.dm.wing ? .3 : 1; s.push(a, -s.U[0] * .42 * q, -s.U[1] * .42 * q, -s.U[2] * .42 * q); s.push(b, -s.U[0] * .78 * k * q, -s.U[1] * .78 * k * q, -s.U[2] * .78 * k * q); }
    // Barqarorlik yordami (ESP)
    if (s.assist && !inp.hand && speed > 8 && grounded > 2) { const rw = s.u * (s.st - cs) / (L * (1 + speed * speed / 4200)), m = clamp(rw - s.r, -.45, .45) * 4200; s.tx += s.U[0] * m; s.ty += s.U[1] * m; s.tz += s.U[2] * m; }
    // Kuzovning yerga tegishi (ag'darilganda)
    s.scrape *= .98; for (const h of HULL) { const p = s.at(...h), g = ground(p[0], p[2], p[1] + .4), dep = g.h - p[1]; if (dep <= 0) continue; const V = s.vel(p), fn = clamp(dep * 380000 - V[1] * 9000, 0, 90000), vh = Math.hypot(V[0], V[2]), f = fn * .42 * Math.min(1, vh / .6) / (vh || 1); s.push(p, -V[0] * f, fn, -V[2] * f); if (vh > 2 && g.g > .8) s.scrape = Math.max(s.scrape, fn / 20000); if (V[1] < -3.2 && h[1] > 0) s.hits.push({ l: h, n: [-s.U[0], 0, 0], dv: -V[1], roof: 1, dep: Math.min(.05, -V[1] * .008) }); }
    // To'siqlar: metall ezilib energiyani yutadi
    if (solids) solids(s, dt);
    const ix = s.fx / M, iy = s.fy / M, iz = s.fz / M; s.vx += ix * dt; s.vy += iy * dt; s.vz += iz * dt; const { F, U, S } = s, k0 = Math.min(1, dt * 12); s.ax += (ix * F[0] + (iy + 0) * F[1] + iz * F[2] - s.ax) * k0; s.ay += (ix * S[0] + iy * S[1] + iz * S[2] - s.ay) * k0;
    const a = s.wx * F[0] + s.wy * F[1] + s.wz * F[2], b = s.wx * U[0] + s.wy * U[1] + s.wz * U[2], c = s.wx * S[0] + s.wy * S[1] + s.wz * S[2], dot = v => s.tx * v[0] + s.ty * v[1] + s.tz * v[2];
    const lm = 9, na = clamp(a + (dot(F) - (IZ - IY) * b * c) / IX * dt, -lm, lm), nb = clamp(b + (dot(U) - (IX - IZ) * a * c) / IY * dt, -lm, lm), nc = clamp(c + (dot(S) - (IY - IX) * a * b) / IZ * dt, -lm, lm); s.wx = F[0] * na + U[0] * nb + S[0] * nc; s.wy = F[1] * na + U[1] * nb + S[1] * nc; s.wz = F[2] * na + U[2] * nb + S[2] * nc;
    if (speed < .35 && !gas && Math.abs(s.v) < .4 && grounded > 2 && up > .95) { const f = 1 - Math.min(1, dt * 6); s.vx *= f; s.vz *= f; s.wy *= f; }
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const [q0, q1, q2, q3] = s.q, h = dt / 2, { wx, wy, wz } = s, q = [q0 + h * (wx * q3 + wy * q2 - wz * q1), q1 + h * (wy * q3 + wz * q0 - wx * q2), q2 + h * (wz * q3 + wx * q1 - wy * q0), q3 + h * (-wx * q0 - wy * q1 - wz * q2)], l = Math.hypot(...q); s.q = q.map(e => e / l); s.axes();
  }
  // Qattiq to'siq bilan tegish. i - halqa nuqtasi, p - dunyo nuqtasi, (nx,nz) - to'siq normali, dep - chuqurlik
  crash(i, p, nx, nz, dep, soft = 1) {
    const s = this, KE = 2.6e6, fy = (95000 + 520000 * s.crush[i]) * soft, V = s.vel(p), vn = V[0] * nx + V[2] * nz; let f = KE * dep;
    if (f > fy && s.crush[i] < CMAX[i]) { const c = Math.min(dep - fy / KE, CMAX[i] - s.crush[i]); s.crush[i] += c; f = fy; s.hits.push({ i, p, n: [nx, 0, nz], dep: c, dv: -vn }); } else if (vn < -1) s.hits.push({ i, p, n: [nx, 0, nz], dep: 0, dv: -vn });
    f = Math.min(f, 420000); if (vn > 0) f *= .12; else f -= vn * 9000; const tx = -nz, tz = nx, vt = V[0] * tx + V[2] * tz, ft = -clamp(vt * 6000, -f * .32, f * .32); s.push(p, nx * f + tx * ft, 0, nz * f + tz * ft); s.scrape = Math.max(s.scrape, Math.min(1, Math.abs(vt) * f / 6e5));
  }
}
// Trassa: yopiq chiziq (metrda)
const P = [[-220, 0], [-60, 0], [100, 0], [250, 0], [345, 28], [385, 108], [345, 188], [255, 205], [165, 205], [118, 255], [112, 330], [45, 385], [-60, 372], [-112, 295], [-180, 238], [-285, 245], [-370, 195], [-385, 95], [-325, 18]];
export const HALF = 6.5, WALL = 15.5, PAD = [-115, 55, 3, 112], N = 900;
const cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export const line = (() => { // teng oraliqli nuqtalar
  const f = []; for (let i = 0; i < P.length; i++) for (let k = 0; k < 200; k++) { const q = j => P[(i + j + P.length) % P.length]; f.push([0, 1].map(m => cat(q(-1)[m], q(0)[m], q(1)[m], q(2)[m], k / 200))); }
  const s = [0]; for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; s.push(s[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const T = s[f.length], o = []; let j = 0; for (let i = 0; i < N; i++) { const d = T * i / N; while (s[j + 1] < d) j++; const t = (d - s[j]) / (s[j + 1] - s[j]), a = f[j], b = f[(j + 1) % f.length]; o.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t }); }
  o.forEach((p, i) => { const a = o[(i + N - 1) % N], b = o[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
  o.forEach((p, i) => { const a = o[(i + N - 3) % N], b = o[(i + 3) % N]; p.k = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / (6 * T / N); }); o.length_m = T; return o;
})();
// Eng yaqin nuqta: i, d (o'ngga +). Trassa o'ngga aylanadi, ya'ni tashqi tomon - chap (d < 0). Tezlik uchun katakli jadval.
const GX = -520, GZ = -160, GC = 8, GW = 130, GH = 88, cell = (() => { const o = new Int16Array(GW * GH); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = GX + (i + .5) * GC, z = GZ + (j + .5) * GC; let m = 1e9; for (let k = 0; k < N; k++) { const q = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (q < m) { m = q; o[j * GW + i] = k; } } } return o; })();
export function near(x, z) { const i = Math.floor((x - GX) / GC), j = Math.floor((z - GZ) / GC), inn = i >= 0 && j >= 0 && i < GW && j < GH, c = inn ? cell[j * GW + i] : 0, w = inn ? 5 : N / 2; let m = 1e9, k = 0; for (let a = -w; a <= w; a++) { const b = (c + a + N) % N, p = line[b], q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < m) { m = q; k = b; } } const p = line[k]; return { i: k, d: (x - p.x) * -p.tz + (z - p.z) * p.tx }; }
export const inPad = (x, z) => x > PAD[0] && x < PAD[1] && z > PAD[2] && z < PAD[3];
export const RAMP = [-84, -72, 94, 100, 1.05]; // tramplin: x0, x1, z0, z1, balandlik
const kerb = Array.from({ length: N }, (_, i) => { for (let j = -5; j <= 5; j++) if (Math.abs(line[(i + j + N) % N].k) > 1 / 130) return true; return false; });
// Yer: h - balandlik, g - ishqalanish
export function ground(x, z, y = 9) {
  if (x > RAMP[0] && x < RAMP[1] && z > RAMP[2] && z < RAMP[3]) { const t = (x - RAMP[0]) / (RAMP[1] - RAMP[0]), h = RAMP[4] * t * t * (1.6 - .6 * t); if (y > h - .3) return { h, g: 1 }; }
  if (inPad(x, z)) return { h: 0, g: 1 }; const q = near(x, z), d = Math.abs(q.d); if (d < HALF) return { h: Math.sin(x * 2.1 + z) * Math.sin(z * 1.7) * .0012, g: 1 };
  const e = d - HALF; if (kerb[q.i] && e < 1.05) return { h: .048 * Math.sin(Math.min(1, e / .8) * Math.PI * .5) * (e > .8 ? (1.05 - e) / .25 : 1) + .006 * Math.sin(q.i * 9 + x * 5 + z * 5), g: .95 };
  return { h: -.045 * Math.min(1, e / .4) + .016 * Math.sin(x * 1.3 + z * .7) * Math.sin(z * 1.1 - x * .4) + .007 * Math.sin(x * 4.1) * Math.sin(z * 3.7), g: .46 };
}
