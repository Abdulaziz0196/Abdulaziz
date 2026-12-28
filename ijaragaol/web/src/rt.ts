/** JSX ko'prigi: ruscha va inglizcha rejimda HTML elementlar ichidagi matn, placeholder va title avtomatik tarjima qilinadi. O'zbekchada hech narsa o'zgarmaydi. */
import * as R from 'react/jsx-runtime';
import { getLang, tr } from './i18n';

export const Fragment = R.Fragment;
const prim = (x: unknown): x is string | number => typeof x === 'string' || typeof x === 'number';
function kids(c: any): any {
  if (typeof c === 'string') return tr(c);
  if (!Array.isArray(c)) return c;
  const o = c.slice();
  for (let i = 0; i < o.length; i++) {
    if (!prim(o[i])) continue;
    let j = i; while (j + 1 < o.length && prim(o[j + 1])) j++;
    // «{narx} arzon» kabi bo'laklar bitta gap qilib tarjima qilinadi, o'rni bo'sh qoladi (React kalitlari siljimasin)
    const s = o.slice(i, j + 1).join(''), r = tr(s);
    if (r !== s) { o[i] = r; for (let k = i + 1; k <= j; k++) o[k] = null; }
    i = j;
  }
  return o;
}
function fix(type: any, p: any): any {
  if ((typeof type !== 'string' && type !== R.Fragment) || !p || p['data-raw'] || getLang() === 'uz') return p;
  const o = { ...p };
  if (o.children !== undefined) o.children = kids(o.children);
  for (const k of ['placeholder', 'title', 'aria-label', 'alt']) if (typeof o[k] === 'string') o[k] = tr(o[k]);
  return o;
}
export const jsx = (type: any, p: any, key?: any) => R.jsx(type, fix(type, p), key);
export const jsxs = (type: any, p: any, key?: any) => R.jsxs(type, fix(type, p), key);
export const jsxDEV = (type: any, p: any, key: any, multi: boolean) => (multi ? jsxs : jsx)(type, p, key);
