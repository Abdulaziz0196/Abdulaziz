'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { verifyInitData, createApi } = require('../src/api');
const { open } = require('../src/db');
const { Core } = require('../src/core');
const TOKEN = '123:ABC';

function sign(user, extra = {}, token = TOKEN) {
  const p = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user), ...extra };
  const check = Object.entries(p).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  p.hash = crypto.createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams(p).toString();
}

test('initData tekshiruvi: to\'g\'ri, soxta token, buzilgan, eskirgan', () => {
  const u = { id: 5, username: 'x' };
  assert.equal(verifyInitData(sign(u), TOKEN).id, 5);
  assert.equal(verifyInitData(sign(u, {}, 'boshqa:token'), TOKEN), null);
  assert.equal(verifyInitData(sign(u).replace('%22id%22%3A5', '%22id%22%3A6'), TOKEN), null);
  assert.equal(verifyInitData(sign(u), TOKEN, 86400, Math.floor(Date.now() / 1000) + 90000), null);
  assert.equal(verifyInitData('', TOKEN), null);
});

test('API: me, sinov, balans yetmaydi, humo to\'ldirish, xarid', async () => {
  const mz = { async upsert(n) { return `https://sub.test/${n}`; }, async remove() {} };
  const core = new Core({ db: open(':memory:'), marzban: mz, defaultRate: 150 });
  const cfg = { botToken: TOKEN, botUsername: 'GegoVPN_bot', countries: ['DE'], support: '@s', pay: { humoCard: '9860 1', humoOwner: 'A' } };
  const api = createApi({ cfg, core });
  const srv = http.createServer((q, r) => api.handle(q, r).then((x) => x === false && (r.writeHead(404), r.end())));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const init = sign({ id: 5, username: 'x' }, { start_param: 'ref_7' });
  const call = async (p, body) => { const r = await fetch(base + '/api/' + p, { method: body ? 'POST' : 'GET', headers: { 'x-init-data': init, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return [r.status, await r.json()]; };

  assert.equal((await fetch(base + '/api/me')).status, 401);
  assert.match(await (await fetch(base + '/')).text(), /GegoVPN/);
  core.ensureUser(7, 'inv');
  let [s, me] = await call('me'); assert.equal(s, 200); assert.equal(me.trial_available, true);
  assert.equal(core.user(5).ref_by, 7);
  [s, me] = await call('trial', {}); assert.equal(s, 200); assert.equal(me.keys.length, 1);
  [s] = await call('trial', {}); assert.equal(s, 400);
  [s, me] = await call('buy', { months: 1, devices: 1 }); assert.equal(s, 402); assert.equal(me.need_rub, 99);
  [s, me] = await call('topup', { method: 'humo', amount: 30000 }); assert.equal(s, 200);
  core.matchHumo(me.amount);
  [s, me] = await call('buy', { months: 1, devices: 1 }); assert.equal(s, 200);
  assert.equal(core.user(7).balance, 1000);
  [s] = await call('buy', { months: 9, devices: 1 }); assert.equal(s, 500);
  [s] = await call('topup', { method: 'humo', amount: 5 }); assert.equal(s, 400);
  core.createPromo('BONUS', 7, 5);
  [s, me] = await call('promo', { code: 'bonus' }); assert.equal(s, 200); assert.equal(me.added, 7); assert.equal(me.history[0].kind, 'promo');
  [s, me] = await call('promo', { code: 'bonus' }); assert.equal(me.error, 'used');
  srv.closeAllConnections(); srv.close();
});

test('admin API: faqat ADMIN_IDS, stat, chek tasdiqlash, balans, kurs, qidiruv', async () => {
  const core = new Core({ db: open(':memory:'), marzban: {}, defaultRate: 150 });
  const sent = [];
  const tgApi = { async sendMessage(id, t) { sent.push([id, t]); } };
  const api = createApi({ cfg: { botToken: TOKEN, botUsername: 'b', countries: [], pay: {}, adminIds: [1] }, core, tgApi });
  const srv = http.createServer((q, r) => api.handle(q, r));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (who, op, body = {}) => { const r = await fetch(`${base}/api/admin/${op}`, { method: 'POST', headers: { 'x-init-data': sign({ id: who, username: 'u' + who }) }, body: JSON.stringify(body) }); return [r.status, await r.json().catch(() => null)]; };

  assert.match(await (await fetch(base + '/admin')).text(), /ADMIN/);
  assert.equal((await call(2, 'stats'))[0], 403);
  core.ensureUser(5, 'ali');
  const inv = core.createManualInvoice(5, 'RUB', 200); core.attachProof(inv.id, 'file1');
  let [s, j] = await call(1, 'stats'); assert.equal(s, 200); assert.equal(j.pending, 1); assert.equal(j.users, 1);
  [s, j] = await call(1, 'invoices'); assert.equal(j[0].username, 'ali');
  [s] = await call(1, 'invoice', { id: inv.id, action: 'ok' }); assert.equal(s, 200);
  [s] = await call(1, 'invoice', { id: inv.id, action: 'ok' }); assert.equal(s, 409);
  assert.equal(core.user(5).balance, 20000); assert.equal(sent[0][0], 5);
  [s, j] = await call(1, 'stats'); assert.equal(j.income30, 200);
  [s, j] = await call(1, 'credit', { id: 5, rub: -50 }); assert.equal(j.balance, 150);
  [s] = await call(1, 'credit', { id: 999, rub: 10 }); assert.equal(s, 400);
  [s, j] = await call(1, 'rate', { rate: 160 }); assert.equal(core.getRate(), 160);
  [s, j] = await call(1, 'users', { q: '@al' }); assert.equal(j.length, 1); assert.equal(j[0].id, 5);
  [s, j] = await call(1, 'users', { q: '5' }); assert.equal(j[0].username, 'ali');
  [s, j] = await call(1, 'promo_add', { code: 'gego50', rub: 50, uses: 3 }); assert.equal(j.code, 'GEGO50');
  [s] = await call(1, 'promo_add', { code: 'x', rub: 50, uses: 3 }); assert.equal(s, 400);
  [s, j] = await call(1, 'promos'); assert.deepEqual(j[0], { code: 'GEGO50', rub: 50, left: 3, used: 0 });
  assert.equal((await fetch(base + '/banner.jpg')).headers.get('content-type'), 'image/jpeg');
  [s, j] = await call(1, 'broadcast', { text: 'salom' }); assert.equal(j.count, 1);
  await new Promise((r) => setTimeout(r, 200)); assert.ok(sent.some(([, t]) => t === 'salom'));
  srv.closeAllConnections(); srv.close();
});
