import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeAdSell } from '../server/adsell.ts'; import { buildApi } from '../server/api.ts'; import { config } from '../server/config.ts'; import { signInitData } from '../server/auth.ts';
const DAY = 86400, NOON = Math.floor(Date.now() / DAY) * DAY + 7 * 3600; // Toshkentda 12:00
function boot(send?: (u: number, a: any) => Promise<boolean>) {
  config.botToken ||= '1:T'; if (!config.adminIds.includes(1000)) config.adminIds.push(1000);
  const msgs: [number, string][] = [], got: number[] = [], st = { t: NOON }, svc = makeService(openDb(':memory:'), (u, t) => msgs.push([u, t]));
  for (let id = 1; id <= 12; id++) { svc.upsertUser({ id, first_name: 'U' + id }); svc.run('UPDATE users SET app_seen=? WHERE id=?', id > 10 ? 0 : id === 10 ? NOON - 40 * DAY : NOON - id, id); } // 11, 12: faqat /start bosgan; 10: 40 kun oldin
  svc.upsertUser({ id: 1000, first_name: 'Ega' }); svc.run('UPDATE users SET app_seen=? WHERE id=1000', NOON); svc.adjustBalance(1, 100_000, 't');
  const shown: any[] = [], ads = makeAdSell(svc, send ?? (async u => { got.push(u); return u !== 5; }), { clock: () => st.t, gapMs: 0, admin: a => shown.push(a) });
  const img = async () => '/uploads/aa.jpg', wait = () => new Promise(r => setTimeout(r, 40));
  return { svc, ads, msgs, got, st, shown, img, wait, bal: () => svc.user(1)!.balance };
}
const B = { kind: 'bot', text: 'Yangi kanalimizga kiring', link: '@kanalim', price: 400 };
test("botda reklama: faqat ilovani ochgan odamlarga, ruxsatdan keyin; yetmagani uchun pul qaytadi, bosganlar sanaladi", async () => {
  const { svc, ads, msgs, got, st, shown, img, wait, bal } = boot();
  assert.deepEqual(ads.info(1).bot, { unit: 50, n: 8 }, "/start bosgan, 30 kundan eski, admin va o'zi kirmaydi");
  await assert.rejects(ads.order(1, { ...B, price: 399 }, img), /Narx/); await assert.rejects(ads.order(1, { ...B, link: 'http://x.uz' }, img), /Havola/); await assert.rejects(ads.order(1, { ...B, link: 'javascript:alert(1)' }, img), /Havola/); await assert.rejects(ads.order(2, B, img), /Balans/);
  const { id } = await ads.order(1, B, img); assert.equal(bal(), 99_600); assert.equal(shown.length, 1); ads.tick(); await wait(); assert.equal(got.length, 0, 'ruxsatsiz ketmaydi');
  const oid = svc.get<any>('SELECT order_id o FROM ad_orders').o; assert.throws(() => svc.decideOrder(oid, true), /Reklama/); assert.throws(() => svc.decideOrder(oid, false), /Reklama/);
  ads.decide(id, true); assert.throws(() => ads.decide(id, false), /hal qilingan/); st.t = NOON - 6 * 3600; ads.tick(); await wait(); assert.equal(got.length, 0, 'kechasi ketmaydi');
  st.t = NOON; ads.tick(); ads.tick(); await wait(); assert.deepEqual(got.sort(), [2, 3, 4, 5, 6, 7, 8, 9]); assert.equal(bal(), 100_000 - 7 * 50, '1 kishiga yetmadi: 50 qaytdi');
  assert.deepEqual(svc.get<any>('SELECT price, status FROM orders WHERE id=?', oid), Object.assign(Object.create(null), { price: 350, status: 'done' })); const deal = svc.deals(0).find(x => x.cat === 'Reklama')!; assert.equal(deal.profit, 350);
  const l = ads.link(id, 2).split('/'); assert.equal(ads.visit(id, 2, l[4]), 'https://t.me/kanalim'); ads.visit(id, 2, l[4]); assert.equal(ads.visit(id, 3, l[4]), null, 'soxta imzo'); assert.equal(ads.info(1).mine[0].clicks, 1);
  st.t += DAY + 5; ads.tick(); ads.tick(); assert.equal(msgs.filter(m => /natijasi: 7 odam ko'rdi, 1 odam bosdi/.test(m[1])).length, 1);
});
test("rad etilsa yoki 3 kun ko'rilmasa pul to'liq qaytadi; hech kimga yetmasa ham", async () => {
  const { ads, st, img, bal, wait } = boot(async () => false);
  ads.decide((await ads.order(1, B, img)).id, false); assert.equal(bal(), 100_000); await ads.order(1, B, img); st.t += 3 * DAY + 60; ads.tick(); assert.equal(bal(), 100_000);
  st.t = NOON; ads.decide((await ads.order(1, B, img)).id, true); ads.tick(); await wait(); assert.equal(bal(), 100_000); assert.equal(ads.info(1).mine[0].status, 'done');
});
test("kuniga 1 ta reklama; server o'chib yongandan keyin davom etadi va hech kimga ikki marta bormaydi", async () => {
  const { svc, ads, got, st, img, wait } = boot(); const a = (await ads.order(1, B, img)).id, b = (await ads.order(1, B, img)).id; await assert.rejects(ads.order(1, B, img), /navbatda/); ads.decide(a, true); ads.decide(b, true);
  ads.tick(); await wait(); ads.tick(); await wait(); assert.equal(got.length, 8); st.t += DAY; ads.tick(); await wait(); assert.equal(got.length, 16);
  svc.run("UPDATE ad_orders SET status='running' WHERE id=?", b); svc.run('UPDATE orders SET status=\'pending\''); svc.run('UPDATE ad_seen SET ok=0 WHERE ad_id=? AND user_id IN (2,3)', b); got.length = 0;
  const again = makeAdSell(svc, async u => { got.push(u); return true; }, { clock: () => st.t, gapMs: 0 }); again.tick(); await wait(); assert.deepEqual(got.sort(), [2, 3]);
});
test("banner: ruxsatdan keyin chiqadi, ko'pi bilan 2 ta, muddati tugagach yo'qoladi; ilova orqali buyurtma va bosish", async () => {
  const { svc, ads, st, img, bal } = boot(), N = { kind: 'banner', text: 'Kanalim', sub: 'Kiring', link: 'https://sayt.uz/a', days: 3, price: 45_000 };
  svc.adjustBalance(1, 200_000, 't'); await assert.rejects(ads.order(1, { ...N, days: 15 }, img), /14/); const ids: number[] = []; for (let i = 0; i < 3; i++) { const { id } = await ads.order(1, N, img); ids.push(id); ads.decide(id, true); ads.tick(); }
  assert.equal(bal(), 300_000 - 135_000); assert.equal(ads.banners(2).length, 2); assert.equal(ads.banners(2)[0].title, 'Kanalim'); ads.banners(3); assert.equal(ads.click(ids[0], 2), 'https://sayt.uz/a'); assert.equal(ads.click(ids[2], 2), null, 'hali chiqmagan');
  assert.deepEqual([ads.info(1).mine.at(-1)!.reached, ads.info(1).mine.at(-1)!.clicks], [2, 1]); st.t += 3 * DAY + 1; ads.tick(); assert.deepEqual(ads.banners(2).map(x => x.ad), [ids[2]]); assert.equal(bal(), 165_000);
  const app = buildApi(svc, '/nonexistent', undefined, undefined, null, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, ads);
  const h = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' }, config.botToken) }), r = await app.inject({ url: '/api/banners', headers: h(2) }); assert.equal(r.json()[0].ad, ids[2]); assert.equal(r.json()[0].link, undefined);
  assert.equal((await app.inject({ url: `/r/${ids[2]}/2/xxxx` })).statusCode, 404); const go = await app.inject({ url: ads.link(ids[2], 2) }); assert.equal(go.statusCode, 302); assert.equal(go.headers.location, 'https://sayt.uz/a');
  assert.equal((await app.inject({ method: 'POST', url: '/api/adsell', headers: h(1), payload: { ...N, price: 1 } })).statusCode, 409); assert.equal((await app.inject({ method: 'POST', url: `/api/admin/adsell/${ids[2]}`, headers: h(2), payload: { ok: false } })).statusCode, 401);
});
