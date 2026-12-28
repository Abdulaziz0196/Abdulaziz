// Jumboq generatorlari. Sof funksiyalar: tests/puzzles.test.mjs ularni tekshiradi.
const R = n => Math.floor(Math.random() * n), shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = R(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };

// --- Sektor 3: guvohlar (rostgo'y / yolg'onchi)
export const WIRES = [['qizil', '#e2483d'], ["ko'k", '#3f8be8'], ['sariq', '#e8bd35'], ['oq', '#dfe7e8']], NAMES = ['Alfa', 'Beta', 'Gamma'];
export const holds = (s, i, T, w) => s.k === 'is' ? w === s.w : s.k === 'not' ? w !== s.w : s.k === 'lie' ? !T[s.j] : T[i] === T[s.j];
export function solveWit(st, m) { const out = []; for (let w = 0; w < 4; w++) for (let b = 0; b < 8; b++) { const T = [0, 1, 2].map(i => !!(b >> i & 1)); if (T.filter(Boolean).length === m && st.every((s, i) => holds(s, i, T, w) === T[i])) out.push({ w, T }); } return out; }
export const witText = s => s.k === 'is' ? ['Xavfsiz sim: {0}.', WIRES[s.w][0]] : s.k === 'not' ? ['Xavfsiz sim {0} emas.', WIRES[s.w][0]] : s.k === 'lie' ? ["{0} yolg'on gapiryapti.", NAMES[s.j]] : ["Men va {0} bir xilmiz: yo ikkimiz rostgo'y, yo ikkimiz yolg'onchi.", NAMES[s.j]];
export function makeWit() { for (; ;) { const m = 1 + R(2), st = [0, 1, 2].map(i => { const k = ['is', 'not', 'not', 'lie', 'same'][R(5)], j = [0, 1, 2].filter(x => x !== i)[R(2)]; return k === 'is' || k === 'not' ? { k, w: R(4) } : { k, j }; }); const s = solveWit(st, m); if (s.length !== 1 || !st.some(x => x.k === 'lie' || x.k === 'same') || !st.some(x => x.w != null)) continue; return { st, m, w: s[0].w, T: s[0].T }; } }

// --- Sektor 4: ko'r yo'l
export const COLS = 10, ROWS = 4;
export function makePath() { for (; ;) { const p = []; let r = R(ROWS); for (let c = 0; c < COLS; c++) { p.push(c * ROWS + r); if (c && c < COLS - 1 && R(10) < 6) { const t = R(ROWS), d = Math.sign(t - r); while (r !== t) { r += d; p.push(c * ROWS + r); } } } if (p.length >= 15 && p.length <= 21) return p; } }
export { R as rand, shuf };
