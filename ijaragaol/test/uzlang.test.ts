import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts';
test("Rus raqamli odam o'zbek tiliga o'tsa hamma narx o'zbeknikidek, xaridda ham", () => {
  const svc = makeService(openDb(':memory:'), () => {}); for (const id of [1000, 2, 3]) svc.upsertUser({ id, first_name: 'U' + id });
  svc.run('UPDATE users SET phone=? WHERE id=3', '+79990000000'); const lang = (l: string) => svc.run('UPDATE users SET lang=? WHERE id=3', l);
  const ids = ['gift', 'username', 'number'].map(k => Number(svc.run("INSERT INTO listings(owner_id,kind,title,price_per_day,min_days,max_days,status,meta,created_at) VALUES(1000,?,'X',400,1,7,'active','{\"marketapp\":{\"nft_address\":\"a\",\"nano_per_day\":\"1000\"}}',1)", k).lastInsertRowid));
  for (const id of ids) { const uz = svc.quote(2, id, 3).total; lang('ru'); assert.ok(svc.quote(3, id, 3).total > uz); lang('uz'); assert.equal(svc.quote(3, id, 3).total, uz); }
  lang('ru'); assert.equal(svc.regional(3, 10000), 11000); lang('uz'); assert.equal(svc.regional(3, 10000), 10000);
  svc.adjustBalance(3, 50_000, 't'); assert.equal(svc.rent(3, ids[0], 3).total, svc.quote(2, ids[0], 3).total);
});
