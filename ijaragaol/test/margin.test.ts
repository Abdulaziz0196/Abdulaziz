import test from 'node:test'; import assert from 'node:assert/strict';
import { config } from '../server/config.ts'; import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeMarketapp } from '../server/marketapp.ts'; import { makeMarketSync } from '../server/marketsync.ts'; import { makeMargin } from '../server/margin.ts';
const rig = () => {
  config.adminIds = [1]; let rate = 10000; const svc = makeService(openDb(':memory:'), () => {}); for (const id of [1, 2, 3, 4]) { svc.upsertUser({ id, first_name: 'U' + id }); svc.adjustBalance(id, 5_000_000, 't'); }
  svc.run('UPDATE users SET sub_until=? WHERE id=3', Math.floor(Date.now() / 1000) + 9e6);
  const set = (k: string, v: any) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const it = { nft_address: 'EQa', nft_name: 'Gift a', owner: 'x', attributes: [], min_duration: 86400, max_duration: 30 * 86400, price_per_day: '1000000000' };
  const f = (async (u: string) => Response.json({ cursor: null, items: String(u).includes('gifts') ? [it] : [] })) as any;
  const sync = makeMarketSync(svc, makeMarketapp('tok', f), () => {}, { rate: async () => rate });
  return { svc, set, sync, rate: (v: number) => { rate = v; }, L: () => svc.get<any>("SELECT * FROM listings WHERE title='Gift a'")! };
};
test("Marketapp: chegirma ham, Pro ham, kurs sakrashi ham narxni tannarxdan tushirmaydi", async () => {
  const x = rig(); x.set('marketapp_markup', 35); x.set('marketapp_gas_som', 1000); await x.sync.sync(); const id = x.L().id, cost = (d: number, r = 10000) => (d + .06) * r; assert.equal(x.svc.gasTon(), .06, '0.1 ketadi, 0.04 qaytadi');
  assert.equal(x.L().price_per_day, 13500); assert.equal(x.svc.quote(2, id, 7).rent, 13500 * 7 + 1350);
  x.svc.setDiscount(id, 60); assert.equal(x.L().price_per_day, 10200); await x.sync.sync(); assert.equal(x.L().price_per_day, 10200);
  for (const u of [2, 3]) for (const d of [1, 7, 30]) { try { assert.ok(x.svc.quote(u, id, d).rent >= cost(d) * 1.02, `${u}/${d}`); } catch (e) { if (!/Muddat/.test(String(e))) throw e; } }
  x.svc.run("UPDATE listings SET status='rented' WHERE id=?", id); x.rate(16000); await x.sync.sync(); assert.equal(x.L().price_per_day, 10200, 'ijaradagi e\'longa tegilmaydi'); assert.ok(x.svc.quote(2, id, 7).rent >= cost(7, 16000) * 1.02, 'uzaytirish yangi kursda');
});
test("TON ketgan bo'lishi mumkin ijara o'zi pul qaytarmaydi; referal bonusi foydaning yarmidan oshmaydi", async () => {
  const x = rig(); await x.sync.sync(); const id = x.L().id; x.svc.run('UPDATE users SET referrer_id=4 WHERE id=3'); const r = x.svc.rent(3, id, 7), old = Math.floor(Date.now() / 1000) + 400 * 86400;
  x.set(`ma_try_${r.id}`, 1); x.svc.sweep(old); assert.equal(x.svc.get<any>('SELECT status s FROM rentals WHERE id=?', r.id).s, 'pending');
  x.set(`ma_cost_${r.id}`, r.total - 600); const b = x.svc.user(4)!.balance; x.svc.confirmDelivered(r.id, 'admin'); assert.equal(x.svc.user(4)!.balance - b, 300);
});
test("Foyda tekshiruvi: minus savdo va arzon paket ko'rinadi, VPN kirmaydi", async () => {
  const x = rig(); x.set('rate_USD', 12200); x.svc.run("INSERT INTO donat_packs(game,title,price,price_pro,cost,cur) VALUES('pubgm','60 UC',11000,9000,0.85,'USD')");
  const o = x.svc.createDirectOrder(2, '50 Stars', 9700, '@a'); x.svc.decideOrder(o.id, true); x.set(`ocost_${o.id}`, 10300); const v = x.svc.createDirectOrder(2, 'VPN: 30 kun', 20000, 'x'); x.svc.decideOrder(v.id, true);
  const r = await makeMargin(x.svc)(); assert.equal(r.minus.length, 1); assert.equal(r.days30.cats.length, 1); assert.equal(r.days30.cats[0].profit, -600); assert.equal(r.rows.find(z => z.name.startsWith('Donat'))!.st, 'warn'); assert.ok(r.tips.some(t => /tannarxdan arzon/.test(t.text)));
  const p = x.svc.get<any>('SELECT id FROM donat_packs').id; x.svc.run('UPDATE donat_packs SET price=10500'); const c = x.svc.donatCatalog(false, 4).find((g: any) => g.slug === 'pubgm')!.packs.find((q: any) => q.id === p)!; assert.equal(c.price, 10400, 'birinchi chegirma tannarxda to\'xtaydi');
  const pk = () => x.svc.get<any>('SELECT * FROM donat_packs WHERE id=?', p); assert.deepEqual(x.svc.donatBoth(pk()), { full: 10500, pro: 10400 }, 'Pro narxi 9 000 yozilgan, tannarxida sotiladi');
  x.set('rate_USD', 14000); assert.equal(x.svc.donatPrice(pk()), 11900, "dollar ko'tarilsa narx tannarxdan tushmaydi"); assert.equal(x.svc.donatCatalog(true).find((g: any) => g.slug === 'pubgm')!.packs.find((q: any) => q.id === p)!.price, 10500, 'admin o\'zi yozganini ko\'radi');
});
