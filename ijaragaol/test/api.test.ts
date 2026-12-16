import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { buildApi } from '../server/api.ts';
import { signInitData } from '../server/auth.ts';

config.botToken = '111:TEST';
config.adminPassword = 'pw123';
config.adminIds = [1];

function setup() {
  const svc = makeService(openDb(':memory:'));
  const app = buildApi(svc, '/nonexistent');
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  return { svc, app, as };
}

test('rejects missing/invalid initData', async () => {
  const { app } = setup();
  assert.equal((await app.inject({ url: '/api/me' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/api/me', headers: { 'x-init-data': 'hash=bad' } })).statusCode, 401);
});

test('user flow over HTTP: listing, quote, topup, admin approve, rent, deliver, return', async () => {
  const { app, as, svc } = setup();
  await app.inject({ url: '/api/me', headers: as(1) }); // owner registers
  const created = await app.inject({ method: 'POST', url: '/api/my/listings', headers: as(1), payload: { kind: 'username', title: '@zipona', price_per_day: 473, min_days: 1, max_days: 77 } });
  assert.equal(created.statusCode, 200);
  const lid = created.json().id;

  const list = await app.inject({ url: '/api/listings?kind=username&search=zip', headers: as(2) });
  assert.equal(list.json().length, 1);
  const q = await app.inject({ url: `/api/quote?listing=${lid}&days=3`, headers: as(2) });
  assert.deepEqual([q.json().total, q.json().shortfall], [3219, 3219]);

  assert.equal((await app.inject({ method: 'POST', url: '/api/rent', headers: as(2), payload: { listing: lid, days: 3 } })).statusCode, 402);

  const tu = (await app.inject({ method: 'POST', url: '/api/topup', headers: as(2), payload: { amount: 5000 } })).json();
  assert.equal((await app.inject({ method: 'POST', url: `/api/admin/topups/${tu.id}/approve` })).statusCode, 401);
  const login = await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } });
  const H = { authorization: 'Bearer ' + login.json().token };
  assert.equal((await app.inject({ method: 'POST', url: `/api/admin/topups/${tu.id}/approve`, headers: H })).statusCode, 200);

  const rent = await app.inject({ method: 'POST', url: '/api/rent', headers: as(2), payload: { listing: lid, days: 3 } });
  assert.equal(rent.statusCode, 200);
  const rid = rent.json().id;
  assert.equal((await app.inject({ method: 'POST', url: `/api/rentals/${rid}/delivered`, headers: as(2) })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: `/api/rentals/${rid}/delivered`, headers: as(1) })).json().status, 'active');
  assert.equal((await app.inject({ method: 'POST', url: `/api/rentals/${rid}/returned`, headers: as(1) })).json().status, 'returned');

  const st = (await app.inject({ url: '/api/admin/stats', headers: H })).json();
  assert.equal(st.turnover, 3219);
  assert.equal(svc.user(2)!.balance, 5000 - 3219);
  const me = (await app.inject({ url: '/api/me', headers: as(1) })).json();
  assert.equal(me.isAdmin, true);
});

test('admin login rejects wrong password and throttles', async () => {
  const { app } = setup();
  for (let i = 0; i < 8; i++) assert.equal((await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'x' } })).statusCode, 401);
  assert.equal((await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).statusCode, 429);
});

test('validation: bad listing and non-owner edit', async () => {
  const { app, as } = setup();
  const bad = await app.inject({ method: 'POST', url: '/api/my/listings', headers: as(1), payload: { kind: 'xyz', title: 'a', price_per_day: -5 } });
  assert.equal(bad.statusCode, 400);
  const ok = (await app.inject({ method: 'POST', url: '/api/my/listings', headers: as(1), payload: { kind: 'gift', title: 'Gift', price_per_day: 100 } })).json();
  const steal = await app.inject({ method: 'PATCH', url: `/api/my/listings/${ok.id}`, headers: as(2), payload: { price_per_day: 1 } });
  assert.equal(steal.statusCode, 404);
});
