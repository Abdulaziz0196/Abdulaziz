/* Narda engine: qisqa narda (short, backgammon rules) va uzun narda (long nardy).
 * Har bir o'yinchi o'z "nisbiy" koordinatasida: 24 = eng uzoq (boshlanish), 1 = uyning oxiri,
 * 0 = chiqarilgan (off), 25 = bar (faqat qisqa nardada urilgan toshlar).
 * Absolyut nuqtalar 1..24: oq (W) uchun nisbiy = absolyut. */
(function (root) {
  'use strict';
  const W = 0, B = 1;

  // short: qora teskari yo'nalishda; long: ikkalasi bir yo'nalishda, 12 nuqta siljigan.
  function relToAbs(v, pl, p) {
    if (pl === W) return p;
    return v === 'short' ? 25 - p : ((p + 11) % 24) + 1;
  }
  const absToRel = relToAbs; // ikkala variantda ham o'z-o'ziga teskari

  function newGame(v) {
    const pos = [new Array(26).fill(0), new Array(26).fill(0)];
    if (v === 'short') {
      for (const pl of [W, B]) { pos[pl][24] = 2; pos[pl][13] = 5; pos[pl][8] = 3; pos[pl][6] = 5; }
    } else {
      pos[W][24] = 15; pos[B][24] = 15;
    }
    return { v, pos, turn: W, moved: [false, false], headUsed: 0, headLimit: 1 };
  }

  function clone(s) {
    return { v: s.v, pos: [s.pos[0].slice(), s.pos[1].slice()], turn: s.turn,
      moved: s.moved.slice(), headUsed: s.headUsed, headLimit: s.headLimit };
  }

  function key(s) { return s.pos[0].join(',') + '/' + s.pos[1].join(',') + '/' + s.headUsed; }

  function oppCountAt(s, pl, q) {
    const opp = 1 - pl;
    return s.pos[opp][absToRel(s.v, opp, relToAbs(s.v, pl, q))];
  }

  function canBearOff(s, pl) {
    const P = s.pos[pl];
    for (let p = 7; p <= 25; p++) if (P[p]) return false;
    return true;
  }

  function hasHigher(P, p) {
    for (let k = p + 1; k <= 6; k++) if (P[k]) return true;
    return false;
  }

  function apply(s, pl, st) {
    const n = clone(s);
    n.pos[pl][st.from]--;
    n.pos[pl][st.to]++;
    if (st.hit) {
      const opp = 1 - pl;
      const r = absToRel(s.v, opp, relToAbs(s.v, pl, st.to));
      n.pos[opp][r]--; n.pos[opp][25]++;
    }
    if (s.v === 'long' && st.from === 24) n.headUsed++;
    return n;
  }

  // Uzun narda: 6 ta ketma-ket nuqtadan iborat to'siq (blok) faqat raqibning kamida bitta
  // toshi blokdan o'tib ketgan bo'lsa ruxsat etiladi.
  function violatesBlock(s, pl) {
    if (s.v !== 'long') return false;
    const P = s.pos[pl], O = s.pos[1 - pl], opp = 1 - pl;
    let p = 1;
    while (p <= 24) {
      if (!P[p]) { p++; continue; }
      let q = p;
      while (q + 1 <= 24 && P[q + 1]) q++;
      if (q - p + 1 >= 6) {
        const rs = [];
        for (let k = p; k <= q; k++) rs.push(absToRel(s.v, opp, relToAbs(s.v, pl, k)));
        const wrap = rs.includes(1) && rs.includes(24);
        let ahead = false;
        if (!wrap) {
          const m = Math.min.apply(null, rs);
          for (let k = 1; k < m; k++) if (O[k]) { ahead = true; break; }
        }
        if (!ahead) return true;
      }
      p = q + 1;
    }
    return false;
  }

  function stepsForDie(s, pl, d) {
    const res = [], P = s.pos[pl];
    if (s.v === 'short' && P[25] > 0) {
      const q = 25 - d, c = oppCountAt(s, pl, q);
      if (c <= 1) res.push({ from: 25, to: q, die: d, hit: c === 1 });
      return res;
    }
    const bear = canBearOff(s, pl);
    for (let p = 24; p >= 1; p--) {
      if (!P[p]) continue;
      if (s.v === 'long' && p === 24 && s.headUsed >= s.headLimit) continue;
      const q = p - d;
      if (q >= 1) {
        const c = oppCountAt(s, pl, q);
        if (s.v === 'short' ? c <= 1 : c === 0) {
          const st = { from: p, to: q, die: d, hit: s.v === 'short' && c === 1 };
          if (s.v === 'long' && violatesBlock(apply(s, pl, st), pl)) continue;
          res.push(st);
        }
      } else if (bear) {
        if (q === 0 || !hasHigher(P, p)) res.push({ from: p, to: 0, die: d, hit: false });
      }
    }
    return res;
  }

  function diceList(d1, d2) { return d1 === d2 ? [d1, d1, d1, d1] : [d1, d2]; }

  function removeOne(arr, d) {
    const i = arr.indexOf(d);
    return arr.slice(0, i).concat(arr.slice(i + 1));
  }

  function maxPlayable(s, pl, dice, memo) {
    if (!dice.length) return 0;
    memo = memo || new Map();
    const k = key(s) + '|' + dice.join('');
    if (memo.has(k)) return memo.get(k);
    let best = 0;
    const tried = new Set();
    outer:
    for (const d of dice) {
      if (tried.has(d)) continue;
      tried.add(d);
      const rest = removeOne(dice, d);
      for (const st of stepsForDie(s, pl, d)) {
        const v = 1 + maxPlayable(apply(s, pl, st), pl, rest, memo);
        if (v > best) { best = v; if (best === dice.length) break outer; }
      }
    }
    memo.set(k, best);
    return best;
  }

  // Yurish boshida chaqiriladi: bosh (head) cheklovi va "katta zar" qoidasi.
  function startTurn(s, pl, d1, d2) {
    const n = clone(s);
    n.turn = pl;
    n.headUsed = 0;
    n.headLimit = (n.v === 'long' && !n.moved[pl] && d1 === d2 && (d1 === 6 || d1 === 4 || d1 === 3)) ? 2 : 1;
    const dice = diceList(d1, d2);
    const total = maxPlayable(n, pl, dice);
    let forceDie = 0;
    if (total === 1 && d1 !== d2) {
      const big = Math.max(d1, d2);
      if (stepsForDie(n, pl, big).length) forceDie = big;
      else forceDie = Math.min(d1, d2);
    }
    return { state: n, dice, total, forceDie };
  }

  // Joriy (qisman) holatdan qonuniy keyingi qadamlar.
  function nextSteps(s, pl, remaining, needed, forceDie) {
    if (needed <= 0) return [];
    const out = [], tried = new Set(), memo = new Map();
    for (const d of remaining) {
      if (tried.has(d)) continue;
      tried.add(d);
      if (forceDie && d !== forceDie) continue;
      const rest = removeOne(remaining, d);
      for (const st of stepsForDie(s, pl, d)) {
        if (1 + maxPlayable(apply(s, pl, st), pl, rest, memo) === needed) out.push(st);
      }
    }
    return out;
  }

  // Barcha to'liq yurishlar (yakuniy holat bo'yicha takrorlanmasdan) — AI va maslahat uchun.
  function allSequences(s, pl, dice, forceDie) {
    const out = new Map(), seen = new Set();
    let maxLen = 0;
    (function rec(st, rem, steps) {
      const vk = key(st) + '|' + rem.length;
      if (seen.has(vk)) return;
      seen.add(vk);
      let moved = false;
      const tried = new Set();
      for (const d of rem) {
        if (tried.has(d)) continue;
        tried.add(d);
        if (forceDie && steps.length === 0 && d !== forceDie) continue;
        const rest = removeOne(rem, d);
        for (const step of stepsForDie(st, pl, d)) {
          moved = true;
          rec(apply(st, pl, step), rest, steps.concat([step]));
        }
      }
      if (!moved) {
        const L = steps.length;
        if (L > maxLen) { maxLen = L; out.clear(); }
        if (L === maxLen) {
          const k = key(st);
          if (!out.has(k)) out.set(k, { steps, state: st });
        }
      }
    })(s, dice, []);
    return Array.from(out.values());
  }

  function endTurn(s, pl) {
    const n = clone(s);
    n.moved[pl] = true;
    n.turn = 1 - pl;
    n.headUsed = 0;
    return n;
  }

  function winner(s) {
    if (s.pos[W][0] === 15) return W;
    if (s.pos[B][0] === 15) return B;
    return -1;
  }

  // 1 = oddiy, 2 = mars, 3 = koks (faqat qisqa nardada)
  function resultPoints(s, w) {
    const L = s.pos[1 - w];
    if (L[0] > 0) return 1;
    if (s.v === 'short') {
      if (L[25] > 0) return 3;
      for (let p = 19; p <= 24; p++) if (L[p]) return 3;
    }
    return 2;
  }

  function pip(s, pl) {
    let t = 0;
    const P = s.pos[pl];
    for (let p = 1; p <= 25; p++) t += p * P[p];
    return t;
  }

  function notation(steps) {
    return steps.map(st => (st.from === 25 ? 'bar' : st.from) + '/' + (st.to === 0 ? 'off' : st.to) + (st.hit ? '*' : '')).join('  ');
  }

  const api = { W, B, relToAbs, absToRel, newGame, clone, key, apply, stepsForDie, diceList, maxPlayable,
    startTurn, nextSteps, allSequences, endTurn, winner, resultPoints, pip, notation, canBearOff,
    violatesBlock, oppCountAt, removeOne };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Narda = api;
})(typeof self !== 'undefined' ? self : this);
