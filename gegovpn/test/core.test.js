'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const P = require('../src/pricing');
const { open, openAsync } = require('../src/db');
// GEGO_DB=sqljs: xuddi shu testlar eski Node (hosting) uchun sql.js bazasida
const mkdb = () => (process.env.GEGO_DB === 'sqljs' ? openAsync(':memory:', { forceSqlJs: true }) : open(':memory:'));
const { Marzban } = require('../src/marzban');
const { Core, DAY } = require('../src/core');

function mockMarzban() {
  const users = new Map();
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c));
    req.on('end', () => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.url === '/api/admin/token') return send(200, { access_token: 't' });
      if (req.headers.authorization !== 'Bearer t') return send(401, {});
      const m = req.url.match(/^\/api\/user\/?(.*)$/);
      const name = m && decodeURIComponent(m[1]);
      if (req.method === 'PUT') { if (!users.has(name)) return send(404, {}); Object.assign(users.get(name), JSON.parse(body)); return send(200, users.get(name)); }
      if (req.method === 'POST') { const b = JSON.parse(body); users.set(b.username, { ...b, subscription_url: `/sub/${b.username}` }); return send(200, users.get(b.username)); }
      if (req.method === 'DELETE') { users.delete(name); return send(200, {}); }
      send(404, {});
    });
  });
  return new Promise((r) => srv.listen(0, () => r({ srv, users, url: `http://127.0.0.1:${srv.address().port}` })));
}
async function setup() {
  const m = await mockMarzban();
  let t = 1_700_000_000;
  const core = new Core({ db: await mkdb(), marzban: new Marzban({ url: m.url, user: 'a', pass: 'b' }), defaultRate: 150, clock: () => t });
  return { m, core, adv: (s) => (t += s) };
}

test('narxlar: 1oy 99, 2oy 83/oy, 3oy 75/oy, qurilma +50/oy', () => {
  assert.equal(P.priceRub(1, 1), 99);
  assert.equal(P.priceRub(2, 1), 166);
  assert.equal(P.priceRub(3, 1), 225);
  assert.equal(P.priceRub(1, 2), 149);
  assert.equal(P.priceRub(3, 3), 225 + 2 * 50 * 3);
  assert.throws(() => P.priceRub(1, 0));
  assert.throws(() => P.priceRub(5, 1));
});

test('3 kunlik sinov faqat bir marta', async () => {
  const { m, core } = await setup();
  core.ensureUser(1, 'a');
  const r = await core.startTrial(1);
  assert.ok(r.ok); assert.equal(r.sub.expire - 1_700_000_000, 3 * DAY);
  assert.equal(r.keys.length, 1); assert.match(r.keys[0].sub_url, /\/sub\/g1_1$/);
  assert.equal((await core.startTrial(1)).ok, false);
  m.srv.closeAllConnections(); m.srv.close();
});

test('sotib olish: balans yetmasa rad, yetsa yechiladi va muddat qo\'shiladi', async () => {
  const { m, core } = await setup();
  core.ensureUser(1, 'a');
  const no = await core.purchase(1, 1, 1);
  assert.equal(no.ok, false); assert.equal(no.reason, 'balance');
  core.credit(1, P.kop(800), 'test');
  const a = await core.purchase(1, 1, 2);            // 149 rub, 2 qurilma
  assert.ok(a.ok); assert.equal(core.user(1).balance, P.kop(800 - 149));
  assert.equal(core.keys(1).length, 2); assert.equal(m.users.size, 2);
  const b = await core.purchase(1, 2, 2);            // uzaytirish: muddat ustiga
  assert.equal(b.expire - a.expire, 60 * DAY);
  const c = await core.purchase(1, 1, 1);            // qurilma kamaysa ortiqcha kalit o'chadi
  assert.ok(c.ok); assert.equal(core.keys(1).length, 1); assert.equal(m.users.size, 1);
  m.srv.closeAllConnections(); m.srv.close();
});

test('referal: faqat birinchi to\'lovda 10 rubl, o\'zini o\'zi taklif qilib bo\'lmaydi', async () => {
  const { m, core } = await setup();
  core.ensureUser(10, 'inviter');
  core.ensureUser(11, 'friend', 10);
  core.ensureUser(12, 'self', 12);
  assert.equal(core.user(12).ref_by, null);
  core.credit(11, P.kop(1000), 't');
  const r1 = await core.purchase(11, 1, 1);
  assert.equal(r1.bonusTo, 10); assert.equal(core.user(10).balance, P.kop(10));
  const r2 = await core.purchase(11, 1, 1);
  assert.equal(r2.bonusTo, null); assert.equal(core.user(10).balance, P.kop(10));
  m.srv.closeAllConnections(); m.srv.close();
});

test('Marzban xato bersa pul qaytariladi', async () => {
  const { m, core } = await setup();
  core.ensureUser(1, 'a'); core.credit(1, P.kop(200), 't');
  m.srv.closeAllConnections(); m.srv.close();
  await assert.rejects(core.purchase(1, 1, 1));
  assert.equal(core.user(1).balance, P.kop(200)); assert.equal(core.user(1).paid_once, 0);
});

test('Humo avtomatik to\'lov: noyob summa, bir marta hisoblanadi, kurs bo\'yicha rublga o\'giriladi', async () => {
  const { m, core, adv } = await setup();
  core.ensureUser(1, 'a'); core.ensureUser(2, 'b');
  const i1 = core.createHumoInvoice(1, 30000); const i2 = core.createHumoInvoice(2, 30000);
  assert.notEqual(i1.amount, i2.amount);
  assert.ok(i1.amount > 30000 && i1.amount <= 30099);
  const r = core.matchHumo(i1.amount);
  assert.equal(r.inv.user_id, 1); assert.equal(core.user(1).balance, Math.floor(i1.amount * 100 / 150));
  assert.equal(core.matchHumo(i1.amount), null);            // ikkinchi marta hisoblanmaydi
  adv(31 * 60);
  assert.equal(core.matchHumo(i2.amount), null);            // muddati o'tgan
  assert.equal(core.user(2).balance, 0);
  m.srv.closeAllConnections(); m.srv.close();
});

test('qo\'lda to\'lov: RUB to\'g\'ridan-to\'g\'ri, UZS kurs bilan; rad etilsa pul tushmaydi', async () => {
  const { m, core } = await setup();
  core.ensureUser(1, 'a');
  const r = core.createManualInvoice(1, 'RUB', 300); core.settle(r.id, 'manual');
  assert.equal(core.user(1).balance, 30000);
  const u = core.createManualInvoice(1, 'UZS', 15000); core.settle(u.id, 'manual');
  assert.equal(core.user(1).balance, 30000 + 10000);
  const x = core.createManualInvoice(1, 'UZS', 99999); assert.ok(core.reject(x.id));
  assert.equal(core.settle(x.id), null);
  m.srv.closeAllConnections(); m.srv.close();
});

test('promokod: bir kishi bir marta, soni tugasa ishlamaydi', async () => {
  const { m, core } = await setup();
  core.ensureUser(1, 'a'); core.ensureUser(2, 'b');
  core.createPromo('gego50', 50, 1);
  assert.deepEqual(core.redeemPromo(1, 'GEGO50'), { ok: true, kop: 5000 });
  assert.equal(core.redeemPromo(1, 'gego50').reason, 'empty');
  core.createPromo('GEGO50', 50, 5);
  assert.equal(core.redeemPromo(1, 'gego50').reason, 'used');
  assert.equal(core.redeemPromo(2, 'gego50').ok, true);
  assert.equal(core.redeemPromo(2, 'yoq').reason, 'none');
  assert.equal(core.user(1).balance, 5000); assert.equal(core.promos()[0].used, 2);
  assert.throws(() => core.createPromo('a b', 10, 1));
  assert.equal(core.history(1)[0].reason, 'promo GEGO50');
  m.srv.closeAllConnections(); m.srv.close();
});

test('eslatma: tugashiga 1 kun qolganda bir marta', async () => {
  const { m, core, adv } = await setup();
  core.ensureUser(1, 'a'); await core.startTrial(1);
  assert.equal(core.dueReminders().length, 0);
  adv(2 * DAY + 3600);
  assert.equal(core.dueReminders().length, 1);
  assert.equal(core.dueReminders().length, 0);
  m.srv.closeAllConnections(); m.srv.close();
});
