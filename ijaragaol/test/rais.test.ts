import { test } from 'node:test'; import assert from 'node:assert/strict'; import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts';
test("@rais_toga hammaga, Pro'ga ham 7 kun; boshqa username o'zgarmaydi; ega keyin o'zi o'zgartira oladi", () => {
  config.adminIds.splice(0, 9, 1000); const svc = makeService(openDb(':memory:'), () => {}); svc.upsertUser({ id: 1000, first_name: 'Ega' }); svc.upsertUser({ id: 2, first_name: 'Ali' }); svc.adjustBalance(2, 900_000, 't');
  const add = (t: string) => Number(svc.run("INSERT INTO listings(owner_id,kind,title,price_per_day,min_days,max_days,status,meta,created_at) VALUES(1000,'username',?,1200,1,31,'active','{}',1)", t).lastInsertRowid), r = add('@rais_toga'), v = add('@vip_iiv');
  svc.sweep(); svc.run('UPDATE users SET sub_until=? WHERE id=2', Math.floor(Date.now() / 1000) + 9e6);
  assert.throws(() => svc.rent(2, r, 8), /1–7 kun/); assert.equal(svc.rent(2, r, 7).days, 7); assert.equal(svc.rent(2, v, 31).days, 31);
  svc.run('UPDATE listings SET max_days=10 WHERE id=?', r); svc.sweep(); assert.equal(svc.quote(2, r, 10).days, 10);
});
