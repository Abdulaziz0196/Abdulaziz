// Qo'l kurashi va penalti qoidalari. Sof funksiyalar: tools/shift09/puzzles.test.mjs ularni minglab o'yinda sinaydi.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// --- Qo'l kurashi. x: -1 robot yutdi, +1 siz yutdingiz. Tez bosish itaradi, robot zarba berganda bosib ushlab turish kerak.
export const BOTS = [{ n: 'Zang', f: .07, hit: .55, c: 0xa8683f }, { n: 'Temir', f: .1, hit: .65, c: 0x7d929b }, { n: "Po'lat", f: .13, hit: .75, c: 0x4a5560 }];
export const armNeed = d => d === 2 ? 3 : 2, newArm = () => ({ r: 0, x: 0, s: 'idle', t: 0, j: [], weak: 0 });
const TAP = .037, HARD = [.7, 1, 1.25, 1];
// a holatini dt ga suradi. taps: shu paytdagi bosishlar, hold: 0..1 ushlab turganlar ulushi. Holat o'zgarsa nomini qaytaradi.
export function armStep(a, dt, taps, hold, d, rnd = Math.random) { const q = BOTS[a.r], k = HARD[d] * Math.max(.4, 1 - a.weak * .15), go = (s, t) => { a.s = s; a.t = t; return s; }; a.t -= dt;
  if (a.s === 'ready') return a.t <= 0 ? go('norm', 2.2) : '';
  if (a.s === 'won') { if (a.t > 0) return ''; if (a.r + 1 >= armNeed(d)) return go('clear', 0); a.r++; a.x = 0; return go('ready', 2.4); }
  if (a.s === 'lost') { if (a.t > 0) return ''; a.x = 0; return go('ready', 2.4); }
  if (a.s === 'norm') a.x += taps * TAP - q.f * k * dt; else if (a.s === 'warn') a.x += taps * TAP * .5 - q.f * k * dt * .5; else if (a.s === 'hit') a.x -= (.05 * hold + q.hit * k * (1 - hold)) * dt; else if (a.s === 'tired') a.x += taps * TAP * 2.1 - .02 * dt;
  a.x = clamp(a.x, -1, 1); if (a.x >= 1) return go('won', 1.9); if (a.x <= -1) { a.weak++; return go('lost', 1.9); } // har yutqazishdan keyin robot biroz charchaydi: hech kim qotib qolmasin
  if (a.t > 0) return ''; return a.s === 'norm' ? go('warn', .8) : a.s === 'warn' ? go('hit', 1.4) : a.s === 'hit' ? go('tired', 1.8) : go('norm', 1.6 + rnd() * 1.6); }

// --- Penalti. Darvoza z = GZ da, eni 2·GW, bo'yi GH.
export const GW = 2.4, GH = 2.3, GZ = -4.9, BZ = 1, REACT = .12, WIND = .2; // WIND: oyoq to'pga yetguncha
const side = rnd => rnd() < .5 ? -1 : 1;
// side: robot shu tomonga sakramoqchi (-1 chap, 1 o'ng, tepuvchiga nisbatan). Buni sherik ko'radi, robotning yelka chirog'i ham bildirib qo'yadi.
export const newGoal = (d, rnd = Math.random) => ({ g: 0, s: 0, n: 0, need: 3, max: [0, 6, 5, 5][d], side: side(rnd), who: null, fly: null, easy: 0 }); // max 0: xato soni cheklanmagan
// Robot max ta to'pni qaytarsa, bitta golni «yeydi» va hisob yangidan boshlanadi
export const goalLost = q => { q.s = 0; q.g = Math.max(0, q.g - 1); };
export const replan = (q, rnd = Math.random) => { q.n++; q.side = side(rnd); };
export const keeperX = (t, g) => Math.sin(t * (1.1 + g * .3)) * 1.1;
// a = [x, y, uchish vaqti, burilish]. Robot rejasidagi tomonga sakraydi, ba'zan to'pni o'qib oladi; burama to'p o'qishni aldaydi.
export function judge(a, q, t, d, rnd = Math.random) { const x = clamp(a[0], -4, 4), y = clamp(a[1], .16, 3.4), T = clamp(a[2], .45, 1.05), c = clamp(a[3], -1.4, 1.4), k0 = keeperX(t, q.g);
  const read = rnd() < ([.12, .22, .32, .24][d] + q.g * .05) * (q.easy ? .4 : 1), to = read ? x + c * .7 + (rnd() - .5) * .6 : q.side * (.9 + rnd() * 1.1), v = ([2.7, 3.3, 3.8, 3.4][d] + q.g * .2) * (q.easy ? .8 : 1) * (T - REACT), k1 = clamp(k0 + clamp(to - k0, -v, v), -1.9, 1.9), dx = Math.abs(x - k1), ax = Math.abs(x);
  const res = (Math.abs(ax - GW) < .1 && y < GH + .05) || (Math.abs(y - GH) < .1 && ax < GW) ? 'post' : ax > GW || y > GH ? 'miss' : dx < (y < 1.25 ? .95 : y < 1.75 ? .7 : .38) ? 'save' : 'goal';
  return { x, y, t: T, c, k0, k1, read, res }; }
