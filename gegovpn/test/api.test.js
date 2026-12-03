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
  srv.closeAllConnections(); srv.close();
});
