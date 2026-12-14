// node narda/tests/engine.test.js
const N = require('../js/engine.js');
const AI = require('../js/ai.js');
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } }

function total(s, pl) { return s.pos[pl].reduce((a, b) => a + b, 0); }

// 1) boshlang'ich holat
for (const v of ['short', 'long']) {
  const s = N.newGame(v);
  ok(total(s, 0) === 15 && total(s, 1) === 15, v + ' 15 tosh');
  for (let a = 1; a <= 24; a++) {
    const w = s.pos[0][N.absToRel(v, 0, a)], b = s.pos[1][N.absToRel(v, 1, a)];
    ok(!(w && b), v + ' bitta nuqtada ikki rang ' + a);
  }
}

// 2) qisqa: bar'dan kirish majburiy
{
  const s = N.newGame('short');
  s.pos[0][24] = 1; s.pos[0][25] = 1;
  const st = N.stepsForDie(s, 0, 3);
  ok(st.length === 1 && st[0].from === 25, 'bar majburiy');
}

// 3) qisqa: urish
{
  const s = N.newGame('short');
  s.pos[1].fill(0); s.pos[1][0] = 14; s.pos[1][N.absToRel('short', 1, 20)] = 1; // qora yolg'iz tosh abs 20
  const st = N.stepsForDie(s, 0, 4).find(x => x.from === 24 && x.to === 20);
  ok(st && st.hit, 'urish');
  const n = N.apply(s, 0, st);
  ok(n.pos[1][25] === 1, 'urilgan tosh barda');
}

// 4) uyga yig'ish va chiqarish
{
  const s = N.newGame('short');
  s.pos[0].fill(0); s.pos[0][2] = 1; s.pos[0][1] = 14;
  const st = N.stepsForDie(s, 0, 6);
  ok(st.length === 1 && st[0].from === 2 && st[0].to === 0, 'katta zar bilan eng uzoqdan chiqarish');
}

// 5) uzun: boshdan faqat bitta tosh
{
  const s0 = N.newGame('long');
  s0.moved = [true, true];
  const t = N.startTurn(s0, 0, 5, 2);
  const seqs = N.allSequences(t.state, 0, t.dice, t.forceDie);
  ok(seqs.every(q => q.state.pos[0][24] === 14), 'boshdan bitta tosh');
  const t2 = N.startTurn(N.newGame('long'), 0, 6, 6);
  const s2 = N.allSequences(t2.state, 0, t2.dice, t2.forceDie);
  ok(s2.some(q => q.state.pos[0][24] === 13), '6-6 birinchi yurishda ikkita');
}

// 6) uzun: 6 lik blok taqiqlangan (raqib oldinda bo'lmasa)
{
  const s = N.newGame('long');
  s.pos[0].fill(0); s.pos[0][24] = 4; for (let p = 18; p <= 22; p++) s.pos[0][p] = 2; s.pos[0][16] = 1;
  // oq 18..22 egallagan; 23 ga yurish 6 lik blok yasaydi; qora hammasi boshida (abs 12)
  const st = N.stepsForDie(s, 0, 1).find(x => x.from === 24 && x.to === 23);
  ok(!st, '6 lik blok taqiqlandi');
}

// 7) tasodifiy o'yinlar oxirigacha yetadi
for (const v of ['short', 'long']) {
  for (let g = 0; g < 30; g++) {
    let s = N.newGame(v), pl = g % 2, turns = 0;
    while (N.winner(s) < 0 && turns < 2000) {
      const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
      const t = N.startTurn(s, pl, a, b);
      let st = t.state, rem = t.dice, need = t.total;
      while (need > 0) {
        const opts = N.nextSteps(st, pl, rem, need, t.forceDie);
        if (!opts.length) { ok(false, v + ' nextSteps bo\'sh'); break; }
        const m = opts[Math.floor(Math.random() * opts.length)];
        st = N.apply(st, pl, m); rem = N.removeOne(rem, m.die); need--;
        ok(!(v === 'long' && N.violatesBlock(st, pl)), 'blok');
      }
      ok(total(st, 0) === 15 && total(st, 1) === 15, v + ' toshlar soni');
      s = N.endTurn(st, pl); pl = 1 - pl; turns++;
    }
    ok(N.winner(s) >= 0, v + ' o\'yin tugadi (' + turns + ')');
  }
}

// 8) AI vs AI: medium tasodifiydan kuchli bo'lishi kerak
for (const v of ['short', 'long']) {
  let wins = 0, G = 12;
  for (let g = 0; g < G; g++) {
    let s = N.newGame(v), pl = g % 2, turns = 0;
    while (N.winner(s) < 0 && turns < 1000) {
      const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
      const t = N.startTurn(s, pl, a, b);
      let st = t.state;
      if (t.total) {
        if (pl === 0) st = AI.chooseMove(t.state, pl, t.dice, t.forceDie, 'medium').state;
        else { const q = N.allSequences(t.state, pl, t.dice, t.forceDie); st = q[Math.floor(Math.random() * q.length)].state; }
      }
      s = N.endTurn(st, pl); pl = 1 - pl; turns++;
    }
    if (N.winner(s) === 0) wins++;
  }
  console.log(v, 'AI(medium) vs tasodifiy:', wins + '/' + G);
  ok(wins >= G * 0.7, v + ' AI kuchli');
}

// 9) hard AI tezligi
{
  const s = N.newGame('short');
  const t = N.startTurn(s, 0, 3, 3);
  const t0 = Date.now();
  AI.chooseMove(t.state, 0, t.dice, t.forceDie, 'hard');
  console.log('hard 3-3 vaqt:', Date.now() - t0, 'ms');
}

console.log(fails ? fails + ' ta xato' : 'Hammasi OK');
process.exit(fails ? 1 : 0);
