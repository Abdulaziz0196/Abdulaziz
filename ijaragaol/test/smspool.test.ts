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
  svc.run("INSERT INTO settings(key,value) VALUES('smspool_key',?),('rate_USD','10000')", KEY);
  const o = { t: Math.floor(Date.now() / 1000), bal: 5, mode: 'ok' as string, bought: new Map<string, any>(), orders: [] as any[], buys: [] as any[], cancelMode: 'ok', low: '0.20', noActive: false };
  const J = (b: any, s = 200) => Response.json(b, { status: s });
  const f = (async (u: string, i: any) => {
    const p = new URL(u).pathname, q = Object.fromEntries(new URLSearchParams(i.body)), h = i.headers;
    if (p === '/request/success_rate') { assert.equal(h.Authorization, undefined); return J([{ country_id: 9, name: 'Indonesia', short_name: 'ID', price: '0.30', low_price: o.low, success_rate: 50, stock: 10 }, { country_id: 44, name: 'Uzbekistan', short_name: 'UZ', price: '1.45', low_price: '0.61', stock: 5 }, { country_id: 50, name: 'Nostock', short_name: 'XX', price: '1', low_price: '1', stock: 0 }]); }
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
  assert.deepEqual(i.items.map(x => [x.name, x.price, x.pro]), [['Indoneziya', 4000, 3000], ["O'zbekiston", 8600, 7700]]);
  svc.run('UPDATE users SET sub_until=? WHERE id=5', Math.floor(Date.now() / 1000) + 9999); assert.equal((await sp.info(5)).items[0].price, 3000);
  svc.run("INSERT INTO settings(key,value) VALUES('sp_pct','0'),('sp_min','0'),('sp_pct_pro','0'),('sp_min_pro','0')"); for (const u of [0.07, 0.201, 1.239]) assert.ok(sp.price(u, true) >= svc.donatCostSom(u, 'USD'));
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
  const b = rig(); await b.sp.info(5); b.o.mode = 'stock'; await assert.rejects(b.sp.buy(5, 9, 4000), /topilmadi/); assert.equal(b.bal(), 50_000); assert.equal((await b.sp.info(5)).items[0].price, 5000, 'arzoni tugasa keyingi narx'); await assert.rejects(b.sp.buy(5, 9, 5000), /topilmadi/); assert.ok(!(await b.sp.info(5)).items.some(x => x.cid === 9));
  const c = rig(); c.svc.run("INSERT INTO settings(key,value) VALUES('sp_manual','0')"); await c.sp.info(5); c.o.mode = 'poor'; await assert.rejects(c.sp.buy(5, 9, 4000)); assert.equal(c.bal(), 50_000); assert.match(c.al[0], /balansida pul tugadi/); assert.equal((await c.sp.info(5)).items.length, 0);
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

test("Raqam: SMSPool'da pul yo'q bo'lsa buyurtma adminga boradi, raqam va kodni admin beradi", async () => {
  const { svc, sp, o, al, msgs, bal, st } = rig(); o.bal = 0; const i = await sp.info(5); assert.ok(i.on); assert.ok(i.items[0].hand); const hook: any[] = []; svc.hooks.order = (x: any) => { hook.push(x); };
  const n = await sp.buy(5, 9, 4000); assert.equal(n.state, 'manual'); assert.equal(o.buys.length, 0); assert.equal(bal(), 46_000); assert.equal(hook.length, 1); assert.match(al[0], /o'zingiz berasiz/);
  await assert.rejects(sp.stop(5, n.id), /admin/); await assert.rejects(sp.buy(5, 9, 4000), /ochiq raqam/); await sp.tick(); assert.throws(() => sp.give(n.id, { code: '12345' }), /Avval raqam/); assert.throws(() => sp.give(n.id, { phone: '12' }), /noto'g'ri/);
  sp.give(n.id, { phone: '+998 90 123-45-67' }); assert.equal(sp.status(5, n.id).phone, '+998901234567'); assert.match(msgs.at(-1)![1], /998901234567/); sp.give(n.id, { code: '123 45' }); assert.equal(sp.status(5, n.id).code, '12345'); assert.equal(st(n.id), 'done'); assert.throws(() => sp.give(n.id, { code: '99999' }), /yopilgan/); assert.equal(bal(), 46_000);
  const a = await sp.buy(5, 9, 4000); svc.decideOrder(a.id, false); assert.equal(sp.status(5, a.id).state, 'refunded'); assert.equal(bal(), 46_000); const b = await sp.buy(5, 9, 4000); svc.decideOrder(b.id, true); assert.equal(sp.status(5, b.id).state, 'done'); assert.equal(bal(), 42_000);
});

test("Raqam: xarid paytida pul yetmay qolsa ham buyurtma yo'qolmaydi, adminga o'tadi", async () => {
  const { sp, o, bal } = rig(); await sp.info(5); o.mode = 'poor'; const n = await sp.buy(5, 9, 4000); assert.equal(n.state, 'manual'); assert.equal(bal(), 46_000); assert.ok((await sp.info(6)).items[0].hand);
});
