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

test("mijoz yozgan summa o'zgarmaydi: ustiga mayda so'm qo'shilmaydi", async () => {
  config.botToken ||= '123:TEST'; const svc = makeService(openDb(':memory:'), () => {}), asked: number[] = [];
  const at = makeAvtotolov({ AVTOTOLOV_KEY: KEY }, (async (u: any, i: any) => { if (String(u).includes('a=create')) { asked.push(JSON.parse(i.body).amount); return Response.json({ id: asked.length, amount: asked.at(-1), card: '9860 0000 0000 0000', expires_at: 123 }); } return Response.json({ ok: true }); }) as any);
  const app = buildApi(svc, '/nonexistent', undefined, undefined, null, undefined, undefined, at);
  const top = async (id: number) => { svc.upsertUser({ id, first_name: 'U' }); return (await app.inject({ method: 'POST', url: '/api/topup', headers: { 'x-init-data': signInitData({ id, first_name: 'U' }, config.botToken) }, payload: { amount: 14850 } })).json(); };
  assert.equal((await top(10)).amount, 14850); assert.deepEqual(asked, [14850]);
});

/** Provayder holati o'zgaruvchan */
function late() {
  const st = { v: 'pending' as string }, msgs: string[] = [], svc = makeService(openDb(':memory:'), (_u, t) => { msgs.push(t); }); svc.upsertUser({ id: 21, first_name: 'L' });
  const at = makeAvtotolov({ AVTOTOLOV_KEY: KEY }, (async (u: any) => { if (st.v === 'down') throw new Error('down'); return Response.json(String(u).includes('a=status') ? { id: 5, status: st.v, amount: 20000 } : { ok: true }); }) as any);
  const mk = (ago = 0) => { const t = svc.requestTopup(21, 20000, 'avtotolov'); svc.run('UPDATE topups SET note=?, created_at=created_at-? WHERE id=?', 'inv:5;card:1', ago, t.id); return t.id as number; };
  return { st, svc, at, mk, msgs, bal: () => svc.user(21)!.balance, s: (id: number) => svc.get<any>('SELECT status s FROM topups WHERE id=?', id).s };
}
test("kechikkan to'lov yo'qolmaydi, ikki marta ham tushmaydi", async () => {
  const a = late(), id = a.mk(400); await a.at.poll(a.svc); assert.equal(a.s(id), 'rejected');
  assert.equal(a.at.settle(a.svc, id, 20000), true); assert.equal(a.bal(), 20000); assert.equal(a.at.settle(a.svc, id, 20000), false); assert.equal(a.bal(), 20000);
  // admin rad etgan so'rov webhook bilan tirilmaydi
  const b = late(), r = b.mk(); b.svc.decideTopup(r, false); assert.equal(b.at.settle(b.svc, r, 20000), false); assert.equal(b.bal(), 0);
  // admin qo'lda qo'shib bo'lgan: qayta qo'shilmaydi
  const c = late(), q = c.mk(400); await c.at.poll(c.svc); c.svc.adjustBalance(21, 20000, 'qolda'); assert.equal(c.at.settle(c.svc, q, 20000), false); assert.equal(c.at.settle(c.svc, q, 20000), false); assert.equal(c.bal(), 20000);
});
test("provayder jim bo'lsa so'rov 1 soat kutadi; bekor bosilganda pul tushgan bo'lsa balansga qo'shiladi", async () => {
  const a = late(), id = a.mk(400); a.st.v = 'down'; await a.at.poll(a.svc); assert.equal(a.s(id), 'pending'); a.st.v = 'paid'; await a.at.poll(a.svc); assert.equal(a.bal(), 20000);
  const o = late(), z = o.mk(4000); o.st.v = 'down'; await o.at.poll(o.svc); assert.equal(o.s(z), 'rejected');
  config.botToken ||= '123:TEST'; const c = late(), t = c.mk(), app = buildApi(c.svc, '/nonexistent', undefined, undefined, null, undefined, undefined, c.at); c.st.v = 'paid';
  const r = await app.inject({ method: 'POST', url: `/api/topup/${t}/cancel`, headers: { 'x-init-data': signInitData({ id: 21, first_name: 'L' }, config.botToken) }, payload: {} });
  assert.equal(r.json().paid, true); assert.equal(c.s(t), 'approved'); assert.equal(c.bal(), 20000);
});

test("yopilgandan keyin tasdiqlangan to'lov: xabar yetmasa ham bot o'zi topib bir marta qo'shadi; qo'lda qo'shilgan va admin rad etganiga tegmaydi", async () => {
  const told: string[] = [], svc = makeService(openDb(':memory:'), (_u, t) => told.push(t)), st: Record<string, string> = {}; let asked = 0;
  const f = (async (url: string) => { const u = String(url), id = /id=(\w+)/.exec(u)?.[1] ?? ''; if (u.includes('a=status')) asked++; return Response.json(u.includes('a=status') ? { ok: true, id, status: st[id] ?? 'expired', amount: 30000 } : { ok: false }); }) as any;
  const mk = () => makeAvtotolov({ AVTOTOLOV_KEY: KEY }, f), at = mk(), old = Math.floor(Date.now() / 1000) - 400;
  const add = (uid: number, inv: string) => { svc.upsertUser({ id: uid, first_name: 'M' }); const t = svc.requestTopup(uid, 30000, 'avtotolov'); svc.run('UPDATE topups SET note=?, created_at=? WHERE id=?', 'inv:' + inv, old, t.id); return t.id; };
  add(21, '1'); add(22, '2'); const c = add(23, '3'); await at.poll(svc); assert.equal(svc.user(21)!.balance, 0);
  svc.adjustBalance(22, 30000, 'qo\'lda'); svc.run("UPDATE topups SET note='admin' WHERE id=?", c);
  st['1'] = st['2'] = st['3'] = 'paid'; const yangi = mk(); await yangi.poll(svc); await yangi.poll(svc); await mk().poll(svc);
  assert.deepEqual([21, 22, 23].map(u => svc.user(u)!.balance), [30000, 30000, 0]);
  add(24, '4'); const z = mk(); await z.poll(svc); st['4'] = 'cancelled'; const w = mk(); await w.poll(svc); const n = asked; await w.poll(svc); assert.equal(asked, n, "bekor qilingani qayta so'ralmaydi");
});
