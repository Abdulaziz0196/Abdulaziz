// node tools/shift09/puzzles.test.mjs
import assert from 'node:assert'; import * as P from '../../docs/shift09/puzzles.js'; import * as D from '../../docs/shift09/duel.js';
for (let i = 0; i < 400; i++) { const w = P.makeWit(), q = P.solveWit(w.st, w.m); assert(q.length === 1 && q[0].w === w.w);
  const p = P.makePath(); assert.equal(new Set(p).size, p.length); p.slice(1).forEach((c, k) => { const a = p[k], d = Math.abs((c >> 2) - (a >> 2)) + Math.abs(c % 4 - a % 4); assert.equal(d, 1); }); assert(p[0] < 4 && p.at(-1) >= 36); }
// Qo'l kurashi: sekin bosadigan va ba'zan ushlashni unutadigan odam ham albatta yutadi, hech bosmagan odam yutmaydi
function arm(d, rate, miss) { const a = D.newArm(); a.s = 'ready'; a.t = 2; let t = 0, acc = 0, hold = 1; for (; t < 900 && a.s !== 'clear'; t += .05) { acc += rate * .05; const press = a.s !== 'hit' && acc >= 1 ? Math.floor(acc) : 0; acc -= Math.floor(acc); if (D.armStep(a, .05, press, hold, d) === 'hit') hold = Math.random() < miss ? 0 : 1; } return a.s === 'clear' ? t : Infinity; }
for (let d = 0; d < 4; d++) { for (let i = 0; i < 40; i++) assert(arm(d, 4, .3) < 400, `daraja ${d}: juda uzoq`); assert.equal(arm(d, 0, 0), Infinity); }
// Penalti: yelka chirog'iga qarab tepgan odam tasodifiy tepgandan ancha yaxshi natija oladi
const rate = (d, f) => { let g = 0; for (let i = 0; i < 3000; i++) { const q = D.newGoal(d); g += D.judge([f(q) * 1.9, .4 + Math.random() * 1.4, .6, 0], q, Math.random() * 60, d).res === 'goal'; } return g / 3000; };
for (let d = 0; d < 4; d++) { const smart = rate(d, q => -q.side), blind = rate(d, () => Math.random() < .5 ? -1 : 1); assert(smart > .55 && smart > blind + .1, `daraja ${d}: ${smart} / ${blind}`); }
console.log('Jumboqlar yechiladi, robotlarni yengish mumkin');
