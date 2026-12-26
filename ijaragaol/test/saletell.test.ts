import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeSaleTell } from '../server/saletell.ts';
test("har savdo haqida egasiga bir marta xabar; to'ldirish, kutilayotgan va eski savdo yozilmaydi", () => {
  const svc = makeService(openDb(':memory:'), () => {}), told: string[] = []; svc.upsertUser({ id: 2, first_name: 'Ali', username: 'ali' }); svc.adjustBalance(2, 100_000, "to'ldirish");
  const cost = (id: number, c: number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `ocost_${id}`, String(c));
  svc.decideOrder(svc.createDirectOrder(2, '50 Stars', 10_000, '@ali').id, true);
  const s = makeSaleTell(svc, t => told.push(t)); s.tick(); assert.equal(told.length, 0, 'eski savdo');
  const o = svc.createDirectOrder(2, '100 Stars', 21_000, '@ali'); cost(o.id, 19_500); s.tick(); assert.equal(told.length, 0, 'hali bajarilmagan');
  svc.decideOrder(o.id, true); s.tick(); s.tick(); assert.equal(told.length, 1); assert.match(told[0], /Sotildi: 100 Stars[\s\S]*@ali[\s\S]*21 000 so'm[\s\S]*qoldi: 1 500 so'm/);
  svc.adjustBalance(2, 5000, "to'ldirish"); svc.decideOrder(svc.createDirectOrder(2, '50 Stars', 9000, '@ali').id, false); makeSaleTell(svc, t => told.push(t)).tick(); assert.equal(told.length, 1, "to'ldirish, qaytarilgan va qayta ishga tushish");
  svc.decideOrder(svc.createDirectOrder(2, 'Premium 3 oy', 9000, '@ali').id, true); s.tick(); assert.match(told[1], /tannarxi yozilmagan/);
});
