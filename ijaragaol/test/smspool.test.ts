import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeSmspool } from '../server/smspool.ts';
import { buildApi } from '../server/api.ts';

const KEY = 'k'.repeat(32);
function rig() {
  const msgs: [number, string][] = [], al: string[] = [], svc = makeService(openDb(':memory:'), (u, t) => msgs.push([u, t]));
  for (const id of [5, 6]) { svc.upsertUser({ id, first_name: 'U' + id }); svc.adjustBalance(id, 50_000, 'x'); }
  svc.run("INSERT INTO settings(key,value) VALUES('smspool_key',?),('rate_USD','10000'),('sp_pct','100'),('sp_pct_pro','50')", KEY);
  const o = { t: Math.floor(Date.now() / 1000), bal: 5, mode: 'ok' as string, bought: new Map<string, any>(), orders: [] as any[], buys: [] as any[], cancelMode: 'ok', low: '0.20', noActive: false, svcCalls: 0, stock: 10 };
  const J = (b: any, s = 200) => Response.json(b, { status: s });
  const f = (async (u: string, i: any) => {
    const p = new URL(u).pathname, q = Object.fromEntries(new URLSearchParams(i.body)), h = i.headers;
    if (p === '/service/retrieve_all') { o.svcCalls++; return J([{ ID: 907, name: 'Telegram' }, { ID: 817, name: 'Not Listed / Other / Any' }, { ID: 1036, name: 'Yandex' }, { ID: 50, name: 'My Yandex Go' }, { ID: 51, name: 'Chumba Casino' }]); }
    if (p === '/request/success_rate') { assert.equal(h.Authorization, undefined); return J([{ country_id: 9, name: 'Indonesia', short_name: 'ID', price: '0.30', low_price: o.low, success_rate: 50, stock: o.stock }, { country_id: 44, name: 'Uzbekistan', short_name: 'UZ', price: '1.45', low_price: '0.61', stock: 5 }, { country_id: 50, name: 'Nostock', short_name: 'XX', price: '1', low_price: '1', stock: 0 }]); }
    if (h.Authorization !== `Bearer ${KEY}`) return J({ success: 0, message: 'Invalid API key', type: 'INVALID_KEY' }, 403);
    if (p === '/request/balance') return J({ balance: o.bal.toFixed(2) });
    if (p === '/purchase/sms') {
      const idem = h['Idempotency-Key']; o.buys.push({ ...q, idem });
      if (o.mode === 'down') return new Response('<html>', { status: 502 });
      if (o.mode === 'stock') return J({ success: 0, type: 'OUT_OF_STOCK', message: '<p>yoq</p>' }, 422);
      if (o.mode === 'poor') return J({ success: 0, type: 'BALANCE_ERROR', message: 'Insufficient' }, 422);
      if (!o.bought.has(idem)) { const n = o.orders.length + 1; o.orders.push({ order_code: 'O' + n, code: '0', full_code: '', status: 1 }); o.bought.set(idem, { success: 1, number: 62812000000 + n, cc: '62', phonenumber: String(812000000 + n), order_id: 'O' + n, expires_in: 1200, cost: '0.20' }); }
      if (o.mode === 'lost') { o.mode = 'ok'; throw new Error('timeout'); }
      return J(o.bought.get(idem));
    }
    if (p === '/request/active') return o.noActive ? J({}, 500) : J(o.orders.filter(x => x.status === 1 || x.status === 3));
    const x = o.orders.find(x => x.order_code === q.orderid); if (!x) return J({ success: 0, message: 'not found' }, 404);
    if (p === '/sms/check') return J(x.status === 3 ? { status: 3, sms: x.code, full_sms: x.full_code } : { status: x.status });
    if (p === '/sms/cancel') { if (o.cancelMode === 'early') return J({ success: 0, message: 'cannot be cancelled yet' }, 400); if (x.status === 3) return J({ success: 1, action: 'archived' }); x.status = 6; return J({ success: 1, action: 'refunded' }); }
    return J({}, 404);
  }) as unknown as typeof fetch;
  const sp = makeSmspool(svc, t => al.push(t), f, () => o.t);
  const bal = (u = 5) => svc.user(u)!.balance, st = (id: number) => svc.get<any>('SELECT status s FROM orders WHERE id=?', id).s;
  return { svc, sp, o, msgs, al, bal, st };
}

test("Raqam: narx tannarxdan past emas, Pro arzonroq, omborda yo'q davlat chiqmaydi", async () => {
  const { svc, sp } = rig(), i = await sp.info(5);
  assert.deepEqual(i.items.map(x => [x.name, x.price, x.pro]), [['Indoneziya', 4000, 3000], ["O'zbekiston", 12_200, 9200]]);
  svc.run('UPDATE users SET sub_until=? WHERE id=5', Math.floor(Date.now() / 1000) + 9999); assert.equal((await sp.info(5)).items[0].price, 3000);
  svc.run("UPDATE settings SET value='0' WHERE key IN ('sp_pct','sp_pct_pro')"); for (const u of [0.07, 0.201, 1.239]) assert.ok(sp.price(u, true) >= svc.donatCostSom(u, 'USD'));
});

test('Raqam: olindi, kod keldi, bir marta xabar va kod faqat egasiga', async () => {
  const { sp, o, msgs, bal, st, svc } = rig(), n = await sp.buy(5, 9, (await sp.info(5)).items[0].price);
  assert.equal(n.phone, '+62812000001'); assert.equal(n.state, 'wait'); assert.equal(bal(), 46_000); assert.ok(Number(o.buys[0].max_price) * 10_000 <= 4000); assert.equal(o.buys[0].max_price, '0.22');
  await sp.tick(); assert.equal(sp.status(5, n.id).state, 'wait'); assert.throws(() => sp.status(6, n.id), /topilmadi/); await assert.rejects(sp.stop(6, n.id), /topilmadi/);
  Object.assign(o.orders[0], { status: 3, code: '51234', full_code: 'Login code: 51234' }); await sp.tick(); await sp.tick();
  assert.equal(sp.status(5, n.id).code, '51234'); assert.equal(st(n.id), 'done'); assert.equal(bal(), 46_000); assert.equal(msgs.filter(m => m[1].includes('51234')).length, 1);
  await assert.rejects(sp.stop(5, n.id), /bekor qilib/); assert.equal(svc.get<any>('SELECT target t FROM orders WHERE id=?', n.id).t, '+62812000001'); assert.equal((await sp.admin()).stats.profit, 2000);
});

test("Raqam: javob yo'qolsa shu kalit bilan qayta so'raladi, ikkita olinmaydi", async () => {
  const { sp, o, bal } = rig(); await sp.info(5); o.mode = 'lost'; const n = await sp.buy(5, 9, 4000); assert.equal(n.state, 'buying'); await sp.tick();
  assert.equal(sp.status(5, n.id).state, 'wait'); assert.equal(o.orders.length, 1); assert.equal(o.buys[0].idem, o.buys[1].idem); assert.equal(bal(), 46_000);
});

test('Raqam: provayder uzoq ishlamasa, raqam yoki puli yetmasa pul bir marta qaytadi', async () => {
  const a = rig(); await a.sp.info(5); a.o.mode = 'down'; const n = await a.sp.buy(5, 9, 4000); a.o.t += 100; await a.sp.tick(); assert.equal(a.bal(), 46_000); a.o.t += 100; await a.sp.tick(); await a.sp.tick(); assert.equal(a.bal(), 50_000); assert.equal(a.st(n.id), 'refunded'); assert.equal(a.al.length, 1);
  const b = rig(); await b.sp.info(5); b.o.mode = 'stock'; await assert.rejects(b.sp.buy(5, 9, 4000), /topilmadi/); assert.equal(b.bal(), 50_000); assert.equal((await b.sp.info(5)).items[0].price, 6000, 'arzoni tugasa keyingi narx'); await assert.rejects(b.sp.buy(5, 9, 6000), /topilmadi/); assert.ok(!(await b.sp.info(5)).items.some(x => x.cid === 9));
  
});

test('Raqam: bekor qilish, erta bekor va vaqt tugashi', async () => {
  const { sp, o, bal, st } = rig(); await sp.info(5); let n = await sp.buy(5, 9, 4000); assert.equal((await sp.stop(5, n.id)).state, 'refunded'); await sp.stop(5, n.id); assert.equal(bal(), 50_000);
  n = await sp.buy(5, 9, 4000); o.cancelMode = 'early'; const c = await sp.stop(5, n.id); assert.equal(c.state, 'wait'); assert.ok(c.cancelling); assert.equal(bal(), 46_000); o.cancelMode = 'ok'; await sp.tick(); assert.equal(bal(), 50_000); assert.equal(o.orders[1].status, 6);
  n = await sp.buy(5, 9, 4000); o.t += 1235; await sp.tick(); await sp.tick(); assert.equal(st(n.id), 'refunded'); assert.equal(bal(), 50_000);
});

test("Raqam: bekor qilinayotganda kod kelib qolsa pul qaytmaydi, kod beriladi", async () => {
  const { sp, o, bal } = rig(); await sp.info(5); const n = await sp.buy(5, 9, 4000); Object.assign(o.orders[0], { status: 3, code: '77777' }); const r = await sp.stop(5, n.id); assert.equal(r.state, 'done'); assert.equal(r.code, '77777'); assert.equal(bal(), 46_000);
});

test("Raqam: SMSPool butunlay jim qolsa ham mijoz puli osilib qolmaydi; admin qaytarsa raqam ham bekor bo'ladi", async () => {
  const a = rig(); await a.sp.info(5); await a.sp.buy(5, 9, 4000); a.o.orders.length = 0; a.o.noActive = true; a.o.t += 1300; await a.sp.tick(); assert.equal(a.bal(), 46_000); a.o.t += 600; await a.sp.tick(); await a.sp.tick(); assert.equal(a.bal(), 50_000); assert.match(a.al[0], /noaniq/);
  const b = rig(); await b.sp.info(5); const n = await b.sp.buy(5, 9, 4000); b.svc.decideOrder(n.id, false); await b.sp.tick(); assert.equal(b.o.orders[0].status, 6); assert.equal(b.bal(), 50_000); assert.equal(b.sp.status(5, n.id).state, 'refunded');
});

test('Raqam: ikki marta bosish, kunlik limit, narx oshishi, balans yetmasligi', async () => {
  const { svc, sp, o, bal } = rig(); await sp.info(5); const r = await Promise.allSettled([sp.buy(5, 9, 4000), sp.buy(5, 9, 4000)]); assert.equal(r.filter(x => x.status === 'fulfilled').length, 1); assert.equal(o.orders.length, 1); assert.equal(bal(), 46_000);
  Object.assign(o.orders[0], { status: 3, code: '11111' }); await sp.tick(); await sp.buy(5, 9, 4000); Object.assign(o.orders[1], { status: 3, code: '22222' }); await sp.tick(); await assert.rejects(sp.buy(5, 9, 4000), /Bir kunda 2 ta/);
  await assert.rejects(sp.buy(6, 9, 3900), /Narx o'zgardi/); svc.adjustBalance(6, -49_000, 'x'); await assert.rejects(sp.buy(6, 9, 4000), /Balans yetmaydi/); assert.equal(o.orders.length, 2); assert.equal(bal(6), 1000);
  svc.run("INSERT INTO settings(key,value) VALUES('sp_on','0')"); await assert.rejects(sp.buy(6, 9, 4000), /o'chirilgan/);
});

test("Raqam: noto'g'ri kalit saqlanmaydi, kalit hech qayerda ko'rinmaydi, admin yo'li yopiq", async () => {
  const { svc, sp, al } = rig(); await assert.rejects(sp.setKey('z'.repeat(32)), /qabul qilmadi/); assert.equal(svc.textSetting('smspool_key'), KEY); assert.ok(!JSON.stringify([await sp.admin(), await sp.info(5), al]).includes(KEY));
  const u: any = undefined, app = buildApi(svc, '/nonexistent', u, u, u, u, u, u, u, u, u, u, u, u, u, u, sp); assert.ok([401, 403].includes((await app.inject('/api/admin/smspool')).statusCode)); assert.equal((await app.inject('/api/numbers')).statusCode, 401); await app.close();
});

test("Raqam: SMSPool'da pul yo'q bo'lsa navbatda turadi, to'ldirilsa raqam o'zi olinadi, istalgan payt chiqsa pul qaytadi", async () => {
  const { sp, o, al, msgs, bal, st } = rig(); o.bal = 0; const i = await sp.info(5); assert.ok(i.on); assert.ok(i.items[0].queue);
  const n = await sp.buy(5, 9, 4000), m = await sp.buy(6, 9, 4000); assert.equal(n.state, 'queue'); assert.equal(o.buys.length, 0); assert.equal(bal(), 46_000); assert.match(al[0], /to'ldiring/); await assert.rejects(sp.buy(5, 9, 4000), /ochiq raqam/);
  await sp.tick(); assert.equal(sp.status(5, n.id).state, 'queue'); assert.equal((await sp.admin()).queue.n, 2);
  assert.equal((await sp.stop(6, m.id)).state, 'refunded'); assert.equal(bal(6), 50_000); await sp.stop(6, m.id); assert.equal(bal(6), 50_000);
  o.bal = 5; o.t += 31; await Promise.all([sp.tick(), sp.tick()]); await sp.tick(); assert.equal(sp.status(5, n.id).phone, '+62812000001'); assert.equal(o.orders.length, 1); assert.equal(msgs.filter(x => x[1].includes('Navbatingiz keldi')).length, 1);
  Object.assign(o.orders[0], { status: 3, code: '51234' }); await sp.tick(); assert.equal(st(n.id), 'done'); assert.equal(bal(), 46_000);
});

test('Raqam: xarid paytida pul yetmasa navbatga tushadi va yangi kalit bilan olinadi; 12 soatda pul qaytadi', async () => {
  const { sp, o, bal, svc } = rig(); await sp.info(5); o.mode = 'poor'; const n = await sp.buy(5, 9, 4000); assert.equal(n.state, 'queue'); assert.equal(bal(), 46_000); assert.ok((await sp.info(6)).items[0].queue);
  o.t += 3600; o.mode = 'lost'; await sp.tick(); assert.notEqual(o.buys[0].idem, o.buys[1].idem); await sp.tick(); assert.equal(sp.status(5, n.id).state, 'wait'); assert.equal(o.orders.length, 1); await sp.stop(5, n.id); assert.equal(bal(), 50_000);
  o.bal = 0; o.t += 400; const m = await sp.buy(5, 9, 4000); assert.equal(m.state, 'queue'); o.t += 13 * 3600; await sp.tick(); await sp.tick(); assert.equal(sp.status(5, m.id).state, 'refunded'); assert.equal(bal(), 50_000);
  const k = await sp.buy(6, 9, 4000); svc.decideOrder(k.id, false); o.bal = 5; o.t += 60; await sp.tick(); assert.equal(sp.status(6, k.id).state, 'refunded'); assert.equal(bal(6), 50_000); assert.equal(o.orders.length, 1);
});

test("Raqam: boshqa ilova o'z xizmati bilan olinadi, xabarda ilova nomi, noma'lum ilova rad", async () => {
  const { sp, o, msgs, svc } = rig(), i = await sp.info(5, 457); assert.equal(i.app, 457); assert.ok(i.apps.length >= 15); const n = await sp.buy(5, 9, 4000, 457); assert.equal(o.buys[0].service, '457'); assert.equal(n.app.name, 'Instagram');
  Object.assign(o.orders[0], { status: 3, code: 'G-123456' }); await sp.tick(); assert.match(msgs.map(m => m[1]).join(), /Instagram kodingiz: 123456/); assert.match(svc.get<any>('SELECT title t FROM orders WHERE id=?', n.id).t, /^Raqam: Instagram/);
  await assert.rejects(sp.info(5, 818), /ilova/); await assert.rejects(sp.buy(5, 9, 4000, 1), /ilova/);
});

test('Raqam: barcha ilovalar qidiriladi, ro\'yxatda yo\'g\'iga «Boshqa ilova», qimor saytlari yo\'q', async () => {
  const { sp, o, svc, st } = rig(), a = await sp.apps();
  assert.equal(a.total, 17); assert.equal(a.any!.name, 'Boshqa ilova');
  assert.deepEqual((await sp.apps('yandex')).items.map(x => x.id), [1036, 50]); assert.equal((await sp.apps('casino')).items.length, 0); assert.equal(o.svcCalls, 1);
  const i = await sp.info(5, 1036); assert.equal(i.apps[0].name, 'Yandex'); assert.ok(i.items.length > 0);
  const it = i.items.find(x => x.cid === 9)!, n = await sp.buy(5, 9, it.price, 1036); assert.equal(n.app.name, 'Yandex'); assert.equal(o.buys[0].service, '1036'); assert.equal(st(n.id), 'pending');
  assert.equal(svc.get<any>('SELECT title t FROM orders WHERE id=?', n.id)?.t.includes('Yandex'), true);
  await assert.rejects(sp.info(6, 51), /yo'q/); await assert.rejects(sp.buy(6, 9, 99999, 51), /yo'q/);
});

test("Raqam: «Ishonchli» faqat o'zimizning natijadan, Telegram kodi bilan qo'llanma ketadi", async () => {
  const { sp, o, svc, msgs } = rig(), n = await sp.buy(5, 9, 4000), good = async () => (await sp.info(6)).items.find(x => x.cid === 9)!.good;
  Object.assign(o.orders[0], { status: 3, code: '12345' }); await sp.tick(); assert.equal(sp.status(5, n.id).state, 'done'); assert.match(msgs.map(m => m[1]).join(), /@SpamBot/);
  assert.equal(await good(), false, 'bitta natija kam'); assert.equal((await sp.info(6)).items.find(x => x.cid === 9)!.stock, 10);
  const add = (id: number, state: string) => svc.run('INSERT INTO sms_num(order_id,user_id,cid,cc,name,cost,max,idem,sp,state,created_at,exp) VALUES(?,7,9,?,?,1,1,?,?,?,1,1)', id, 'ID', 'I', 'x' + id, 's' + id, state);
  for (let i = 0; i < 4; i++) add(900 + i, i < 2 ? 'done' : 'refunded'); assert.equal(await good(), true, '3/5');
  add(910, 'refunded'); assert.equal(await good(), false, '3/6');
});

test('Raqam arzonlashsa: egaga darhol, mijozlarga har tushganda (kunlik chegara bilan), kunduzi, balans yetsa', async () => {
  const { sp, o, svc, msgs, al } = rig(), day = Math.floor(o.t / 86_400) * 86_400 + 86_400; o.t = day + 7 * 3600; // Toshkent 12:00
  const users = () => msgs.filter(m => /arzonlashdi/.test(m[1])).length, hot = () => al.filter(x => /arzonlashdi/.test(x)).length;
  assert.equal(await sp.deals(0), 0); assert.equal(al.length, 0, '0.20$ arzon emas');
  o.low = '0.05'; o.bal = 0.1; assert.equal(await sp.deals(0), 0); assert.equal(hot(), 0, "omborda 10 ta: kam"); o.stock = 500;
  assert.equal(await sp.deals(0), 0); assert.equal(hot(), 1); assert.match(al.join(), /1000 so'm, Pro 800/); assert.match(al.join(), /balansi 0.1\$/);
  o.bal = 5; assert.equal(await sp.deals(0), 2); assert.equal(users(), 2); assert.equal(await sp.deals(0), 0); assert.equal(hot(), 1, 'takrorlanmaydi');
  assert.match(msgs.map(m => m[1]).join(), /Indoneziya: 1000 so'm\n500 ta bor/); o.t += 5400; o.low = '0.20'; await sp.deals(0); assert.match(al.at(-1)!, /tugadi\n.*arzon narx 1 soat 30 daqiqa turdi/); o.low = '0.05'; assert.equal(await sp.deals(0), 2, 'qaytib tushdi: yana yozadi'); o.t += 600; o.low = '0.04'; assert.equal(await sp.deals(0), 2, 'yana arzonlashdi: darhol'); o.t += 1800; assert.equal(await sp.deals(0), 0, "o'zgarmadi");
  for (let i = 0; i < 40; i++) { o.t += 180; o.low = '0.05'; await sp.deals(0); o.low = '0.04'; assert.equal(await sp.deals(0), 2, `cheksiz: ${i}`); }
  svc.run("INSERT INTO settings(key,value) VALUES('sp_deal_max','3')"); o.low = '0.02'; assert.equal(await sp.deals(0), 0, 'kunlik chegara'); o.low = '0.05'; await sp.deals(0); assert.equal(hot(), 2);
  o.t = day + 86_400 + 20 * 3600; assert.equal(await sp.deals(0), 0, 'tushmagan bo\'lsa kechasi yozmaydi'); o.t += 9 * 3600; assert.equal(await sp.deals(0), 2);
  assert.equal(await sp.deals(0), 0); o.t += 86_400; assert.equal(await sp.deals(0), 2, 'arzon turgan har kuni yozadi'); assert.equal(hot(), 2, 'egaga takrorlanmaydi');
  o.t += 14 * 3600; o.low = '0.02'; assert.equal(await sp.deals(0), 2, 'kechasi ham tushsa darhol');
  svc.run("INSERT INTO settings(key,value) VALUES('sp_deal','0')"); o.t += 200_000; assert.equal(await sp.deals(0), 0);
});
