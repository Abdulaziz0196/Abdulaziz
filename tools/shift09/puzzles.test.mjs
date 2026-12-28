// node tools/shift09/puzzles.test.mjs
import assert from 'node:assert'; import * as P from '../../docs/shift09/puzzles.js';
for (let i = 0; i < 400; i++) { const s = P.makeSafe(), n = P.solveSafe(s.clues); assert(n.length > 1 && n.length < 4 && n.includes(s.code)); assert.deepEqual(P.solveSafe([...s.clues, s.extra]), [s.code]); assert.equal(P.solveSafe([...s.clues, s.lie]).length, 0);
  const w = P.makeWit(), q = P.solveWit(w.st, w.m); assert(q.length === 1 && q[0].w === w.w);
  const e = P.makePower(); assert.equal([...Array(256).keys()].filter(k => P.powSum(e.v, k) === e.t).length, 1);
  const p = P.makePath(); assert.equal(new Set(p).size, p.length); p.slice(1).forEach((c, k) => { const a = p[k], d = Math.abs((c >> 2) - (a >> 2)) + Math.abs(c % 4 - a % 4); assert.equal(d, 1); }); assert(p[0] < 4 && p.at(-1) >= 36); }
console.log('400 ta tasodifiy jumboq: hammasining yechimi bor va yagona');
