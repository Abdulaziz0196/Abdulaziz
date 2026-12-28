// Jumboq generatorlari. Sof funksiyalar: tests/puzzles.test.mjs ularni tekshiradi.
const R = n => Math.floor(Math.random() * n), shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = R(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };

// --- Sektor 2: seyf (3 xil raqam)
const ALL = []; for (let i = 0; i < 1000; i++) { const s = String(i).padStart(3, '0'); if (new Set(s).size === 3) ALL.push(s); }
export const score = (g, c) => { let a = 0, b = 0; for (let i = 0; i < 3; i++) if (g[i] === c[i]) a++; else if (c.includes(g[i])) b++; return [a, b]; };
const fits = (c, cl) => cl.every(q => { const [a, b] = score(q.g, c); return a === q.a && b === q.b; });
export const solveSafe = cl => ALL.filter(c => fits(c, cl));
const WORD = { '0,0': "hech bir raqam to'g'ri emas", '1,0': "bitta raqam to'g'ri va o'z joyida", '0,1': "bitta raqam to'g'ri, lekin joyi boshqa", '0,2': "ikkita raqam to'g'ri, ikkalasining joyi boshqa", '1,1': "bitta raqam o'z joyida, yana bittasi to'g'ri, lekin joyi boshqa", '2,0': "ikkita raqam to'g'ri va o'z joyida" };
export const clueText = q => ['{0}: {1}', `${q.g[0]} ${q.g[1]} ${q.g[2]}`, WORD[q.a + ',' + q.b]]; // [format, qiymatlar]: i18n.js dagi tr() tarjima qiladi
// 4 ta terminal 2–3 nomzod qoldiradi. 5-dalil (sherikniki) bittasini tanlaydi. Yolg'on dalil hech bir nomzodga to'g'ri kelmaydi.
export function makeSafe() { for (; ;) { const code = ALL[R(ALL.length)], cl = []; const mk = () => { for (; ;) { const g = ALL[R(ALL.length)], [a, b] = score(g, code); if (WORD[a + ',' + b] && g !== code && !cl.some(q => q.g === g)) return { g, a, b }; } };
  for (let i = 0; i < 4; i++) cl.push(mk()); const left = solveSafe(cl); if (left.length < 2 || left.length > 3 || cl.filter(q => q.a + q.b === 0).length > 1) continue;
  for (let k = 0; k < 60; k++) { const q = mk(); if (solveSafe([...cl, q]).length !== 1) continue; for (let j = 0; j < 60; j++) { const [a, b] = Object.keys(WORD)[R(6)].split(',').map(Number), f = { g: q.g, a, b }; if (!solveSafe([...cl, f]).length) return { code, clues: cl, extra: q, lie: f }; } } } }

// --- Sektor 3: guvohlar (rostgo'y / yolg'onchi)
export const WIRES = [['qizil', '#e2483d'], ["ko'k", '#3f8be8'], ['sariq', '#e8bd35'], ['oq', '#dfe7e8']], NAMES = ['Alfa', 'Beta', 'Gamma'];
export const holds = (s, i, T, w) => s.k === 'is' ? w === s.w : s.k === 'not' ? w !== s.w : s.k === 'lie' ? !T[s.j] : T[i] === T[s.j];
export function solveWit(st, m) { const out = []; for (let w = 0; w < 4; w++) for (let b = 0; b < 8; b++) { const T = [0, 1, 2].map(i => !!(b >> i & 1)); if (T.filter(Boolean).length === m && st.every((s, i) => holds(s, i, T, w) === T[i])) out.push({ w, T }); } return out; }
export const witText = s => s.k === 'is' ? ['Xavfsiz sim: {0}.', WIRES[s.w][0]] : s.k === 'not' ? ['Xavfsiz sim {0} emas.', WIRES[s.w][0]] : s.k === 'lie' ? ["{0} yolg'on gapiryapti.", NAMES[s.j]] : ["Men va {0} bir xilmiz: yo ikkimiz rostgo'y, yo ikkimiz yolg'onchi.", NAMES[s.j]];
export function makeWit() { for (; ;) { const m = 1 + R(2), st = [0, 1, 2].map(i => { const k = ['is', 'not', 'not', 'lie', 'same'][R(5)], j = [0, 1, 2].filter(x => x !== i)[R(2)]; return k === 'is' || k === 'not' ? { k, w: R(4) } : { k, j }; }); const s = solveWit(st, m); if (s.length !== 1 || !st.some(x => x.k === 'lie' || x.k === 'same') || !st.some(x => x.w != null)) continue; return { st, m, w: s[0].w, T: s[0].T }; } }

// --- Energiya: 8 richagdan aynan kerakli yig'indini beradiganlari yoqiladi (yechim yagona)
export const powSum = (v, m) => v.reduce((a, x, i) => a + (m >> i & 1 ? x : 0), 0);
export function makePower() { for (; ;) { const v = shuf(Array.from({ length: 12 }, (_, i) => (i + 1) * 5)).slice(0, 8).map(x => x + R(3)), m = shuf([1, 1, 1, 0, 0, 0, 0, 0]).reduce((a, b, i) => a | b << i, 0), t = powSum(v, m); let n = 0; for (let k = 0; k < 256; k++) if (powSum(v, k) === t) n++; if (n === 1) return { v, m, t }; } }

// --- Sektor 4: ko'r yo'l
export const COLS = 10, ROWS = 4;
export function makePath() { for (; ;) { const p = []; let r = R(ROWS); for (let c = 0; c < COLS; c++) { p.push(c * ROWS + r); if (c && c < COLS - 1 && R(10) < 6) { const t = R(ROWS), d = Math.sign(t - r); while (r !== t) { r += d; p.push(c * ROWS + r); } } } if (p.length >= 15 && p.length <= 21) return p; } }
export { R as rand, shuf };
