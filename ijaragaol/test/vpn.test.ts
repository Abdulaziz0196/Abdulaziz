import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeVpn } from '../server/vpn.ts'; import { makeReceipts } from '../server/receipt.ts'; import { buildApi } from '../server/api.ts';
const wait = () => new Promise(r => setTimeout(r, 30));
const rig = (reply: (b: any) => any) => {
  let off = 0; const calls: any[] = [], msgs: string[] = [], said: string[] = [], svc = makeService(openDb(':memory:'), (_u, t) => msgs.push(t)); for (const i of [2, 3]) { svc.upsertUser({ id: i, first_name: 'U' + i }); svc.adjustBalance(i, 100_000, 't'); }
  const v = makeVpn(svc, t => said.push(t), (async (_u: any, i: any) => { const b = JSON.parse(i.body); calls.push({ ...b, key: i.headers['x-api-key'] }); const r = reply(b); if (r instanceof Error) throw r; return Response.json(r); }) as any, () => Math.floor(Date.now() / 1000) + off);
  v.save({ url: 'https://vpn.test/x', plans: [{ days: 30, gb: 0, price: 20000, pro: 15000 }] }); const key = v.newKey(), plan = v.catalog(2).plans[0].id;
  return { svc, v, calls, msgs, said, key, plan, go: (n: number) => { off = n; }, bal: (u: number) => svc.user(u)!.balance };
};
test('VPN: to\'lov, havola, uzaytirish; boshqaning VPN\'ini uzaytirib bo\'lmaydi', async () => {
  const x = rig(b => ({ ok: true, link: 'https://sub/' + b.order_id }));
  x.v.save({ plans: [...x.v.admin().plans, { days: 90, gb: 5, price: 50000 }, { days: 60, gb: 5, price: 40000 }] }); assert.equal(new Set(x.v.admin().plans.map(p => p.id)).size, 3); assert.equal(x.v.admin().plans[0].id, x.plan);
  assert.throws(() => x.v.buy(2, x.plan, 1), /Narx/); const { id } = x.v.buy(2, x.plan, 20000); await wait();
  assert.equal(x.bal(2), 80000); assert.equal(x.v.catalog(2).mine[0].link, `https://sub/ijaragaol-${id}`); assert.equal(x.calls[0].key, x.key); assert.ok(x.msgs.some(m => m.includes('VPN tayyor')));
  assert.equal(x.v.catalog(3).mine.length, 0); assert.throws(() => x.v.buy(3, x.plan, 20000, id), /topilmadi/); assert.equal(x.bal(3), 100000);
  x.v.buy(2, x.plan, 20000, id); await wait(); assert.equal(x.calls.at(-1).renew, `ijaragaol-${id}`); assert.equal(x.v.catalog(2).mine.filter(m => !m.renewed).length, 1);
});
test('VPN bot rad etsa pul qaytadi; jim qolsa qayta so\'raladi, 30 daqiqada pul qaytadi va bekor yuboriladi', async () => {
  const a = rig(() => ({ ok: false, error: 'joy yoq' })); a.v.buy(2, a.plan, 20000); await wait(); assert.equal(a.bal(2), 100000);
  const b = rig(() => new Error('tarmoq')); const { id } = b.v.buy(2, b.plan, 20000); await wait(); assert.equal(b.bal(2), 80000);
  b.go(400); b.v.tick(); await wait(); b.v.tick(); await wait(); assert.equal(b.said.length, 1); assert.equal(b.bal(2), 80000);
  b.go(1900); b.v.tick(); await wait(); assert.equal(b.bal(2), 100000); assert.deepEqual([b.calls.at(-1).action, b.calls.at(-1).order_id], ['cancel', `ijaragaol-${id}`]);
  b.v.tick(); await wait(); assert.equal(b.bal(2), 100000);
});
test('VPN bot olgan karta to\'lovi chek bilan qayta olinmaydi; aloqa bo\'lmasa chek o\'zi tasdiqlanmaydi', async () => {
  const T = Math.floor(Date.now() / 1000), d = new Date((T + 18000) * 1000), p = (n: number) => String(n).padStart(2, '0');
  const run = (used: boolean, ping: boolean) => {
    let off = 0; const said: string[] = [], svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 2, first_name: 'U' }); const r = makeReceipts(svc, async () => '', t => said.push(t), () => T + off);
    if (ping) r.seenNow(); r.income('h1', '➕ 20 000.00 UZS', T); if (used) r.used('vpn:1', 20000, T + 5); const t = svc.requestTopup(2, 20000, 'chek');
    r.keep(t.id, Buffer.from('a'), { receipt: true, ok: true, amount: 20000, rub: 0, text: '', date: `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`, time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` });
    off = 200; r.tick(); off = 1200; r.tick(); return [svc.user(2)!.balance, said.length];
  };
  assert.deepEqual(run(true, true), [0, 1]); assert.deepEqual(run(false, true), [20000, 1]); assert.deepEqual(run(false, false), [0, 1]);
});
test('card-used faqat to\'g\'ri kalit bilan', async () => {
  const svc = makeService(openDb(':memory:')), app = buildApi(svc, '/nonexistent'), post = (k: string, payload: any) => app.inject({ method: 'POST', url: '/api/card-used', headers: { 'x-api-key': k }, payload });
  assert.equal((await post('', { ping: true })).statusCode, 401); const key = makeVpn(svc, () => {}).newKey();
  assert.equal((await post('x'.repeat(48), { ping: true })).statusCode, 401); assert.equal(svc.setting('card_used_seen', 0), 0);
  assert.equal((await post(key, { id: '1' })).statusCode, 400); assert.equal((await post(key, { id: '1', amount: 5000, at: Math.floor(Date.now() / 1000) })).json().ok, true); assert.ok(svc.setting('card_used_seen', 0) > 0);
});

test('narxlar VPN botdan olinadi, Pro 30% arzon; xato javobda eski narx qoladi', async () => {
  let ans: any = { ok: true, plans: [{ days: 30, gb: 0, price: 14850 }, { days: 90, gb: 0, price: 33750 }] };
  const x = rig(b => b.action === 'plans' ? ans : { ok: true }), P = () => x.v.admin().plans.map(p => [p.days, p.price, p.pro]);
  assert.equal((await x.v.test()).prices, true); assert.deepEqual(P(), [[30, 14850, 10300], [90, 33750, 23600]]);
  const id = x.v.admin().plans[0].id; ans = { ok: true, plans: [{ days: 30, gb: 0, price: 20000 }] }; await x.v.test(); assert.deepEqual(P(), [[30, 20000, 14000]]); assert.equal(x.v.admin().plans[0].id, id);
  for (ans of [{ ok: false, error: 'action xato' }, { ok: true, plans: [] }, { ok: true, plans: [{ days: 30, price: 5 }] }]) { assert.equal((await x.v.test()).prices, false); assert.deepEqual(P(), [[30, 20000, 14000]]); }
  x.v.save({ auto: false, off: 50, plans: [{ days: 30, gb: 0, price: 10000 }] }); ans = { ok: true, plans: [{ days: 30, gb: 0, price: 99000 }] }; await x.v.test(); assert.deepEqual(P(), [[30, 10000, 5000]]);
});
