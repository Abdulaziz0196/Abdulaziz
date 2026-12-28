import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts';
test("Marketapp ijarasi tugasa o'zi yopiladi, eski kutib qolgani ham; odamning qo'lda beriladigan narsasi egasini kutadi", () => {
  const msgs: string[] = [], svc = makeService(openDb(':memory:'), (_u, t) => { msgs.push(t); }); for (const id of [1000, 2, 3]) svc.upsertUser({ id, first_name: 'U' + id }); svc.adjustBalance(2, 900_000, 't');
  const add = (o: number, meta: string) => Number(svc.run("INSERT INTO listings(owner_id,kind,title,price_per_day,min_days,max_days,status,meta,created_at) VALUES(?,'gift','Ice Cream',400,1,7,'active',?,1)", o, meta).lastInsertRowid);
  const ma = '{"marketapp":{"nft_address":"a","nano_per_day":"1000"}}', go = (l: number) => { const r = svc.rent(2, l, 3); svc.confirmDelivered(r.id, 'admin'); return r.id; }, st = (id: number) => svc.get<any>('SELECT status FROM rentals WHERE id=?', id).status;
  const l1 = add(1000, ma), l2 = add(1000, ma), a = go(l1), b = go(l2), c = go(add(3, '{}')), T = Math.floor(Date.now() / 1000);
  svc.sweep(T + 60); assert.equal(st(a), 'active', 'muddatidan oldin yopilmaydi');
  svc.run("UPDATE rentals SET status='ended' WHERE id=?", b); msgs.length = 0;
  svc.sweep(T + 3 * 86400 + 60); assert.equal(st(a), 'returned'); assert.equal(st(b), 'returned'); assert.equal(st(c), 'ended');
  assert.equal(msgs.filter(m => /Qaytib oldim/.test(m)).length, 1, "faqat qo'lda beriladigani uchun");
  const n = () => svc.get<any>("SELECT COUNT(*) n FROM ledger WHERE kind='rent_payout'").n; assert.equal(n(), 2); svc.sweep(T + 3 * 86400 + 120); assert.equal(n(), 2, 'pul ikki marta tushmaydi');
  const l = svc.get<any>('SELECT status, meta FROM listings WHERE id=?', l1); assert.equal(l.status, 'hidden'); assert.equal(JSON.parse(l.meta).marketapp.gone, 1); assert.equal(JSON.parse(l.meta).marketapp.nft_address, 'a');
});
