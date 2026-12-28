// Avtomobil fizikasi: 4 ta shina, yuk ko'chishi, dvigatel, uzatmalar qutisi. SI birliklarda.
// Yo'nalish: th - three.js rotation.y; oldinga (cos th, -sin th), o'ngga (sin th, cos th).
const G = 9.81, R = .355, L = 2.856, M = 1420, A = 1.63, B = L - A, H = .43, T = .82, IZ = 2100;
const GEARS = [3.4, 2.25, 1.65, 1.28, 1.04, .88, .76], FINAL = 4.0, RED = 8500, IDLE = 950, SX = .11, SY = .135;
export const SPEC = { RED, IDLE, R };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), torque = n => { const x = n / 1000; return x < 2.5 ? 420 + x * 130 : x < 6.8 ? 745 + 45 * Math.sin((x - 2.5) / 4.3 * Math.PI) : Math.max(0, 745 - (x - 6.8) * 95); };
const W = [[A, T, 1], [-B, T, 0], [A, -T, 1], [-B, -T, 0]]; // old-o'ng, orqa-o'ng, old-chap, orqa-chap
export class Car {
  constructor() { this.reset(0, 0, 0); }
  reset(x, z, th) { Object.assign(this, { x, z, th, u: 0, v: 0, r: 0, st: 0, thr: 0, brk: 0, gear: 1, rpm: IDLE, cut: 0, hold: 0, ax: 0, ay: 0, pitch: 0, roll: 0, vp: 0, vr: 0, heave: 0, vh: 0, slip: [0, 0, 0, 0], w: [0, 0, 0, 0], rot: [0, 0, 0, 0], load: [0, 0, 0, 0], surf: [1, 1, 1, 1], hb: 0 }); }
  get kmh() { return Math.hypot(this.u, this.v) * 3.6; }
  // in: steer -1..1 (chap +), gas 0..1, brake 0..1, hand 0/1; grip(x,z) -> 1 asfalt, <1 o't
  step(dt, inp, grip) {
    const s = this, speed = Math.abs(s.u); let gas = inp.gas, brake = inp.brake;
    // Avtomat: to'xtab turib tormoz bosilsa, orqaga yuradi
    if (s.gear > 0 && s.u < .6 && brake > .2 && gas < .1) { s.hold += dt; if (s.hold > .25) { s.gear = -1; s.hold = 0; } } else if (s.gear < 0 && s.u > -.6 && gas > .2) { s.gear = 1; s.hold = 0; } else s.hold = 0;
    if (s.gear < 0) [gas, brake] = [brake * .55, gas];
    s.thr += clamp(gas - s.thr, -dt * 9, dt * 5); s.brk += clamp(brake - s.brk, -dt * 12, dt * 8); s.hb = inp.hand;
    // Rul: tezlik oshgani sari burchak kamayadi; sirpanishda g'ildirak o'zi qarshi tomonga buriladi
    const lim = Math.min(.58, Math.atan(L * 15 / Math.max(speed * speed, 1)) + .05), beta = speed > 6 ? Math.atan2(s.v, speed) : 0;
    const want = clamp(inp.steer * lim + clamp(-beta * .55, -.3, .3) * (Math.abs(beta) > .06 ? 1 : 0), -.6, .6), rate = 2.6 - Math.min(1.5, speed / 45); s.st += clamp(want - s.st, -rate * dt, rate * dt);
    // G'ildiraklardagi yuk
    const q = s.u * s.u, lf = (M * G * B / L - M * s.ax * H / L + .42 * q) / 2, lr = (M * G * A / L + M * s.ax * H / L + .72 * q) / 2, df = M * s.ay * H / (2 * T) * .54, dr = M * s.ay * H / (2 * T) * .46;
    // ay > 0: o'ngga tezlanish => chap g'ildiraklar yuklanadi
    const Fz = [lf - df, lr - dr, lf + df, lr + dr].map(f => Math.max(60, f)); s.load = Fz;
    // Dvigatel va uzatma
    const wr = (s.w[1] + s.w[3]) / 2, gr = s.gear < 0 ? -3.2 : GEARS[s.gear - 1], ratio = gr * FINAL, n = Math.abs(wr * ratio) * 9.549;
    const slipN = IDLE + s.thr * 3600, target = Math.max(n, n < slipN ? Math.max(IDLE, slipN * (1 - Math.min(1, n / slipN) * .25)) : 0); s.rpm += (Math.min(target, RED + 100) - s.rpm) * Math.min(1, dt * 18);
    if (s.cut > 0) s.cut -= dt; else if (s.gear > 0) {
      if (n > 8150 && s.gear < 7 && s.slip[1] < 2.5) { s.gear++; s.cut = .09; s.shift = 1; } else if (s.gear > 1) { const nd = n * GEARS[s.gear - 2] / GEARS[s.gear - 1]; if (nd < 3300 + 3600 * s.thr + 900 * s.brk) { s.gear--; s.cut = .07; s.shift = -1; } }
    }
    let tq = s.cut > 0 || n > RED ? 0 : s.thr * torque(Math.max(n, s.rpm * .9)); if (s.thr < .05 && n > 1300) tq = -45 - n * .009; if (s.gear < 0 && speed > 14) tq = 0;
    // Tortish nazorati
    const over = Math.max(s.lsx1 || 0, s.lsx3 || 0) * Math.sign(gr), tc = inp.hand ? 1 : clamp(1.5 - (over - SX * .75) / (SX * .9), .12, 1); if (tq > 0) tq *= tc;
    let Fx = 0, Fr = 0, Mz = 0; const c = Math.cos(s.th), sn = Math.sin(s.th), lsd = (s.w[1] - s.w[3]) * 160;
    for (let i = 0; i < 4; i++) {
      const [px, pz, front] = W[i], d = front ? s.st : 0, cd = Math.cos(d), sd = Math.sin(d), vl = s.u + s.r * pz, vr = s.v - s.r * px, a = vl * cd - vr * sd, b = vl * sd + vr * cd;
      const g = s.surf[i] = grip(s.x + c * px + sn * pz, s.z - sn * px + c * pz), mu = 1.42 * g * (1 - .000008 * (Fz[i] - 3500)), den = Math.max(Math.abs(a), 3.2), den2 = Math.max(Math.abs(s.w[i] * R), den);
      const sx = (s.w[i] * R - a) / den2, sy = -b / den, k = Math.hypot(sx / SX, sy / SY) + 1e-6, mag = mu * Fz[i] * Math.sin(1.4 * Math.atan(2.08 * k)), fl = mag * sx / SX / k, fr = mag * sy / SY / k;
      if (i === 1) s.lsx1 = sx; if (i === 3) s.lsx3 = sx; s.slip[i] = Math.hypot(a, b, s.w[i] * R) > 2.5 ? k : 0;
      let t = -fl * R - s.w[i] * .6 * (g < .8 ? 3 : 1); if (!front) t += tq * ratio * .5 * .92 - (i === 1 ? lsd : -lsd);
      const slope = 2.9 * mu * Fz[i] / SX * R / den2 * (k < 1 ? 1 : .25), I = front ? 1.5 : 2.4, inv = dt / (I + dt * slope * R + (front ? 0 : dt * 160));
      let nw = s.w[i] + t * inv; let tb = s.brk * (front ? 4300 : 2300); if (sx * Math.sign(a) < -.12) tb *= .25; if (!front && inp.hand) tb = Math.max(tb, 5200);
      const db = tb * inv; nw = Math.abs(nw) <= db ? 0 : nw - Math.sign(nw) * db; s.w[i] = nw; s.rot[i] = (s.rot[i] + nw * dt) % (Math.PI * 2);
      const X = fl * cd + fr * sd, Z = -fl * sd + fr * cd, rr = g < .8 ? Math.min(1, Math.abs(a)) * Math.sign(a) * Fz[i] * .13 : a * 3; Fx += X - rr; Fr += Z; Mz += pz * (X - rr) - px * Z;
    }
    Fx -= .46 * s.u * Math.abs(s.u); Fr -= .9 * s.v * Math.abs(s.v);
    // Barqarorlik yordami
    if (!inp.hand && speed > 8) { const rw = s.u * s.st / (L * (1 + speed * speed / 5200)); Mz += clamp(rw - s.r, -.5, .5) * 5200; }
    const ax = Fx / M, ay = Fr / M; s.u += (ax - s.r * s.v) * dt; s.v += (ay + s.r * s.u) * dt; s.r += Mz / IZ * dt;
    if (speed < .5 && !gas && Math.abs(s.v) < .5) { s.u *= 1 - dt * 4; s.v *= 1 - dt * 6; s.r *= 1 - dt * 6; }
    s.ax += (ax - s.ax) * Math.min(1, dt * 14); s.ay += (ay - s.ay) * Math.min(1, dt * 14);
    s.th += s.r * dt; s.x += (Math.cos(s.th) * s.u + Math.sin(s.th) * s.v) * dt; s.z += (-Math.sin(s.th) * s.u + Math.cos(s.th) * s.v) * dt;
    // Kuzov: prujina va amortizator
    s.vp += ((s.ax * .0021 - s.pitch) * 170 - s.vp * 15) * dt; s.pitch += s.vp * dt; s.vr += ((-s.ay * .0027 - s.roll) * 170 - s.vr * 15) * dt; s.roll += s.vr * dt; s.vh += ((-q * .0000028 - s.heave) * 300 - s.vh * 19) * dt; s.heave += s.vh * dt;
  }
  // To'siqqa urilish: (nx,nz) - to'siqdan tashqariga normal, dep - kirish chuqurligi, (px,pz) - tegish nuqtasi
  hit(nx, nz, dep, px, pz) {
    const s = this, c = Math.cos(s.th), sn = Math.sin(s.th); s.x += nx * dep; s.z += nz * dep; let vx = c * s.u + sn * s.v, vz = -sn * s.u + c * s.v; const rx = px - s.x, rz = pz - s.z, wx = vx + s.r * rz, wz = vz - s.r * rx, vn = wx * nx + wz * nz; if (vn >= 0) return 0;
    const tx = -nz, tz = nx, vt = wx * tx + wz * tz, arm = (x, z) => rz * x - rx * z, an = arm(nx, nz), at = arm(tx, tz), jn = -1.22 * vn / (1 / M + an * an / IZ), jt = clamp(-vt / (1 / M + at * at / IZ), -.22 * jn, .22 * jn);
    vx += (nx * jn + tx * jt) / M; vz += (nz * jn + tz * jt) / M; s.r = clamp(s.r + (an * jn + at * jt) / IZ, -4, 4); s.u = c * vx - sn * vz; s.v = sn * vx + c * vz; return -vn;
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
// Eng yaqin nuqta: i, d (o'ngga +). Trassa o'ngga aylanadi, ya'ni tashqi tomon - chap (d < 0)
export function near(x, z) { let m = 1e9, k = 0; for (let i = 0; i < N; i++) { const p = line[i], q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < m) { m = q; k = i; } } const p = line[k]; return { i: k, d: (x - p.x) * -p.tz + (z - p.z) * p.tx }; }
export const inPad = (x, z) => x > PAD[0] && x < PAD[1] && z > PAD[2] && z < PAD[3];
export function grip(x, z) { if (inPad(x, z)) return 1; const d = Math.abs(near(x, z).d); return d < HALF ? 1 : d < HALF + 1.1 ? .93 : .5; }
