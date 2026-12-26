import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { buildApi } from '../server/api.ts'; import { config } from '../server/config.ts'; import { signInitData } from '../server/auth.ts';
function boot() {
  config.botToken ||= '1:T'; process.env.MARKETAPP_TOKEN = 't'; if (!config.adminIds.includes(1000)) config.adminIds.push(1000);
  const svc = makeService(openDb(':memory:'), () => {}), put = (k: string, v: string | number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const st = { cost: 200, fail: false, bought: [] as any[], told: [] as string[] };
  const pay: any = { fragSom: async (k: string, n: number, s = false) => Math.ceil((k === 'stars' ? st.cost * n : 180_000) * (s ? 1.02 : 1.07) / 100) * 100, fragCost: async (k: string, n: number) => k === 'stars' ? st.cost * n : 180_000, fragRecipient: async (_k: string, u: string) => u.includes('yoq') ? null : { name: 'A' }, dry: () => false, fragBuy: async (...a: any[]) => { if (st.fail) throw new Error('tarmoq'); st.bought.push(a); return 1; }, fulfil: async () => {} };
  const app = buildApi(svc, '/nonexistent', undefined, undefined, null, undefined, { pay, sync: {} as any }, undefined, undefined, t => st.told.push(t));
  svc.upsertUser({ id: 1000, first_name: 'Ega' }); for (const id of [2, 3]) { svc.upsertUser({ id, first_name: 'U' }); svc.adjustBalance(id, 500_000, 't'); }
  svc.run('UPDATE users SET sub_until=? WHERE id=3', Math.floor(Date.now() / 1000) + 9e5);
  put('service_fee', 1000); put('marketapp_markup', 30); put('ton_cost_som', 10_000); put('marketapp_gas_mton', 0);
  const add = (nano: number, price: number) => { svc.run("INSERT INTO listings(owner_id,kind,title,subtitle,price_per_day,min_days,max_days,status,meta,created_at) VALUES(1000,'gift','Gift','',?,1,31,'active',?,1)", price, JSON.stringify({ marketapp: { kind: 'gifts', nft_address: 'EQ' + nano, nano_per_day: String(nano) } })); return svc.get<any>('SELECT MAX(id) i FROM listings')!.i as number; };
  const req = async (id: number, url: string, payload?: any) => { const r = await app.inject({ method: 'POST', url: '/api' + url, headers: { 'x-init-data': signInitData({ id, first_name: 'U' }, config.botToken) }, payload }); return { c: r.statusCode, j: r.json() }; };
  return { svc, put, st, add, req, bal: (id: number) => svc.user(id)!.balance };
}
test("to'plam: chegirma faqat foydadan (20/30/40%), jami oldindan ko'rsatilgandek yechiladi, tannarxdan past emas", async () => {
  const { svc, st, add, req, bal } = boot(), a = add(10_000_000, 130), b = add(100_000_000, 1300), c = add(50_000_000, 650);
  const items = [{ type: 'rent', listing: a, days: 10 }, { type: 'rent', listing: b, days: 30 }];
  const one = (await req(2, '/bundle/quote', { items: items.slice(0, 1) })).j; assert.equal(one.save, 0); assert.ok(one.next > 0, 'yana qo\'shsa qancha tejashi');
  const q = (await req(2, '/bundle/quote', { items })).j; assert.equal(q.n, 2);
  const prof = (id: number, days: number, nano: number) => { const x = svc.quote(2, id, days); return x.total - Math.ceil(nano * days / 1e9 * 10_000 * 1.02); }, p2 = [prof(a, 10, 1e7), prof(b, 30, 1e8)];
  assert.equal(q.save, Math.floor(p2[0] * .2) + Math.floor(p2[1] * .2)); assert.equal(q.total, q.old - q.save);
  const four = [...items, { type: 'rent', listing: c, days: 31 }, { type: 'stars', n: 500, target: '@tester' }], q4 = (await req(2, '/bundle/quote', { items: four })).j; assert.equal(q4.n, 4); assert.ok(q4.save > q.save * 1.9);
  assert.equal((await req(2, '/bundle', { items: four, total: q4.total - 1 })).c, 409, 'narx boshqa'); assert.equal(bal(2), 500_000);
  const r = await req(2, '/bundle', { items: four, total: q4.total }); assert.equal(r.c, 200, JSON.stringify(r.j)); assert.ok(r.j.items.every((x: any) => x.ok), JSON.stringify(r.j)); assert.equal(bal(2), 500_000 - q4.total);
  for (const x of svc.all<any>('SELECT * FROM rentals')) { const nano = x.listing_id === a ? 1e7 : x.listing_id === b ? 1e8 : 5e7; assert.ok(x.rent >= nano * x.days / 1e9 * 10_000, 'tannarxdan past emas'); assert.equal(x.total, x.rent + x.fee); }
  assert.ok(svc.get<any>('SELECT price FROM orders').price > 100_000); assert.equal(st.bought.length, 1); assert.match(st.told.at(-1)!, /To'plam/);
  // to'plamdan keyin oddiy xarid yana oddiy narxda
  svc.run("UPDATE listings SET status='active' WHERE id=?", a); const plain = svc.quote(2, a, 5).total; assert.equal((svc.rent(2, a, 5) as any).total, plain);
});
test("to'plamda bittasi bo'lmasa faqat o'shaning puli qaytadi", async () => {
  const { svc, st, add, req, bal } = boot(), a = add(100_000_000, 1300); st.fail = true;
  const items = [{ type: 'rent', listing: a, days: 10 }, { type: 'stars', n: 100, target: '@tester' }], q = (await req(2, '/bundle/quote', { items })).j;
  const r = (await req(2, '/bundle', { items, total: q.total })).j; assert.deepEqual(r.items.map((x: any) => x.ok), [true, false]);
  assert.equal(bal(2), 500_000 - q.items[0].now); assert.equal(svc.get<any>('SELECT total FROM rentals').total, q.items[0].now);
  svc.cancelRental(svc.get<any>('SELECT id FROM rentals').id, 'admin'); assert.equal(bal(2), 500_000, 'bekor bo\'lsa aynan to\'langani qaytadi');
});
test("to'plam: noto'g'ri qabul qiluvchi, band e'lon, bitta narsa, o'chirilgan holatda pul yechilmaydi", async () => {
  const { svc, put, add, req, bal } = boot(), a = add(100_000_000, 1300), b = add(110_000_000, 1500), it = { type: 'rent', listing: a, days: 3 };
  const go = (items: any[], total = 1e9) => req(2, '/bundle', { items, total });
  assert.equal((await go([it, { type: 'stars', n: 100, target: '@yoqodam' }])).c, 400); assert.equal((await go([it])).c, 400); assert.equal((await go([it, it])).c, 400); assert.equal((await go([it, { type: 'x' }])).c, 400);
  assert.equal((await go([it, { type: 'stars', n: 5, target: '@tester' }])).c, 409); assert.equal((await go([it, { type: 'rent', listing: b, days: 3 }], 0)).c, 409);
  svc.run("UPDATE listings SET status='rented' WHERE id=?", b); assert.equal((await go([it, { type: 'rent', listing: b, days: 3 }])).c, 409);
  const q = (await req(2, '/bundle/quote', { items: [it, { type: 'rent', listing: b, days: 3 }] })).j; assert.ok(q.items[1].err); assert.equal(q.save, 0);
  svc.adjustBalance(2, -499_900, 't'); assert.equal((await go([it, { type: 'stars', n: 100, target: '@tester' }])).c, 402); assert.equal(bal(2), 100); assert.equal(svc.all('SELECT 1 FROM rentals').length + svc.all('SELECT 1 FROM orders').length, 0);
  put('bundle_on', 0); assert.equal((await go([it, { type: 'stars', n: 100, target: '@tester' }])).c, 503);
});
test("birinchi xarid: to'plamdagi hamma gift 31 kungacha; Pro 2% ustamali Stars oladi (tannarxdan qimmat bo'lsa yetarli)", async () => {
  const { svc, add, req } = boot(), a = add(10_000_000, 130), b = add(20_000_000, 260), items = [a, b].map(listing => ({ type: 'rent', listing, days: 31 }));
  const q = (await req(2, '/bundle/quote', { items })).j, r = (await req(2, '/bundle', { items, total: q.total })).j; assert.ok(r.items.every((x: any) => x.ok), JSON.stringify(r)); assert.equal(svc.all('SELECT 1 FROM rentals WHERE days=31').length, 2);
  assert.equal((await req(3, '/fragment/order', { kind: 'stars', n: 500, target: '@tester' })).c, 200);
  assert.equal(svc.user(3)!.balance, 500_000 - 102_000);
});
test("bir vaqtda ikki marta bosilsa to'plam bir marta olinadi", async () => {
  const { svc, add, req, bal } = boot(), items = [add(10_000_000, 130), add(20_000_000, 260)].map(listing => ({ type: 'rent', listing, days: 5 })), q = (await req(2, '/bundle/quote', { items })).j;
  const r = await Promise.all([1, 2].map(() => req(2, '/bundle', { items, total: q.total }))); assert.deepEqual(r.map(x => x.c).sort(), [200, 409]); assert.equal(bal(2), 500_000 - q.total); assert.equal(svc.all('SELECT 1 FROM rentals').length, 2);
});
