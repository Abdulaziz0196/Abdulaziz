import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeMarketapp } from '../server/marketapp.ts';
import { makeMarketSync, somPerDay, markupPct } from '../server/marketsync.ts';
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

test("uzun ro'yxat bo'lib-bo'lib oxirigacha o'qiladi; tugamaguncha hech narsa yashirilmaydi va «yangi» deb aytilmaydi", async () => {
  let list = Array.from({ length: 1230 }, (_, i) => ({ ...item(String(i), 1), attributes: [{ trait_type: 'Model', value: i % 2 ? 'Red' : 'Blue' }, { trait_type: 'Backdrop', value: i < 30 ? 'Onyx' : 'Sky' }] })), boom = false, calls = 0, rate = 10000;
  const svc = makeService(openDb(':memory:'), () => {}); svc.upsertUser({ id: 1, first_name: 'A' } as any);
  const ma = makeMarketapp('tok', (async (u: string) => { if (/sort_by=price_per_day/.test(u)) return Response.json({ cursor: null, items: [] }); calls++; if (boom) return new Response('x', { status: 429 }); if (!/gifts/.test(u)) return Response.json({ cursor: null, items: [] }); const at = Number(new URL(u).searchParams.get('cursor') || 0), n = at + 100; return Response.json({ cursor: n < list.length ? String(n) : null, items: list.slice(at, n) }); }) as any);
  const s = makeMarketSync(svc, ma, () => {}, { rate: async () => rate, pause: 0, pages: 5 }), n = (w = "status='active'") => svc.get<any>(`SELECT COUNT(*) n FROM listings WHERE ${w}`)!.n;
  await s.sync(); assert.equal(n(), 500); assert.equal(calls, 7); assert.equal(svc.setting('ma_new_n', 0), 0);
  boom = true; await s.sync(); boom = false; await s.sync(); assert.equal(n(), 800, '429 dan keyin sekinroq'); await s.sync(); assert.equal(n(), 1230, "xatodan keyin to'xtagan joyidan davom etadi");
  const f = svc.facets('gift'); assert.deepEqual(f.models.map((x: any) => [x.name, x.n]), [['Blue', 615], ['Red', 615]]); assert.deepEqual(f.backdrops.map((x: any) => x.n), [1200, 30]);
  assert.deepEqual(svc.facets('gift', { backdrop: 'Onyx' }).models.map((x: any) => x.n), [15, 15]); assert.deepEqual(svc.facets('gift', { backdrop: 'Onyx' }).backdrops.map((x: any) => x.n), [1200, 30]);
  // Band bo'lgan narsa yashirilgan: eski ro'yxatdan qaytib chiqmaydi, lekin narxlar yangi kursda hammasida yangilanadi
  svc.run("UPDATE listings SET status='hidden', meta=json_set(meta,'$.marketapp.gone',1) WHERE title='Gift 1100'"); list = list.filter(x => !['Gift 1100', 'Gift 3', 'Gift 1229'].includes(x.nft_name)); rate = 20000;
  await s.sync(); assert.equal(n(), 1229); assert.equal(n("status='active' AND price_per_day=25000"), 1229); await s.sync(); await s.sync(); assert.equal(n(), 1227); assert.equal(n("title='Gift 1100' AND status='hidden'"), 1);
});

test('eng arzonlari ro\'yxat oxirini kutmay darhol qo\'shiladi', async () => {
  const db = openDb(':memory:'), svc = makeService(db); const it = (i: number, p: number) => ({ nft_address: 'A' + i, nft_name: 'Gift #' + i, owner: 'o', attributes: [], min_duration: 86400, max_duration: 2592000, price_per_day: String(p) });
  const ma = makeMarketapp('tok', (async (u: string) => { if (!/gifts/.test(u)) return Response.json({ cursor: null, items: [] }); if (/sort_by=price_per_day/.test(u)) return Response.json({ cursor: null, items: [it(9999, 5e6)] }); const at = Number(new URL(u).searchParams.get('cursor') || 0); return Response.json({ cursor: String(at + 1), items: [it(at, 1e9)] }); }) as any);
  await makeMarketSync(svc, ma, () => {}, { rate: async () => 10000, pause: 0, pages: 2 }).sync();
  assert.equal(svc.get<any>("SELECT price_per_day p FROM listings WHERE title='Gift #9999'")?.p, 100); assert.equal(svc.get<any>('SELECT COUNT(*) n FROM listings')!.n, 3);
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

test('fragment: premium prices cached from one call, stars price, recipient 404 -> null, buy blocked over limit', async () => {
  const { svc, msgs, ma } = setup(() => []);
  const calls: string[] = [];
  const fetcher = (async (url: string, init: any) => {
    calls.push(String(url));
    if (/premium\/price/.test(url)) return new Response(JSON.stringify({ months3: { ton: 10, gram: 10 }, months6: { ton: 18, gram: 18 }, months12: { ton: 30, gram: 30 } }), { status: 200 });
    if (/stars\/price/.test(url)) return new Response(JSON.stringify({ ton: 0.4 * JSON.parse(init.body).quantity / 50, gram: 0.4 }), { status: 200 });
    if (/recipient/.test(url)) return new Response('{"detail":"no"}', { status: 404 });
    if (/stars\/buy/.test(url)) return new Response(JSON.stringify({ transaction: { validUntil: 1, messages: [{ address: 'EQx', amount: String(9e9), payload: null }] } }), { status: 200 });
    return new Response('{}', { status: 404 });
  }) as any;
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok', MARKETAPP_MAX_TON: '5' } as any, fetcher);
  assert.equal(await pay.fragTon('premium', 6), 18);
  assert.equal(await pay.fragTon('premium', 12), 30);
  assert.equal(calls.filter(c => /premium\/price/.test(c)).length, 1);
  assert.equal(await pay.fragTon('stars', 100), 0.8);
  assert.equal(await pay.fragRecipient('stars', '@nobody1'), null);
  await assert.rejects(pay.fragBuy('stars', '@x1234', 5000), /limit/);
});

test("gift ulanishi: Marketapp 429'ni qattiq xatolik emas, 'biroz kuting' deb qaytaradi, va tez-tez so'ralsa qayta so'ramay keshdan beradi", async () => {
  const { svc, sync, msgs, ma } = setup(() => [item('A', 1)]);
  await sync.sync();
  svc.adjustBalance(2, 1_000_000, 'test');
  const l = svc.get<any>("SELECT id FROM listings LIMIT 1")!;
  const rental = svc.rent(2, l.id, 2);
  svc.run("UPDATE rentals SET status='active' WHERE id=?", rental.id);
  svc.run("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", `ma_paid_${rental.id}`, '1');
  let calls = 0;
  const fetcher = (async (url: string) => { calls++; if (/tg\/status/.test(url)) return new Response('rate limited', { status: 429 }); return new Response('{}', { status: 200 }); }) as any;
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok' } as any, fetcher);
  const r1 = await pay.access(2, rental.id, { poll: true });
  assert.equal(r1.status, 'rate_limited');
  assert.equal(calls, 1);
  // darhol qayta so'ralsa (tanaffusdan oldin) — Marketapp'ga yangi so'rov yubormay, saqlangan natijani qaytaradi
  const r2 = await pay.access(2, rental.id, { poll: true });
  assert.equal(r2.status, 'rate_limited');
  assert.equal(calls, 1);
});

test("markupPct: tur bo'yicha alohida foiz, bo'sh bo'lsa umumiy", () => {
  const svc = makeService(openDb(':memory:'));
  svc.run("INSERT INTO settings(key,value) VALUES('marketapp_markup','25'),('marketapp_markup_numbers','40')");
  assert.equal(markupPct(svc, 'gifts'), 25);
  assert.equal(markupPct(svc, 'numbers'), 40);
  assert.equal(markupPct(svc), 25);
});

test("gift ulanishi: havola bot chatiga ham boradi, chatdan tasdiqlansa server o'zi profilga chiqaradi; vaqti o'tsa aytadi", async () => {
  const { svc, sync, msgs, ma } = setup(() => [item('A', 1)]); await sync.sync(); svc.adjustBalance(2, 1_000_000, 't');
  const rental = svc.rent(2, svc.get<any>('SELECT id FROM listings LIMIT 1')!.id, 2); svc.run("UPDATE rentals SET status='active' WHERE id=?", rental.id);
  svc.run("INSERT INTO settings(key,value) VALUES(?,'1') ON CONFLICT(key) DO UPDATE SET value='1'", `ma_paid_${rental.id}`);
  let st: any = { status: 'waiting', link: 'https://t.me/oauth?startapp=a' }, code = 200, shown = 0; const sent: any[] = [];
  const f = (async (u: string) => { if (/display/.test(u)) { shown++; return new Response('{"displayed":"@ali"}'); } return /status/.test(u) ? new Response(JSON.stringify(st), { status: code }) : new Response('{"status":"waiting","link":"https://t.me/oauth?startapp=a"}'); }) as any;
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok' } as any, f, undefined, async (u, t, url) => { sent.push([u, url]); }, 20);
  const gap = () => svc.run("DELETE FROM settings WHERE key LIKE 'ma_lastpoll%' OR key LIKE 'ma_lastcall%'"), until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) { gap(); await new Promise(r => setTimeout(r, 15)); } };
  assert.equal((await pay.access(2, rental.id)).in_chat, true); assert.deepEqual(sent, [[2, 'https://t.me/oauth?startapp=a']]);
  gap(); await pay.access(2, rental.id); assert.equal(sent.length, 1, 'shu havola ikki marta yuborilmaydi'); gap(); await pay.access(2, rental.id, { chat: true }); assert.equal(sent.length, 2);
  st = { detail: 'Confirmation timed out. Connect again.' }; code = 400; await until(() => /vaqti o'tdi/.test(msgs.at(-1)![1])); assert.match(msgs.at(-1)![1], /vaqti o'tdi/);
  st = { status: 'confirmed' }; code = 200; gap(); await new Promise(r => setTimeout(r, 30)); await pay.access(2, rental.id, { chat: true }); await until(() => /profilingizga ulandi/.test(msgs.at(-1)![1])); assert.equal(shown, 1); assert.match(msgs.at(-1)![1], /ulandi/);
});

test("gift Fragment orqali ham ulanadi (Android): havola Marketapp'ga ketadi, xato tushunarli", async () => {
  const { svc, sync, msgs, ma } = setup(() => [item('A', 1)]); await sync.sync(); svc.adjustBalance(2, 1_000_000, 't');
  const rental = svc.rent(2, svc.get<any>('SELECT id FROM listings LIMIT 1')!.id, 2); svc.run("UPDATE rentals SET status='active' WHERE id=?", rental.id);
  svc.run("INSERT INTO settings(key,value) VALUES(?,'1') ON CONFLICT(key) DO UPDATE SET value='1'", `ma_paid_${rental.id}`);
  const got: any[] = []; let code = 200; const f = (async (u: string, i: any) => { got.push([u, i.body]); return new Response('{"status":"ok"}', { status: code }); }) as any;
  const pay = makeMarketPay(svc, ma, (u, t) => msgs.push([u, t]), [1], { MARKETAPP_TOKEN: 'tok' } as any, f);
  assert.equal((await pay.access(2, rental.id, { link: 'tc://?v=2&id=abc' })).connected, true); assert.match(got[0][0], /\/tonconnect\/$/); assert.match(got[0][1], /tc:/);
  await assert.rejects(pay.access(2, rental.id, { link: 'salom' }), /noto'g'ri/); code = 400; await assert.rejects(pay.access(2, rental.id, { link: 'tc://x' }), /Copy Link/);
  await assert.rejects(pay.access(3, rental.id, { link: 'tc://x' }), /topilmadi/);
});

test("ega TON'ni kursdan 1 400 so'm qimmat olsa, ijara narxi kurs + 1 400 dan, kurs bilan birga yuradi", async () => {
  const { costRate } = await import('../server/marketapp.ts');
  const svc = makeService(openDb(':memory:')), put = (v: number) => svc.run("INSERT INTO settings(key,value) VALUES('ton_buy_add',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", String(v));
  assert.equal(costRate(svc, 8600), 8600); put(1400); assert.equal(costRate(svc, 8600), 10000); assert.equal(costRate(svc, 7000), 8400, 'tushsa birga tushadi'); assert.equal(costRate(svc, 0), 0, 'kurs noma\'lum'); put(0);
  // 0.2 TON/kun, ustama 25%: bozorda 8600 -> 2200, 1 400 qo'shilsa 10000 -> 2500
  svc.upsertUser({ id: 1, first_name: 'A' });
  const item = { nft_address: 'EQx', nft_name: 'Gift #1', price_per_day: '200000000', min_duration: 86400, max_duration: 30 * 86400, attributes: [] };
  const ma = { enabled: true, list: async (k: string) => ({ items: k === 'gifts' ? [item] : [], cursor: null }) } as any, sync = makeMarketSync(svc, ma, () => {}, { rate: async () => 8600 });
  const price = () => svc.get<any>("SELECT price_per_day p FROM listings WHERE kind='gift'")?.p;
  await sync.sync(); assert.equal(price(), 2200); put(1400); await sync.sync(); assert.equal(price(), 2500);
});

test("Stars: Pro alohida 2%, Pro'siz 7%; Premium umumiy foizda qoladi, tannarxga ega farqi (1 500) kiradi", async () => {
  const { resetRateCache } = await import('../server/marketapp.ts'), real = globalThis.fetch;
  const svc = makeService(openDb(':memory:')), put = (k: string, v: number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?)', k, String(v));
  globalThis.fetch = (async () => Response.json({ rates: { TON: { prices: { UZS: 8500 } } } })) as any; resetRateCache();
  try {
    const f = (async (u: any) => Response.json(String(u).includes('stars') ? { ton: 10 } : { months3: { ton: 10 } })) as any;
    const pay = makeMarketPay(svc, { enabled: true } as any, () => {}, [1], { MARKETAPP_TOKEN: 'tok' } as any, f);
    for (const [k, v] of [['ton_buy_add', 1500], ['frag_markup_stars', 7], ['frag_markup', 15]] as const) put(k, v);
    assert.equal(await pay.fragSom('stars', 500), 107_000); assert.equal(await pay.fragSom('stars', 500, true), 105_000, "alohida foiz bo'sh: umumiy Pro foizi");
    put('frag_pro_stars', 2); assert.equal(await pay.fragSom('stars', 500, true), 102_000);
    assert.equal(await pay.fragSom('premium', 3, true), 105_000); assert.equal(await pay.fragCost('stars', 500), 100_000);
  } finally { globalThis.fetch = real; resetRateCache(); }
});
