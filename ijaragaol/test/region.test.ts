import test from 'node:test'; import assert from 'node:assert/strict'; import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { config } from '../server/config.ts';
test("rus tilidagi mijozga narx 10% baland: kartochka = hisob = yechilgan pul; odam e'loni, xizmat haqi va Pro o'zgarmaydi", () => {
  config.adminIds = [1]; const svc = makeService(openDb(':memory:')); for (const id of [1, 2, 3, 4]) { svc.upsertUser({ id, first_name: 'U' + id }); svc.adjustBalance(id, 100_000, 't'); }
  svc.run("UPDATE users SET lang='ru' WHERE id=3"); const add = (o: number, t: string) => svc.saveListing(o, { kind: 'gift', title: t, price_per_day: 473, min_days: 1, max_days: 7 } as any);
  const own = add(1, 'A #1'), user = add(4, 'B #1'), uz = svc.quote(2, own.id, 7), ru = svc.quote(3, own.id, 7);
  assert.equal(uz.rent, 3311); assert.equal(ru.price_per_day, 521); assert.equal(ru.rent, 3647); assert.equal(ru.fee, uz.fee); assert.equal((svc.regionalListing(3, own) as any).price_per_day, 521); assert.deepEqual(svc.regionalListing(2, own), {});
  assert.equal(svc.quote(3, user.id, 7).total, svc.quote(2, user.id, 7).total); assert.deepEqual(svc.regionalListing(3, user), {});
  assert.equal(svc.rent(3, own.id, 7).total, ru.total); assert.equal(svc.user(3)!.balance, 100_000 - ru.total); assert.equal(svc.subInfo(3).price, svc.subInfo(2).price);
  assert.equal(svc.regional(3, 9700), 10700); assert.equal(svc.regional(3, 10000), 11000); assert.equal(svc.regional(2, 9700), 9700); svc.run("INSERT INTO settings(key,value) VALUES('ru_pct','0')"); assert.equal(svc.regional(3, 9700), 9700); svc.run("UPDATE settings SET value='200' WHERE key='ru_pct'"); assert.equal(svc.regional(3, 9700), 29100); assert.equal(svc.quote(3, own.id, 7).rent, 473 * 3 * 7); assert.equal(svc.quote(2, own.id, 7).rent, 3311);
});
