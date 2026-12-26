/** Tarjima dvigateli (rus va ingliz lug'atlari uchun umumiy). Qoidalar ko'rinishi ru.ts boshida yozilgan */
import { UZ_CC } from './countries.ts';

const N = "([−-]?\\d[\\d\\s\\u00a0\\u202f.,:]*(?:\\s?so'm)?)", esc = (s: string) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
type Rule = { re: RegExp; ru: string; w: number };
/** Bitta til lug'ati: matnni tarjima qiladigan funksiya qaytaradi (null = hech narsa topilmadi) */
export function makeDict(DICT: string, region: string) {
const exact = new Map<string, string>(), rules: Rule[] = [];
for (const line of DICT.trim().split('\n')) {
  const i = line.indexOf(' => '); if (i < 0) throw new Error('lug\'at: ' + line);
  const k = line.slice(0, i).trim().replace(/\\n/g, '\n'), v = line.slice(i + 4).trim().replace(/\\n/g, '\n');
  if (!/\{n?\}/.test(k)) { exact.set(k, v); continue; }
  rules.push({ re: new RegExp('^' + k.split(/(\{n?\})/).map(p => p === '{n}' ? N : p === '{}' ? '([^\\n]+?)' : esc(p)).join('') + '$'), ru: v, w: k.replace(/\{n?\}/g, '').length });
}
try { const dn = new Intl.DisplayNames([region], { type: 'region' }); for (const [cc, n] of Object.entries(UZ_CC)) exact.set(n, dn.of(cc) || n); } catch { /* eski telefon: davlat nomi o'zbekcha qoladi */ }
rules.sort((a, b) => b.w - a.w);

const plural = (n: number, f: string[]) => { if (region === 'en') return f[Math.abs(n) === 1 ? 0 : 1]; const a = Math.abs(Math.floor(n)) % 100, b = a % 10; return f[a > 10 && a < 20 ? 2 : b === 1 ? 0 : b > 1 && b < 5 ? 1 : 2]; };
function one(s: string, extra?: (k: string) => string | undefined, deep = 0): string | null {
  const x = exact.get(s) ?? extra?.(s); if (x !== undefined) return x;
  for (const r of rules) {
    const m = r.re.exec(s); if (!m) continue;
    const a = m.slice(1).map(v => deep > 1 ? v : one(v, extra, deep + 1) ?? v);
    let i = 0, last = '0';
    return r.ru.replace(/\{(\d*)\}|\{\|([^|}]+)\|([^|}]+)\|([^|}]+)\}/g, (_x, d, p1, p2, p3) => p1 ? plural(Number(last.replace(/[^\d]/g, '')), [p1, p2, p3]) : (last = a[d ? Number(d) - 1 : i++] ?? ''));
  }
  return null;
}
/** Bitta matn. Butun holda topilmasa qatorlab, keyin gaplab tarjima qilinadi; topilmagani o'zicha qoladi. null = hech narsa topilmadi */
function text(s: string, extra?: (k: string) => string | undefined): string | null {
  const m = /^(\s*)([^]*?)(\s*)$/.exec(s)!; if (!/[A-Za-z]/.test(m[2])) return null;
  const whole = one(m[2], extra); if (whole !== null) return m[1] + whole + m[3];
  if (/[^:]:$/.test(m[2])) { const w = one(m[2].slice(0, -1).trim(), extra); if (w !== null) return m[1] + w + ':' + m[3]; }
  for (const p of [m[2].split(/(\n+)/), m[2].split(/( · )/), m[2].match(/[^]*?[.!?]\s+|[^]+$/g) ?? []]) { // (?<=) ishlatilmaydi: eski iPhone'da ilova ochilmay qoladi
    if (p.length < 2) continue;
    // eng uzun topilgan bo'lak olinadi (bitta qoida bir nechta gapni qamrashi mumkin)
    let hit = false, o = '';
    for (let a = 0; a < p.length;) {
      let r: string | null = null, b = p.length;
      for (; b > a; b--) { const x = p.slice(a, b).join(''), y = x.trim(); if (y && (r = one(y, extra)) !== null) { r = x.replace(y, () => r!); break; } }
      if (r === null) { r = p[a].trim() && p[a].length < m[2].length ? text(p[a], extra) : null; b = a + 1; }
      if (r !== null) hit = true;
      o += r ?? p[a]; a = b;
    }
    if (hit) return m[1] + o + m[3];
  }
  return null;
}
return text;
}
