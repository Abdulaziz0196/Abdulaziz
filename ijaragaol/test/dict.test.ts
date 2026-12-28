import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { ruText, inLang } from '../server/ru.ts'; import { enText } from '../server/en.ts';
const keys = (f: string) => { const s = readFileSync(new URL('../server/' + f, import.meta.url), 'utf8'); return s.slice(s.indexOf('String.raw`') + 11, s.indexOf('\n`;')).trim().split('\n').map(l => l.split(' => ')); };
test("rus va ingliz lug'ati bir xil gaplarni qamraydi, sonlar joyi mos", () => {
  const en = new Set(keys('en.ts').map(k => k[0])), miss = keys('ru.ts').map(k => k[0]).filter(k => !en.has(k) && !/[а-я]/i.test(k)); assert.deepEqual(miss, []);
  for (const f of ['ru.ts', 'en.ts']) for (const [k, v] of keys(f)) for (const m of v.matchAll(/\{(\d+)\}/g)) assert.ok(Number(m[1]) <= (k.match(/\{n?\}/g) ?? []).length, k);
});
test('inglizcha: butun gap, sonlar, bot xabari', () => {
  assert.equal(enText('Balans yetmaydi'), 'Not enough balance'); assert.equal(enText('1 kun'), '1 day'); assert.equal(enText('11 kun'), '11 days'); assert.equal(enText('Indoneziya'), 'Indonesia');
  assert.equal(enText('Kanada (virtual)'), 'Canada (virtual)'); assert.equal(ruText('Kanada (virtual)'), 'Канада (виртуальный)'); assert.equal(ruText('6 ta gift'), '6 гифтов'); assert.equal(enText('@market'), null);
  assert.equal(inLang('en', "✅ Balansingiz 15 000 so'mga to'ldirildi. Balansingiz: 30 000 so'm.", 150), "✅ Your balance was topped up by 15 000 so'm. Your balance: 30 000 so'm.");
  assert.equal(inLang('uz', 'Balans yetmaydi', 150), 'Balans yetmaydi');
});
