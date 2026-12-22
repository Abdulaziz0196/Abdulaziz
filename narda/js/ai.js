/* Kompyuter raqib, maslahat (hint) va murabbiy (coach) baholashi. */
(function (root) {
  'use strict';
  const N = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.Narda;

  const HOME_VAL = [0, 2, 3, 4, 6, 8, 7, 6, 3]; // 1..6 uy, 7 = bar nuqtasi, 8
  const ROLLS = [];
  for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) ROLLS.push([a, b, a === b ? 1 : 2]);

  function longestRun(P, lo, hi, min) {
    let best = 0, cur = 0;
    for (let p = lo; p <= hi; p++) { if (P[p] >= min) { cur++; if (cur > best) best = cur; } else cur = 0; }
    return best;
  }

  // Raqib toshi mening p nuqtamdagi yolg'iz toshimni urish ehtimoli (0..1)
  function hitChance(s, me, p) {
    const op = 1 - me, O = s.pos[op];
    const t = N.absToRel(s.v, op, N.relToAbs(s.v, me, p));
    const dist = new Array(25).fill(false);
    let any = false;
    for (let r = t + 1; r <= 25; r++) {
      if (O[r]) { const d = r - t; if (d <= 24) { dist[d] = true; any = true; } }
    }
    if (!any) return 0;
    let n = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      let h = dist[a] || dist[b] || dist[a + b];
      if (!h && a === b) h = dist[3 * a] || (4 * a <= 24 && dist[4 * a]);
      if (h) n++;
    }
    return n / 36;
  }

  function contact(s, me) {
    const op = 1 - me;
    let myBack = 0, opBack = 0;
    for (let p = 25; p >= 1; p--) if (s.pos[me][p]) { myBack = p; break; }
    for (let p = 25; p >= 1; p--) if (s.pos[op][p]) { opBack = p; break; }
    return myBack + opBack > 25;
  }

  function features(s, me) {
    const op = 1 - me, P = s.pos[me], O = s.pos[op];
    const f = { pip: N.pip(s, me), opPip: N.pip(s, op), off: P[0], opOff: O[0], opBar: O[25], bar: P[25],
      blots: 0, risk: 0, points: 0, home: 0, prime: 0, anchors: 0, stack: 0, head: P[24], spread: 0, blocking: 0 };
    if (s.v === 'short') {
      f.contact = contact(s, me);
      for (let p = 1; p <= 24; p++) {
        if (P[p] >= 2) { f.points++; if (p <= 6) f.home++; if (p >= 19) f.anchors++; }
        if (P[p] > 3) f.stack += P[p] - 3;
        if (P[p] === 1 && f.contact) { const h = hitChance(s, me, p); if (h > 0) { f.blots++; f.risk += h * (25 - p + 8); } }
      }
      f.prime = longestRun(P, 1, 24, 2);
    } else {
      f.contact = true;
      for (let p = 1; p <= 23; p++) {
        if (P[p]) f.spread++;
        if (P[p] > 4) f.stack += P[p] - 4;
      }
      f.prime = longestRun(P, 1, 24, 1);
      // raqib toshlari oldidagi (ular o'tishi kerak bo'lgan) mening nuqtalarim
      let opBack = 0;
      for (let r = 24; r >= 1; r--) if (O[r]) { opBack = r; break; }
      for (let p = 1; p <= 24; p++) {
        if (!P[p]) continue;
        const r = N.absToRel(s.v, op, N.relToAbs(s.v, me, p));
        if (r < opBack) f.blocking++;
      }
      for (let p = 1; p <= 6; p++) if (P[p]) f.home++;
    }
    return f;
  }

  function evaluate(s, me) {
    const f = features(s, me);
    let sc = (f.opPip - f.pip);
    if (s.v === 'short') {
      if (!f.contact) return (f.opPip - f.pip) * 1.6 + (f.off - f.opOff) * 3;
      const P = s.pos[me], O = s.pos[1 - me];
      let opHome = 0;
      for (let p = 1; p <= 6; p++) if (O[p] >= 2) opHome++;
      sc -= f.risk * (1 + opHome * 0.15);
      for (let p = 1; p <= 8; p++) if (P[p] >= 2) sc += HOME_VAL[p];
      sc += f.points * 1.2;
      if (f.prime >= 3) sc += (f.prime - 2) * (f.prime - 2) * 3;
      sc += f.opBar * (6 + f.home * 2.5);
      sc -= f.bar * (4 + opHome * 2);
      sc += f.anchors * 3;
      sc -= f.stack * 0.7;
      sc += f.off * 1.5;
    } else {
      const P = s.pos[me];
      sc += Math.min(f.prime, 6) * Math.min(f.prime, 6) * 1.2;
      sc += f.blocking * 1.6;
      sc += f.spread * 0.9;
      sc -= f.stack * 1.2;
      if (s.moved[me]) sc -= Math.max(0, f.head - 1) * 0.6;
      sc += f.off * 2.5;
      let mid = 0;
      for (let p = 13; p <= 18; p++) if (P[p]) mid++;
      sc += mid * 0.6;
    }
    return sc;
  }

  function winProb(score) { return 1 / (1 + Math.exp(-score / 22)); }

  function rankMoves(s, pl, dice, forceDie) {
    const seqs = N.allSequences(s, pl, dice, forceDie);
    for (const q of seqs) q.score = evaluate(q.state, pl);
    seqs.sort((a, b) => b.score - a.score);
    return seqs;
  }

  // 2-qadamli qidiruv: raqibning 21 xil zarini hisobga oladi
  function lookahead(state, pl, budgetMs) {
    const op = 1 - pl, t0 = Date.now();
    let total = 0, wsum = 0;
    for (const [a, b, w] of ROLLS) {
      const t = N.startTurn(N.endTurn(state, pl), op, a, b);
      let best = -Infinity;
      if (t.total === 0) best = evaluate(t.state, op);
      else for (const q of N.allSequences(t.state, op, t.dice, t.forceDie)) {
        const v = evaluate(q.state, op);
        if (v > best) best = v;
      }
      total += -best * w; wsum += w;
      if (Date.now() - t0 > budgetMs) break;
    }
    return total / wsum;
  }

  function gauss() { return Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(2 * Math.PI * Math.random()); }

  function chooseMove(s, pl, dice, forceDie, level) {
    const seqs = rankMoves(s, pl, dice, forceDie);
    if (!seqs.length) return null;
    if (level === 'easy') {
      let best = seqs[0], bv = -Infinity;
      for (const q of seqs) { const v = q.score + gauss() * 14; if (v > bv) { bv = v; best = q; } }
      return best;
    }
    if (level === 'medium') {
      let best = seqs[0], bv = -Infinity;
      for (const q of seqs) { const v = q.score + gauss() * 2.5; if (v > bv) { bv = v; best = q; } }
      return best;
    }
    const top = seqs.slice(0, 5);
    if (top.length === 1) return top[0];
    let best = top[0], bv = -Infinity;
    for (const q of top) {
      const v = lookahead(q.state, pl, 250) * 0.7 + q.score * 0.3;
      if (v > bv) { bv = v; best = q; }
    }
    return best;
  }

  // Murabbiy: tanlangan yurishni eng yaxshisi bilan solishtirish va sababini tushuntirish.
  function reasons(s, pl, a, b) {
    // a = eng yaxshi yurish holati, b = solishtiriladigan (o'yinchi) holati; qaytaradi: kalitlar
    const fa = features(a, pl), fb = features(b, pl), out = [];
    if (fa.opBar > fb.opBar) out.push('hit');
    if (s.v === 'short' && fa.contact) {
      if (fa.risk + 2 < fb.risk) out.push('safer');
      if (fa.home > fb.home) out.push('home');
      if (fa.prime > fb.prime && fa.prime >= 3) out.push('prime');
      if (fa.points > fb.points && !out.includes('home')) out.push('points');
      if (fa.anchors > fb.anchors) out.push('anchor');
    }
    if (s.v === 'long') {
      if (fa.prime > fb.prime && fa.prime >= 3) out.push('block');
      if (fa.blocking > fb.blocking) out.push('blocking');
      if (fa.spread > fb.spread) out.push('spread');
      if (fa.stack < fb.stack) out.push('nostack');
    }
    if (fa.off > fb.off) out.push('off');
    if (!out.length && fa.pip < fb.pip) out.push('race');
    if (!out.length) out.push('position');
    return out;
  }

  // Yurishni tavsiflovchi (o'zi qanday yurish ekanini aytadi)
  function describe(s, pl, after) {
    const f0 = features(s, pl), f1 = features(after, pl), out = [];
    if (f1.opBar > f0.opBar) out.push('hit');
    if (s.v === 'short') {
      if (f1.home > f0.home) out.push('home');
      if (f1.prime > f0.prime && f1.prime >= 3) out.push('prime');
      if (f1.blots === 0 && f0.blots > 0) out.push('safe');
    } else {
      if (f1.prime > f0.prime && f1.prime >= 3) out.push('block');
    }
    if (f1.off > f0.off) out.push('off');
    return out;
  }

  const api = { evaluate, features, rankMoves, chooseMove, winProb, reasons, describe, hitChance };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NardaAI = api;
})(typeof self !== 'undefined' ? self : this);
