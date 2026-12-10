const test = require('node:test'), assert = require('node:assert');
const { open } = require('../src/db');
const make = require('../src/service');
const { createServer } = require('../src/server');
const D = 86400000;
function validCard(first15) {            // append a Luhn check digit
  for (let d = 0; d < 10; d++) { const n = first15 + d; let sum = 0, dbl = false;
    for (let i = n.length - 1; i >= 0; i--) { let x = +n[i]; if (dbl) { x *= 2; if (x > 9) x -= 9; } sum += x; dbl = !dbl; }
    if (sum % 10 === 0) return n; }
}

async function setup(t0) {
  const db = open(':memory:'); let t = 1_700_000_000_000;
  const svc = make(db, () => t), srv = createServer(db, svc);
  await new Promise(r => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (m, p, body, tok) => {
    const r = await fetch(base + p, { method: m, headers: { authorization: tok ? 'Bearer ' + tok : '' }, body: body && JSON.stringify(body) });
    return { s: r.status, j: await r.json() };
  };
  const login = async phone => {
    const a = await call('POST', '/api/auth/start', { phone });
    const v = await call('POST', '/api/auth/verify', { phone, code: a.j.devCode });
    return v.j.token;
  };
  t0.after(() => { srv.closeAllConnections(); srv.close(); });
  return { call, login, tick: ms => (t += ms) };
}

test('sign in is registration: new phone gets an account, wallet starts at 0', async t => {
  const s = await setup(t);
  const tok = await s.login('901234567');
  const me = (await s.call('GET', '/api/me', null, tok)).j;
  assert.equal(me.balance, 0); assert.equal(me.credit.limit, 1000000);
  assert.equal((await s.call('GET', '/api/me')).s, 401);
});
test('wrong code is rejected and attempts are limited', async t => {
  const s = await setup(t);
  await s.call('POST', '/api/auth/start', { phone: '901234567' });
  for (let i = 0; i < 5; i++) assert.equal((await s.call('POST', '/api/auth/verify', { phone: '901234567', code: '000000' })).s, 400);
  assert.equal((await s.call('POST', '/api/auth/verify', { phone: '901234567', code: '000000' })).s, 429);
});
test('link card, top up, transfer, no overdraft', async t => {
  const s = await setup(t);
  const a = await s.login('901111111'), b = await s.login('902222222');
  assert.equal((await s.call('POST', '/api/cards', { number: '8600 0000 0000 0001' }, a)).s, 400);   // fails Luhn
  assert.equal((await s.call('POST', '/api/cards', { number: validCard('860012345678901'), expire: '01/20' }, a)).s, 400);   // expired
  const good = await s.call('POST', '/api/cards', { number: validCard('860012345678901'), expire: '12/39' }, a);
  assert.equal(good.s, 200);
  const id = good.j.cardId;
  assert.equal((await s.call('POST', '/api/cards/confirm', { cardId: id, code: '999999' }, a)).s, 400);
  assert.equal((await s.call('POST', '/api/cards/confirm', { cardId: id, code: '123456' }, a)).s, 200);
  assert.equal((await s.call('POST', '/api/topup', { cardId: id, amount: 200000 }, a)).s, 200);
  assert.equal((await s.call('POST', '/api/transfer', { phone: '902222222', amount: 50000 }, a)).s, 200);
  assert.equal((await s.call('POST', '/api/transfer', { phone: '902222222', amount: 999999 }, a)).s, 400);
  assert.equal((await s.call('GET', '/api/me', null, a)).j.balance, 150000);
  assert.equal((await s.call('GET', '/api/me', null, b)).j.balance, 50000);
});
test('pay later: free for 10 days, interest after, limit enforced', async t => {
  const s = await setup(t);
  const a = await s.login('903333333');
  assert.equal((await s.call('POST', '/api/pay', { service: 'Ucell', account: '901234567', amount: 2000000, funding: 'later' }, a)).s, 400);
  assert.equal((await s.call('POST', '/api/pay', { service: 'Ucell', account: '901234567', amount: 100000, funding: 'later' }, a)).s, 200);
  s.tick(9 * D);
  let me = (await s.call('GET', '/api/me', null, a)).j;
  assert.equal(me.loans[0].owed, 100000); assert.equal(me.credit.available, 900000);
  s.tick(5 * D);                                                   // 4 overdue days
  me = (await s.call('GET', '/api/me', null, a)).j;
  assert.equal(me.loans[0].interestOwed, 1200); assert.equal(me.loans[0].overdue, true);
  assert.equal((await s.call('POST', '/api/repay', { loanId: me.loans[0].id, amount: 101200 }, a)).s, 400);  // empty wallet
});
