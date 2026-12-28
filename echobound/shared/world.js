// OUTPOST 09 xaritasi: mijoz va server bir xil ma'lumotdan foydalanadi.
// Koordinatalar metrda, shimol = -z, o'yinchi yaw=0 da shimolga qaraydi.

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const WORLD_R = 68;
export const SPAWN = { x: 0, z: 47 };
export const CREVASSE = { x: 47, z: -2, hw: 12, hd: 7 };
export const FALL_Y = -3.5;

// Notalar: rang + shakl + ovoz (rang ajratolmaydiganlar uchun ham tushunarli)
export const PYLONS = [
  { x: -9.5, z: -16.5, shape: 'triangle', color: '#ff7a45', hz: 261.63 },
  { x: -3.4, z: -13.5, shape: 'circle', color: '#ffd166', hz: 329.63 },
  { x: 3.4, z: -13.5, shape: 'square', color: '#7fd8ff', hz: 392.0 },
  { x: 9.5, z: -16.5, shape: 'diamond', color: '#d5a6ff', hz: 523.25 },
];

// note: true — eshik ketma-ketligining bir notasini beradi
export const TRACES = [
  { x: -5, z: 38, note: false },
  { x: -37, z: -17, note: true },
  { x: -43, z: 17, note: true },
  { x: 30.5, z: 7.5, note: true },
  { x: 25, z: -42, note: true },
  { x: -24, z: 10, y: 3.7, note: false },
  { x: 5.5, z: -39, note: false },
];
export const NOTE_TRACES = TRACES.map((t, i) => (t.note ? i : -1)).filter(i => i >= 0);

export const RELAY = { x: 21, z: 33 };
export const GATES = [
  { x: 31, z: 28 }, { x: 41, z: 21 }, { x: 47, z: 9 }, { x: 47, z: -13 },
  { x: 38, z: -25 }, { x: 25, z: -19 }, { x: 14, z: -24 }, { x: 0, z: -20 },
];
export const GATE_R = 3;
export const RACE_LIMIT = 60;
export const MEDALS = [['gold', 20], ['silver', 26], ['bronze', 60]];
export const medal = t => (MEDALS.find(m => t <= m[1]) || [null])[0];

export const LAB = { x0: -8, x1: 8, z0: -42, z1: -28, h: 4.6, door: 1.7 };
export const CORE = { x: 0, z: -37 };

// Binolar ostidagi va poyga yo'lidagi tekis joylar
const PADS = [
  [0, 47, 9], [0, -35, 14], [-25, 2, 9], [-25, 17, 9], [25, 5, 9], [27, -38, 7], [-36, -21, 7],
  [47, -2, 19], [36, 26, 8], [38, -25, 7], [21, 33, 6],
];

export function height(x, z) {
  const r = Math.hypot(x, z);
  let k = smooth(16, 34, r);
  for (const [px, pz, pr] of PADS) k *= smooth(pr, pr + 9, Math.hypot(x - px, z - pz));
  let h = (Math.sin(x * 0.13 + 1.3) * Math.cos(z * 0.11 - 0.4) + 0.5 * Math.sin(x * 0.27 - z * 0.21)) * 1.1 * k;
  const m = smooth(64, 125, r);
  if (m > 0) {
    // Qirrali tog' tizmasi (ridged noise)
    let ridge = 0, amp = 1, f = 0.021;
    for (let o = 0; o < 4; o++) { const n = Math.sin(x * f + o * 2.1 + 1.7 * Math.sin(z * f * 0.8 + o)) * Math.cos(z * f * 1.1 - o * 1.3 + 1.3 * Math.sin(x * f * 0.7)); ridge += amp * (1 - Math.abs(n)) ** 2; amp *= 0.45; f *= 2.3; }
    h += m * (4 + 36 * ridge * (0.75 + 0.3 * Math.sin(Math.atan2(z, x) * 3 + 1)));
  }
  const c = CREVASSE;
  const cut = (1 - smooth(c.hw, c.hw + 1.5, Math.abs(x - c.x))) * (1 - smooth(c.hd - 0.6, c.hd + 0.6, Math.abs(z - c.z)));
  return h + (-16 - h) * cut;
}

// To'qnashuv qutilari: {x,z,w,d,y0,y1,kind}
const box = (kind, x, z, w, d, y0, y1, extra) => ({ kind, x, z, w, d, y0, y1, ...extra });
const L = LAB, lz = (L.z0 + L.z1) / 2, ld = L.z1 - L.z0, side = (L.x1 - L.x0) / 2 - L.door;
export const SOLIDS = [
  // Laboratoriya
  box('labwall', L.x0, lz, 0.5, ld, -1, L.h), box('labwall', L.x1, lz, 0.5, ld, -1, L.h),
  box('labwall', 0, L.z0, 16.5, 0.5, -1, L.h),
  box('labwall', L.x0 + side / 2, L.z1, side, 0.5, -1, L.h), box('labwall', L.x1 - side / 2, L.z1, side, 0.5, -1, L.h),
  box('labwall', 0, L.z1, L.door * 2, 0.5, 3.3, L.h),
  box('labroof', 0, lz, 17.4, ld + 1.4, L.h, L.h + 0.6),
  box('door', 0, L.z1, L.door * 2, 0.3, 0, 3.3),
  box('desk', -5.8, -37, 1.4, 6, 0, 1), box('desk', 6.6, -33, 1.2, 4, 0, 1),
  box('coreBase', CORE.x, CORE.z, 2.2, 2.2, 0, 0.5),
  // Turar joy modullari
  box('hab', -25, 1, 11, 5.4, 0, 3.7, { color: 0xb8432a }), box('hab', -25, 17, 11, 5.4, 0, 3.7, { color: 0xc98a2b }),
  box('crate', -24, 10, 2.2, 2.2, 0, 3.6), box('crate', -21.6, 10, 2, 2, 0, 2.5), box('crate', -19.4, 10, 1.8, 1.8, 0, 1.25),
  box('crate', -17.2, 13.4, 1.3, 1.3, 0, 1.1),
  // Generator va yoqilg'i baklari
  box('hut', 25, 3.5, 6, 5, 0, 3.4, { color: 0x3d6670 }), box('tank', 25, 10, 5, 2.2, 0, 2.3),
  box('crate', 20, 7.5, 1.4, 1.4, 0, 1.2),
  // Radar, qor mashinasi
  box('radar', 28, -37, 3.4, 3.4, 0, 6), box('snowcat', -36, -22, 3, 6, 0, 2.6),
  // Boshlanish maydoni
  box('crate', 6.5, 43, 1.5, 1.5, 0, 1.2), box('crate', 6.7, 44.9, 1.2, 1.2, 0, 1), box('crate', -7.5, 50, 1.6, 1.6, 0, 1.3),
  // Poyga to'siqlari
  box('hurdle', 36, 24.5, 1, 6, -0.5, 0.85), box('hurdle', 44, 15, 7, 1, -0.5, 0.85),
  box('hurdle', 42.4, -19, 6, 1, -0.5, 0.85), box('hurdle', 31.5, -22, 1, 6, -0.5, 0.85), box('hurdle', 19.5, -21.5, 1, 6, -0.5, 0.85),
  // Yoriq ustidagi muz ustuni: ikki yugurib sakrash
  box('pillar', 47, -2, 5, 6, -16, 0.2),
  // Rezonatorlar
  ...PYLONS.map(p => box('pylon', p.x, p.z, 0.9, 0.9, -0.5, 2.2)),
  box('relay', RELAY.x, RELAY.z, 0.9, 0.9, -0.5, 1.5),
];

// Archalar va qoyalar: yo'l va poyga chizig'idan tashqarida
export const TREES = [], ROCKS = [];
{
  const rand = rng(909);
  const segs = [];
  const route = [RELAY, ...GATES];
  for (let i = 1; i < route.length; i++) segs.push([route[i - 1], route[i]]);
  const near = (x, z) => segs.some(([a, b]) => {
    const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < 5.5;
  });
  const free = (x, z, m) => !near(x, z)
    && !SOLIDS.some(s => Math.abs(x - s.x) < s.w / 2 + m && Math.abs(z - s.z) < s.d / 2 + m)
    && !TRACES.some(t => Math.hypot(x - t.x, z - t.z) < 3.5)
    && Math.hypot(x - SPAWN.x, z - SPAWN.z) > 11
    && !(Math.abs(x - CREVASSE.x) < CREVASSE.hw + 3 && Math.abs(z - CREVASSE.z) < CREVASSE.hd + 3);
  for (let i = 0; i < 700 && TREES.length < 150; i++) {
    const a = rand() * 6.283, r = 27 + Math.sqrt(rand()) * 63, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.8 + rand() * 0.9;
    if (free(x, z, 3) && !TREES.some(t => Math.hypot(t.x - x, t.z - z) < 3)) TREES.push({ x, z, s, a: rand() * 6.283 });
  }
  for (let i = 0; i < 300 && ROCKS.length < 46; i++) {
    const a = rand() * 6.283, r = 20 + rand() * 48, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.6 + rand() * 1.3;
    if (Math.abs(x) > 5 && free(x, z, 3) && !TREES.some(t => Math.hypot(t.x - x, t.z - z) < 2.5)) ROCKS.push({ x, z, s, a: rand() * 6.283 });
  }
  for (const t of TREES) if (Math.hypot(t.x, t.z) < WORLD_R + 2) SOLIDS.push(box('tree', t.x, t.z, 0.7, 0.7, height(t.x, t.z) - 1, height(t.x, t.z) + 6));
  for (const t of ROCKS) SOLIDS.push(box('rock', t.x, t.z, t.s * 1.5, t.s * 1.5, height(t.x, t.z) - 1, height(t.x, t.z) + t.s * 0.75));
}

export const insideLab = (x, z) => x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1 - 0.3;
