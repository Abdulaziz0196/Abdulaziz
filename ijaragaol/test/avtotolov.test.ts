import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { buildApi } from '../server/api.ts';
import { config } from '../server/config.ts';
import { signInitData } from '../server/auth.ts';
import { makeAvtotolov } from '../server/avtotolov.ts';

const KEY = 'test-key-123';
const sign = (b: string) => createHmac('sha256', KEY).update(b).digest('hex');

function fake(calls: any[]) {
  return (async (url: string, init: any) => {
    calls.push({ url: String(url), init });
    const u = String(url);
    const body = u.includes('a=create') ? { id: 77, amount: 30003, card: '9860 0000 0000 0000', expires_at: 123 } : u.includes('a=status') ? { id: 77, status: 'paid', amount: 30003 } : { ok: true };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
}

test('create sends key and parses answer; signature check', async () => {
  const calls: any[] = [];
  const at = makeAvtotolov({ AVTOTOLOV_KEY: KEY }, fake(calls));
  const r = await at.create(30000, 'A1');
  assert.deepEqual(r, { id: '77', amount: 30003, card: '9860 0000 0000 0000', expires_at: 123 });
  assert.equal(calls[0].init.headers['X-Api-Key'], KEY);
  assert.ok(at.verify('{"a":1}', sign('{"a":1}')));
  assert.ok(!at.verify('{"a":1}', 'bad'));
});

test('topup via provider: webhook credits the paid amount once', async () => {
  const db = openDb(':memory:');
  const svc = makeService(db, () => {});
  svc.upsertUser({ id: 1, first_name: 'A' }); svc.upsertUser({ id: 2, first_name: 'B' });
  const at = makeAvtotolov({ AVTOKEY: 'x', AVTOTOLOV_KEY: KEY }, fake([]));
  const app = buildApi(svc, '/nonexistent', undefined, undefined, null, undefined, undefined, at);
  const t = svc.requestTopup(2, 30000, 'avtotolov');
  svc.run('UPDATE topups SET note=? WHERE id=?', 'inv:77', t.id);
  const body = JSON.stringify({ event: 'paid', id: 77, order_id: String(t.id), amount: 30003, paid_at: 1 });
  const bad = await app.inject({ method: 'POST', url: '/api/pay/avtotolov', headers: { 'content-type': 'application/json', 'x-signature': 'nope' }, payload: body });
  assert.equal(bad.statusCode, 403);
  const ok = await app.inject({ method: 'POST', url: '/api/pay/avtotolov', headers: { 'content-type': 'application/json', 'x-signature': sign(body) }, payload: body });
  assert.equal(ok.statusCode, 200);
  assert.equal(svc.user(2)!.balance, 30003);
  const again = await app.inject({ method: 'POST', url: '/api/pay/avtotolov', headers: { 'content-type': 'application/json', 'x-signature': sign(body) }, payload: body });
  assert.equal(again.statusCode, 200);
  assert.equal(svc.user(2)!.balance, 30003, 'not credited twice');
});

test('poll credits when status says paid', async () => {
  const db = openDb(':memory:');
  const svc = makeService(db, () => {});
  svc.upsertUser({ id: 3, first_name: 'C' });
  const at = makeAvtotolov({ AVTOTOLOV_KEY: KEY }, fake([]));
  const t = svc.requestTopup(3, 30000, 'avtotolov');
  svc.run('UPDATE topups SET note=? WHERE id=?', 'inv:77', t.id);
  await at.poll(svc);
  assert.equal(svc.user(3)!.balance, 30003);
});

test('unpaid invoice older than 5 minutes is cancelled at provider and rejected', async () => {
  const svc = makeService(openDb(':memory:'), () => {});
  svc.upsertUser({ id: 4, first_name: 'D' });
  const calls: any[] = [];
  const f = (async (url: string, init: any) => { calls.push(String(url)); return new Response(JSON.stringify(String(url).includes('a=status') ? { id: 88, status: 'pending' } : { ok: true }), { status: 200 }); }) as unknown as typeof fetch;
  const at = makeAvtotolov({ AVTOTOLOV_KEY: KEY }, f);
  const t = svc.requestTopup(4, 30000, 'avtotolov');
  svc.run('UPDATE topups SET note=?, created_at=? WHERE id=?', 'inv:88', Math.floor(Date.now() / 1000) - 400, t.id);
  await at.poll(svc);
  assert.equal(svc.get<any>('SELECT status FROM topups WHERE id=?', t.id).status, 'rejected');
  assert.ok(calls.some(u => u.includes('a=cancel')));
  assert.equal(svc.user(4)!.balance, 0);
});

test("karta VPN bot bilan umumiy: summaga +1..99 so'm qo'shiladi va balansga to'liq tushadi; belgi olinsa aniq summa", async () => {
  config.botToken ||= '123:TEST'; const svc = makeService(openDb(':memory:'), () => {}), asked: number[] = [];
  const at = makeAvtotolov({ AVTOTOLOV_KEY: KEY }, (async (u: any, i: any) => { if (String(u).includes('a=create')) { asked.push(JSON.parse(i.body).amount); return Response.json({ id: asked.length, amount: asked.at(-1), card: '9860 0000 0000 0000', expires_at: 123 }); } return Response.json({ ok: true }); }) as any);
  const app = buildApi(svc, '/nonexistent', undefined, undefined, null, undefined, undefined, at);
  const top = async (id: number) => { svc.upsertUser({ id, first_name: 'U' }); return (await app.inject({ method: 'POST', url: '/api/topup', headers: { 'x-init-data': signInitData({ id, first_name: 'U' }, config.botToken) }, payload: { amount: 14850 } })).json(); };
  const got: number[] = []; for (let id = 10; id < 40; id++) got.push((await top(id)).amount);
  assert.ok(got.every(a => a > 14850 && a < 14950), String(got)); assert.equal(new Set(got).size, 30); assert.deepEqual(got, asked);
  svc.run("INSERT INTO settings(key,value) VALUES('chek_other','0')"); assert.equal((await top(50)).amount, 14850);
});
