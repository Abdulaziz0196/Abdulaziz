const test = require('node:test'), assert = require('node:assert');
const crypto = require('node:crypto');
const md5 = s => crypto.createHash('md5').update(s).digest('hex');
process.env.GATEWAY = 'click'; process.env.CLICK_SERVICE_ID = '12345'; process.env.CLICK_MERCHANT_ID = '67890';
process.env.CLICK_SECRET_KEY = 'test_secret'; process.env.BASE_URL = 'https://example.test'; process.env.TEST_PHONES = '+998901234567';
const { open } = require('../src/db');
const make = require('../src/service');
const { createServer } = require('../src/server');

async function setup(t0) {
  const db = open(':memory:'), svc = make(db), srv = createServer(db, svc);
  await new Promise(r => srv.listen(0, r)); t0.after(() => { srv.closeAllConnections(); srv.close(); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (m, p, body, tok, form) => {
    const r = await fetch(base + p, { method: m, headers: { authorization: tok ? 'Bearer ' + tok : '', 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: body && (form ? new URLSearchParams(body).toString() : JSON.stringify(body)) });
    return { s: r.status, j: await r.json() };
  };
  const a = await call('POST', '/api/auth/start', { phone: '901234567' });
  const tok = (await call('POST', '/api/auth/verify', { phone: '901234567', code: a.j.devCode })).j.token;
  return { call, tok };
}
const SECRET = 'test_secret', SID = '12345';
const prep = (id, amount, ct = '555') => { const sign_time = '2026-12-10 12:00:00';
  return { click_trans_id: ct, service_id: SID, merchant_trans_id: String(id), amount, action: '0', sign_time,
    sign_string: md5(ct + SID + SECRET + id + amount + '0' + sign_time) }; };
const comp = (id, pid, amount, ct = '555', error = '0') => { const sign_time = '2026-12-10 12:01:00';
  return { click_trans_id: ct, service_id: SID, merchant_trans_id: String(id), merchant_prepare_id: String(pid), amount, action: '1', sign_time, error,
    sign_string: md5(ct + SID + SECRET + id + pid + amount + '1' + sign_time) }; };

test('only allow-listed phones can sign in while real gateway has no SMS provider', async t => {
  const s = await setup(t);
  assert.equal((await s.call('POST', '/api/auth/start', { phone: '909999999' })).s, 400);
});
test('top-up link has the fields Click needs', async t => {
  const s = await setup(t);
  const r = await s.call('POST', '/api/topup/click', { amount: 25000 }, s.tok);
  const u = new URL(r.j.payUrl);
  assert.equal(u.origin + u.pathname, 'https://my.click.uz/services/pay');
  assert.deepEqual([u.searchParams.get('service_id'), u.searchParams.get('merchant_id'), u.searchParams.get('amount'), u.searchParams.get('transaction_param')],
    ['12345', '67890', '25000.00', String(r.j.topupId)]);
  assert.equal(u.searchParams.get('return_url'), `https://example.test/?paid=${r.j.topupId}`);
});
test('Prepare then Complete credits the wallet exactly once', async t => {
  const s = await setup(t);
  const id = (await s.call('POST', '/api/topup/click', { amount: 25000 }, s.tok)).j.topupId;
  const p = await s.call('POST', '/click/prepare', prep(id, '25000.00'), null, true);
  assert.equal(p.j.error, 0); assert.equal(p.j.merchant_prepare_id, id);
  const c = await s.call('POST', '/click/complete', comp(id, id, '25000.00'), null, true);
  assert.equal(c.j.error, 0); assert.equal(c.j.merchant_confirm_id, id);
  assert.equal((await s.call('GET', '/api/me', null, s.tok)).j.balance, 25000);
  assert.equal((await s.call('POST', '/click/complete', comp(id, id, '25000.00'), null, true)).j.error, -4);   // repeat
  assert.equal((await s.call('GET', '/api/me', null, s.tok)).j.balance, 25000);
});
test('bad signature, wrong amount, unknown payment, skipped Prepare', async t => {
  const s = await setup(t);
  const id = (await s.call('POST', '/api/topup/click', { amount: 25000 }, s.tok)).j.topupId;
  const bad = prep(id, '25000.00'); bad.sign_string = 'x'.repeat(32);
  assert.equal((await s.call('POST', '/click/prepare', bad, null, true)).j.error, -1);
  assert.equal((await s.call('POST', '/click/prepare', prep(id, '25000.01'), null, true)).j.error, -2);
  assert.equal((await s.call('POST', '/click/prepare', prep(999, '25000.00'), null, true)).j.error, -5);
  assert.equal((await s.call('POST', '/click/complete', comp(id, id, '25000.00'), null, true)).j.error, -6);
  assert.equal((await s.call('POST', '/click/prepare', { click_trans_id: '1' }, null, true)).j.error, -8);
  assert.equal((await s.call('GET', '/api/me', null, s.tok)).j.balance, 0);
});
test('Click reporting an error cancels the payment and credits nothing', async t => {
  const s = await setup(t);
  const id = (await s.call('POST', '/api/topup/click', { amount: 25000 }, s.tok)).j.topupId;
  await s.call('POST', '/click/prepare', prep(id, '25000.00'), null, true);
  assert.equal((await s.call('POST', '/click/complete', comp(id, id, '25000.00', '555', '-5017'), null, true)).j.error, -9);
  assert.equal((await s.call('GET', '/api/me', null, s.tok)).j.balance, 0);
});
