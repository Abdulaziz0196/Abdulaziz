import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { checkUser } from '../server/segment.ts';
test("username «ulandi» faqat Telegram tasdiqlasa; olib tashlansa belgi o'chadi, xato bo'lsa hech narsa deyilmaydi", async () => {
  const svc = makeService(openDb(':memory:'), () => {}), r = { id: 901, title: '@f_a_i_n_t', renter_id: 2 }, on = () => svc.setting('un_on_901', 0); let h = 0, n = 0;
  const ask = async (x: string) => { n++; assert.equal(x, 'f_a_i_n_t'); if (h < 0) throw new Error('flood'); return h; };
  assert.equal(await checkUser(svc, r, ask, 1000), false); assert.equal(on(), 0);
  h = 2; assert.equal(await checkUser(svc, r, ask, 1005), false); assert.equal(n, 1, '15 soniya ichida qayta so\'ralmaydi');
  assert.equal(await checkUser(svc, r, ask, 1020), true); assert.equal(on(), 1);
  h = -1; assert.equal(await checkUser(svc, r, ask, 1040), null); assert.equal(on(), 1);
  h = 7; assert.equal(await checkUser(svc, r, ask, 1060), 'other'); assert.equal(on(), 0);
  h = 0; for (let i = 0; i < 80; i++) await checkUser(svc, { id: 1000 + i, title: '@f_a_i_n_t', renter_id: 2 }, ask, 1100); assert.ok(n <= 60, 'soatiga 60 martadan oshmaydi');
});
