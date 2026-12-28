import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { noBrand, SELF, setSlang, SLANG, slang, someSlang, words } from '../server/slang.ts';
import { parseAct } from '../server/actions.ts';

test("AI mijozga o'zini GPT yoki Astra demaydi, oddiy gapga tegilmaydi", () => {
  assert.equal(noBrand('Men Astra modeliman. Qanday yordam beray?'), `${SELF}. Qanday yordam beray?`);
  assert.equal(noBrand("Salom! Men GPT-6 Astra, OpenAI yaratgan modelman. Men ChatGPT emasman."), `Salom! ${SELF}.`);
  assert.equal(noBrand('Я ChatGPT.'), 'Я ИИ-помощник IjaragaOL.');
  for (const t of ['50 Stars 11 500 so\'m.', 'Bizda ChatGPT obunasi sotilmaydi.', 'Birinchi gap.\n- ikkinchi']) assert.equal(noBrand(t), t);
});
test("so'kish so'zlari: tayyor ro'yxat, ega qo'shadi va olib tashlaydi, og'ir haqorat o'tmaydi", () => {
  const svc = makeService(openDb(':memory:')), n = words(SLANG).length; assert.equal(slang(svc).length, n); assert.equal(setSlang(svc, words(SLANG)).bad.length, 0);
  const act = (x: any) => parseAct(svc, {} as any, {} as any, { a: 'sokish', ...x });
  assert.match(String(act({ sozlar: "zzpaq, onang, jalab", ha: true }).run(1)), new RegExp(`${n + 1} ta so'z\\. Qo'shilmadi: onang, jalab`)); assert.ok(slang(svc).includes('zzpaq'));
  act({ sozlar: 'Zzpaq', ha: false }).run(1); assert.equal(slang(svc).length, n); setSlang(svc, []); assert.equal(slang(svc).length, n);
  assert.ok(n > 300); assert.equal(someSlang(svc).split(', ').length, 70); svc.run("INSERT INTO settings(key,value) VALUES('fun_words','meniki, eshak') ON CONFLICT(key) DO UPDATE SET value='meniki, eshak'"); svc.run("UPDATE settings SET value='1' WHERE key='fun_ver'"); assert.equal(slang(svc).length, n + 1);
});
