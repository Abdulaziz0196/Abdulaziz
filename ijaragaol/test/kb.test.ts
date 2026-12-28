import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { KB, kbAdd, kbFacts, kbList } from '../server/kb.ts';
import { knowledge, onlyFun } from '../server/ai.ts';
import { ACT_NAMES, parseAct } from '../server/actions.ts';

test("bilimlar bazasi: gapga mosi qo'shiladi, ega o'rgatgani ustun, narx to'qilmaydi", () => {
  const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 5, first_name: 'Ali' });
  assert.match(kbFacts(svc, 'nft gift nimaligini chunmadim'), /blokcheyn/); assert.match(kbFacts(svc, 'Это не скам?'), /firibgar/); assert.doesNotMatch(kbFacts(svc, 'salom'), /SHU MAVZU/);
  for (const [, t] of KB) assert.doesNotMatch(t, /\d[\d ]*so'm/, t);
  const act = (x: any) => parseAct(svc, {} as any, {} as any, x), a = act({ a: 'bilim', savol: 'dokon qayerda', javob: 'Faqat Telegramda ishlaymiz' }); assert.ok(ACT_NAMES.has('bilim')); assert.equal(a.now, undefined, "mijozlarga ko'rinadi: tasdiq so'raladi");
  a.run(1); assert.match(knowledge(svc, 5, false, 'dokoningiz qatta'), /EGA O'RGATGANI[\s\S]*Faqat Telegramda ishlaymiz/);
  kbAdd(svc, 'Dokon qayerda', 'Onlayn'); assert.equal(kbList(svc).length, 1); assert.equal(kbList(svc)[0].a, 'Onlayn');
  for (let i = 0; i < 60; i++) kbAdd(svc, `mavzu${i} savoli`, 'x'.repeat(100)); const f = kbFacts(svc, 'dokon bormi'); assert.match(f, /Onlayn/); assert.ok(f.length < 6000);
  act({ a: 'bilim_ochir', nomer: 1 }).run(1); assert.ok(!kbList(svc).some(z => z.id === 1));
  assert.equal(onlyFun('[gif]')![1], 'gif'); assert.equal(onlyFun('[stiker 😂]')![2], '😂'); assert.equal(onlyFun('salom [gif]'), null);
});
