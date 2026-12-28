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
test("gift sotildi, lekin xabar ketmadi: keyin yana yuboriladi, yetgach takrorlanmaydi", async () => {
  let T = Math.floor(Date.now() / 1000), ok = false, n = 0; const svc = makeService(openDb(':memory:'), () => {}); svc.upsertUser({ id: 1000, first_name: 'Ega' }); svc.upsertUser({ id: 2, first_name: 'Ali' }); svc.adjustBalance(2, 100_000, 't');
  const s = makeSaleTell(svc, async () => { n++; return ok; }, () => T), go = async () => { s.tick(); s.tick(); await new Promise(r => setImmediate(r)); };
  const id = Number(svc.run("INSERT INTO listings(owner_id,kind,title,price_per_day,min_days,max_days,status,meta,created_at) VALUES(1000,'gift','Gift #1',300,1,31,'active','{}',1)").lastInsertRowid);
  svc.rent(2, id, 3); await go(); assert.equal(n, 1); await go(); assert.equal(n, 1, 'bir daqiqa kutadi');
  ok = true; T += 61; await go(); assert.equal(n, 2); T += 61; await go(); assert.equal(n, 2);
});
