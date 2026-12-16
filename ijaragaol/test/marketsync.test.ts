import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeMarketapp } from '../server/marketapp.ts';
import { makeMarketSync, somPerDay } from '../server/marketsync.ts';
import { makeMarketPay } from '../server/marketpay.ts';

config.adminIds = [1];
const item = (n: string, ton: number) => ({ nft_address: 'EQ' + n, nft_name: 'Gift ' + n, owner: 'x', attributes: [{ trait_type: 'Model', value: 'Red' }], min_duration: 86400, max_duration: 30 * 86400, price_per_day: String(Math.round(ton * 1e9)) });

function setup(items: () => any[], opts: { fail?: boolean } = {}) {
  const msgs: [number, string][] = [];
  const svc = makeService(openDb(':memory:'), (u, t) => msgs.push([u, t]));
  svc.upsertUser({ id: 1, first_name: 'A' } as any); svc.upsertUser({ id: 2, first_name: 'B' } as any);
  const fetcher = (async (url: string) => {
    if (opts.fail) return new Response('boom', { status: 500 });
    const kind = /rent\/(\w+)\//.exec(String(url))![1];
    return new Response(JSON.stringify({ cursor: null, items: kind === 'gifts' ? items() : [] }), { status: 200 });
  }) as any;
  const ma = makeMarketapp('tok', fetcher);
  const sync = makeMarketSync(svc, ma, (u, t) => msgs.push([u, t]), { rate: async () => 10000 });
  return { svc, sync, msgs, ma };
}

test('price = marketapp cost + markup, rounded up to 100', () => {
  assert.equal(somPerDay(String(1e9), 10000, 25), 12500);
  assert.equal(somPerDay(String(0.123e9), 10000, 25), 1600);
});

test('sync adds, updates, hides and notifies admins', async () => {
  let cur = [item('A', 1), item('B', 2)];
  const { svc, sync, msgs } = setup(() => cur);
  svc.run("INSERT INTO settings(key,value) VALUES('marketapp_notify_admin','1')");
  const r1 = await sync.sync();
  assert.equal(r1.added.gifts, 2);
  assert.equal(svc.all("SELECT * FROM listings WHERE status='active'").length, 2);
  assert.equal((svc.get<any>("SELECT price_per_day p FROM listings WHERE title='Gift A'")!).p, 12500);
  assert.ok(msgs.some(([u, t]) => u === 1 && /2 ta gift/.test(t)));
  cur = [item('A', 2)];
  const r2 = await sync.sync();
  assert.equal(r2.updated, 1); assert.equal(r2.hidden, 1);
  assert.equal((svc.get<any>("SELECT price_per_day p FROM listings WHERE title='Gift A'")!).p, 25000);
  assert.equal((svc.get<any>("SELECT status s FROM listings WHERE title='Gift B'")!).s, 'hidden');
  cur = [item('A', 2), item('B', 2)];
  await sync.sync();
  assert.equal((svc.get<any>("SELECT status s FROM listings WHERE title='Gift B'")!).s, 'active');
});

test('failed fetch never hides anything', async () => {
  const ok = setup(() => [item('A', 1)]);
  await ok.sync.sync();
  const bad = makeMarketSync(ok.svc, makeMarketapp('tok', (async () => new Response('x', { status: 500 })) as any), () => {}, { rate: async () => 10000 });
  const r = await bad.sync();
  assert.equal(r.hidden, 0); assert.ok(r.skipped.includes('gifts'));
  assert.equal(ok.svc.all("SELECT * FROM listings WHERE status='active'").length, 1);
});

test('dry-run fulfilment sends nothing and keeps rental pending', async () => {
  const { svc, sync, msgs, ma } = setup(() => [item('A', 1)]);
  await sync.sync();
  svc.adjustBalance(2, 1_000_000, 'test');
  const l = svc.get<any>("SELECT id FROM listings LIMIT 1")!;
  const rental = svc.rent(2, l.id, 2);
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok' } as any, (async () => { throw new Error('must not call'); }) as any);
  await pay.fulfil(rental.id);
  assert.equal(svc.get<any>('SELECT status s FROM rentals WHERE id=?', rental.id)!.s, 'pending');
  assert.ok(msgs.some(([u, t]) => u === 1 && /SINOV/.test(t)));
});

test('over-limit payment is cancelled and refunded', async () => {
  const { svc, sync, msgs, ma } = setup(() => [item('A', 9)]);
  await sync.sync();
  svc.adjustBalance(2, 5_000_000, 'test');
  const l = svc.get<any>("SELECT id FROM listings LIMIT 1")!;
  const before = svc.user(2)!.balance;
  const rental = svc.rent(2, l.id, 1);
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok', MARKETAPP_MAX_TON: '5' } as any);
  await pay.fulfil(rental.id);
  assert.equal(svc.get<any>('SELECT status s FROM rentals WHERE id=?', rental.id)!.s, 'cancelled');
  assert.equal(svc.user(2)!.balance, before);
});

test('gift picture url from the gift name', async () => {
  const { giftImage } = await import('../server/marketsync.ts');
  assert.equal(giftImage('Plush Pepe #2445'), 'https://nft.fragment.com/gift/plushpepe-2445.medium.jpg');
  assert.equal(giftImage('@username'), null);
});

test('item already taken on Marketapp: customer refunded, listing hidden', async () => {
  const { svc, sync, msgs, ma } = setup(() => [item('A', 1)]);
  await sync.sync();
  svc.adjustBalance(2, 1_000_000, 'test');
  const l = svc.get<any>("SELECT id FROM listings LIMIT 1")!;
  const before = svc.user(2)!.balance;
  const rental = svc.rent(2, l.id, 2);
  const f = (async () => new Response('already rented', { status: 409 })) as any;
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok', MARKETAPP_MNEMONIC: 'a b c d e f g h i j k l' } as any, f);
  await pay.fulfil(rental.id);
  assert.equal(svc.get<any>('SELECT status s FROM rentals WHERE id=?', rental.id)!.s, 'cancelled');
  assert.equal(svc.user(2)!.balance, before);
  assert.equal(svc.get<any>('SELECT status s FROM listings WHERE id=?', l.id)!.s, 'hidden');
  assert.ok(msgs.some(([u, t]) => u === 2 && /boshqa mijoz/.test(t)));
});
