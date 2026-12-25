import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { buildApi } from '../server/api.ts';
import { signInitData } from '../server/auth.ts';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.MANUAL_TOPUP = "1";
import { Address } from '@ton/core';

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
  assert.equal(svc.user(2)!.balance, tu.amount - 3219);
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

test('admin: banners, image upload, listing edit/delete, bulk import', async () => {
  const svc = makeService(openDb(':memory:'));
  const dir = mkdtempSync(join(tmpdir(), 'up-'));
  const app = buildApi(svc, '/nonexistent', dir);
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  await app.inject({ url: '/api/me', headers: as(1) });
  const tok = (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token;
  const H = { authorization: 'Bearer ' + tok };
  const post = (url: string, payload: unknown) => app.inject({ method: 'POST', url: '/api/admin' + url, headers: H, payload: payload as any });

  // upload: real 1x1 PNG accepted, junk rejected
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const up = await post('/upload', { data: png + 'A'.repeat(200) });
  assert.equal(up.statusCode, 400);
  const bad = await post('/upload', { data: 'data:image/png;base64,' + Buffer.alloc(300, 1).toString('base64') });
  assert.equal(bad.statusCode, 400);
  const big = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 1)]).toString('base64');
  const ok = await post('/upload', { data: 'data:image/png;base64,' + big });
  assert.equal(ok.statusCode, 200);
  const url = ok.json().url as string;
  assert.match(url, /^\/uploads\/[a-f0-9]+\.png$/);
  assert.equal((await app.inject({ url })).statusCode, 200);

  // banners: public sees only active, ordered; validation
  assert.equal((await post('/banners', { title: '' })).statusCode, 400);
  assert.equal((await post('/banners', { title: 'x', image_url: 'javascript:alert(1)' })).statusCode, 400);
  const b1 = (await post('/banners', { title: 'Birinchi', subtitle: 'a', color: 'pink', link_kind: 'gift', image_url: url })).json();
  const b2 = (await post('/banners', { title: 'Ikkinchi' })).json();
  await post(`/banners/${b2.id}/move`, { dir: 'up' });
  let pub = (await app.inject({ url: '/api/banners', headers: as(2) })).json();
  assert.deepEqual(pub.map((b: any) => b.title), ['Ikkinchi', 'Birinchi']);
  await post(`/banners/${b2.id}`, { title: 'Ikkinchi', active: false });
  pub = (await app.inject({ url: '/api/banners', headers: as(2) })).json();
  assert.deepEqual(pub.map((b: any) => b.title), ['Birinchi']);
  assert.equal((await app.inject({ url: '/api/admin/banners' })).statusCode, 401);
  await post(`/banners/${b1.id}/delete`, {});

  // bulk import + edit + delete
  const bulk = (await post('/listings/bulk', { kind: 'username', lines: '@alpha - 5000\n@beta 7 000\nbad line\n@gamma|1200' })).json();
  assert.equal(bulk.added, 3); assert.equal(bulk.errors.length, 1);
  const list = (await app.inject({ url: '/api/admin/listings', headers: H })).json();
  const a = list.find((l: any) => l.title === '@beta'); assert.equal(a.price_per_day, 7000);
  const ed = await post(`/listings/${a.id}`, { price_per_day: 9000, color: '#112233', nft_url: 'https://fragment.com/username/beta', image_url: url });
  assert.equal(ed.statusCode, 200);
  assert.equal(ed.json().price_per_day, 9000); assert.equal(ed.json().image_url, url);
  assert.equal(JSON.parse(ed.json().meta).nft_url, 'https://fragment.com/username/beta');
  assert.equal((await post(`/listings/${a.id}`, { nft_url: 'javascript:1' })).statusCode, 400);
  assert.equal((await post(`/listings/${a.id}/delete`, {})).statusCode, 200);
  assert.equal(existsSync(dir), true);
});

test('channel gate blocks rent/topup until subscribed; admin settings save card and channels', async () => {
  const { svc, as } = setup();
  let member = false;
  const app = buildApi(svc, '/nonexistent', undefined, async () => member);
  const tok = (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token;
  const H = { authorization: `Bearer ${tok}` };
  assert.equal((await app.inject({ url: '/api/gate', headers: as(2) })).json().ok, true, 'no channels configured -> open');
  const st = await app.inject({ method: 'POST', url: '/api/admin/settings', headers: H, payload: { required_channels: 'chan_one, @chan_two', card_number: '8600 1234 5678 9012', card_holder: 'Test' } });
  assert.equal(st.json().required_channels, 'chan_one, @chan_two');
  assert.equal((await app.inject({ method: 'POST', url: '/api/admin/settings', headers: H, payload: { card_number: 'abc' } })).statusCode, 400);
  const g = (await app.inject({ url: '/api/gate', headers: as(2) })).json();
  assert.equal(g.ok, false); assert.deepEqual(g.channels.map((c: any) => c.name), ['@chan_one', '@chan_two']);
  assert.equal((await app.inject({ method: 'POST', url: '/api/topup', headers: as(2), payload: { amount: 5000 } })).statusCode, 403);
  member = true;
  await new Promise(r => setTimeout(r, 3100)); // negative cache expires
  const t = (await app.inject({ method: 'POST', url: '/api/topup', headers: as(2), payload: { amount: 5000 } })).json();
  assert.equal(t.card.number, '8600 1234 5678 9012'); assert.equal(t.amount, 5000 + t.tail);
});

test('users list items by sending the NFT to the bot wallet; owner can take it back', async () => {
  const MY = '0:' + '1'.repeat(64), NFT = '0:' + '2'.repeat(64), SENT: any[] = [];
  const owners: Record<string, string> = { [NFT]: '0:' + '9'.repeat(64) };
  const ton: any = {
    address: 'UQBot', sameAddress: (a: string) => a === MY,
    nftInfo: async (n: string) => ({ owner: owners[Address.parse(n).toRawString()], name: '@nftuser' }),
    transferNft: async (n: string, to: string) => { SENT.push([n, to]); },
  };
  const svc = makeService(openDb(':memory:'));
  const app = buildApi(svc, '/nonexistent', undefined, undefined, ton);
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  const post = (url: string, id: number, payload: any) => app.inject({ method: 'POST', url: '/api' + url, headers: as(id), payload });
  assert.equal((await app.inject({ url: '/api/me', headers: as(2) })).json().canList, false); // o'zi yoqilmaguncha yo'q
  svc.run("INSERT INTO settings(key,value) VALUES('p2p_on','1')");
  const asked: any[] = []; svc.hooks.listing = x => asked.push(x);
  assert.equal((await app.inject({ url: '/api/me', headers: as(2) })).json().canList, true);
  assert.equal((await post('/my/listings', 2, { kind: 'username', title: '@x', price_per_day: 500 })).statusCode, 403); // no manual listing for users
  assert.equal((await app.inject({ url: '/api/my/deposit', headers: as(2) })).json().address, 'UQBot');
  const hint = (await app.inject({ url: '/api/my/price-hint?kind=username', headers: as(2) })).json();
  assert.equal(hint.ownerPct, 80); // odamlar e'loni: bot 20%
  const addr = Address.parse(NFT).toString();
  const body = { nft: addr, kind: 'username', price_per_day: hint.suggested };
  assert.equal((await post('/my/listings/nft', 2, body)).statusCode, 409); // still owned by somebody else
  owners[NFT] = MY; // the user sent it to the bot wallet
  const ok = await post('/my/listings/nft', 2, body);
  assert.equal(ok.statusCode, 200);
  const l = ok.json(); assert.equal(l.owner_id, 2); assert.equal(l.title, '@nftuser'); assert.equal(JSON.parse(l.meta).auto, true);
  // NFT'ni kim yuborgani isbotlanmagan: admin tasdiqlamaguncha bozorda yo'q, yechib ham, yoqib ham bo'lmaydi
  assert.equal(asked.length, 1); assert.equal(asked[0].owner_id, 2); assert.equal(svc.get<any>('SELECT status s FROM listings WHERE id=?', l.id).s, 'hidden');
  assert.equal((await post(`/my/listings/${l.id}/withdraw`, 2, { to: addr })).statusCode, 409);
  assert.equal((await app.inject({ method: 'PATCH', url: `/api/my/listings/${l.id}`, headers: as(2), payload: { status: 'active' } })).statusCode, 409); assert.equal(SENT.length, 0);
  svc.reviewListing(l.id, true); assert.throws(() => svc.reviewListing(l.id, true), /ko'rilgan/);
  assert.equal((await post('/my/listings/nft', 3, body)).statusCode, 409); // same NFT cannot be listed twice
  // egasi tasdiqdan keyin nomini o'zgartira olmaydi, muddat o'z holicha qoladi, admin yashirganini yoqa olmaydi
  const patch = (payload: any) => app.inject({ method: 'PATCH', url: `/api/my/listings/${l.id}`, headers: as(2), payload }), row = () => svc.get<any>('SELECT * FROM listings WHERE id=?', l.id);
  svc.run('UPDATE listings SET min_days=3, max_days=9 WHERE id=?', l.id);
  assert.equal((await patch({ title: '@durov', image_url: 'https://x.y/z.png', status: 'hidden' })).statusCode, 200);
  assert.deepEqual([row().title, row().image_url, row().min_days, row().max_days, row().status], ['@nftuser', null, 3, 9, 'hidden']);
  const H = { authorization: `Bearer ${(await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token}` };
  const hide = (hidden: boolean) => app.inject({ method: 'POST', url: `/api/admin/listings/${l.id}/hide`, headers: H, payload: { hidden } });
  assert.equal((await hide(true)).statusCode, 200); assert.equal((await patch({ status: 'active' })).statusCode, 403); assert.equal(row().status, 'hidden');
  assert.equal((await hide(false)).statusCode, 200); assert.equal(row().status, 'active'); svc.run('UPDATE listings SET min_days=1, max_days=30 WHERE id=?', l.id);
  // cannot take it back while rented
  svc.upsertUser({ id: 3, first_name: 'R' }); svc.adjustBalance(3, 100000, 't');
  const r = svc.rent(3, l.id, 1);
  assert.equal((await post(`/my/listings/${l.id}/withdraw`, 2, { to: addr })).statusCode, 400);
  // egasi o'zi «topshirdim» deb, muddat tugamasdan pulni ololmaydi
  assert.equal((await post(`/rentals/${r.id}/delivered`, 2, {})).statusCode, 409);
  svc.confirmDelivered(r.id, 'admin'); assert.equal((await post(`/rentals/${r.id}/returned`, 2, {})).statusCode, 409); assert.equal(svc.user(2)!.balance, 0);
  svc.run("UPDATE rentals SET status='pending' WHERE id=?", r.id);
  svc.cancelRental(r.id, 'admin');
  assert.equal((await post(`/my/listings/${l.id}/withdraw`, 3, { to: addr })).statusCode, 404); // not the owner
  assert.equal((await post(`/my/listings/${l.id}/withdraw`, 2, { to: 'bad' })).statusCode, 400);
  assert.equal((await post(`/my/listings/${l.id}/withdraw`, 2, { to: addr })).statusCode, 200);
  assert.equal(SENT.length, 1); assert.equal(svc.get<any>('SELECT status FROM listings WHERE id=?', l.id).status, 'hidden');
  assert.equal((await app.inject({ method: 'PATCH', url: `/api/my/listings/${l.id}`, headers: as(2), payload: { status: 'active' } })).statusCode, 400);
  assert.equal((await hide(false)).statusCode, 409); assert.equal(row().status, 'hidden'); // egasiga qaytgan narsa bozorga chiqmaydi
  // admin can switch user listings off
  svc.run("UPDATE settings SET value='0' WHERE key='p2p_on'");
  assert.equal((await app.inject({ url: '/api/me', headers: as(2) })).json().canList, false);
  assert.equal((await post('/my/listings/nft', 2, body)).statusCode, 403);
});

test('admin: analytics, user card and broadcast (validation, audience, test mode)', async () => {
  const sent: [number, string][] = [];
  const svc = makeService(openDb(':memory:'), (u, t) => sent.push([u, t]));
  const app = buildApi(svc, '/nonexistent');
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  await app.inject({ url: '/api/me', headers: as(2) }); await app.inject({ url: '/api/me', headers: as(3) });
  assert.equal((await app.inject({ url: '/api/admin/analytics' })).statusCode, 401);
  const tok = (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token;
  const H = { authorization: `Bearer ${tok}` };
  const an = (await app.inject({ url: '/api/admin/analytics', headers: H })).json();
  assert.equal(an.series.length, 30); assert.deepEqual([an.periods.d7.starts, an.periods.d7.users, an.periods.d7.only], [2, 0, 0], "kanal hali tekshirilmagan"); { const ids = svc.all<any>("SELECT id FROM users ORDER BY id").map(x => x.id); assert.equal(ids.length, 2); svc.setMember(ids[0], true); svc.setMember(ids[1], false); } { const p = svc.analytics().periods.d7; assert.deepEqual([p.users, p.starts, p.only], [1, 2, 1]); }
  assert.equal((await app.inject({ url: '/api/admin/users/2', headers: H })).json().user.id, 2);
  assert.equal((await app.inject({ url: '/api/admin/users/999', headers: H })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: '/api/admin/broadcast', headers: H, payload: { text: 'x' } })).statusCode, 400);
  const t = await app.inject({ method: 'POST', url: '/api/admin/broadcast', headers: H, payload: { text: 'Salom test', test: true } });
  assert.equal(t.json().queued, 1);
  await new Promise(r => setTimeout(r, 200));
  assert.deepEqual(sent, [[1, 'Salom test']]);
  const all = await app.inject({ method: 'POST', url: '/api/admin/broadcast', headers: H, payload: { text: 'Hammaga salom', audience: 'all' } });
  assert.equal(all.json().queued, 2);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(sent.filter(s => s[1] === 'Hammaga salom').length, 2);
});

test('admin: reset needs the one-time code', async () => {
  const sent: [number, string][] = [];
  const svc = makeService(openDb(':memory:'), (u, t) => sent.push([u, t]));
  const app = buildApi(svc, '/nonexistent');
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  await app.inject({ url: '/api/me', headers: as(2) });
  svc.adjustBalance(2, 5000, 'x');
  const tok = (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token;
  const H = { authorization: `Bearer ${tok}` };
  const post = (url: string, payload: any = {}) => app.inject({ method: 'POST', url: '/api/admin' + url, headers: H, payload });
  assert.equal((await post('/reset/confirm', { code: '123456' })).statusCode, 400);
  assert.equal((await post('/reset/request')).statusCode, 200);
  const code = /: (\d{6})/.exec(sent.at(-1)![1])![1];
  assert.equal(sent.at(-1)![0], 1);
  assert.equal((await post('/reset/confirm', { code: code === '000000' ? '111111' : '000000' })).statusCode, 400);
  assert.equal(svc.user(2)!.balance, 5000);
  assert.equal((await post('/reset/confirm', { code })).statusCode, 200);
  assert.equal(svc.user(2)!.balance, 0);
  assert.equal((await post('/reset/confirm', { code })).statusCode, 400);
});

test('admin: listing deposit (garov) flows through quote/rent, and admin can forfeit it on dispute', async () => {
  const { app, as, svc } = setup();
  await app.inject({ url: '/api/me', headers: as(1) }); // owner (admin)
  await app.inject({ url: '/api/me', headers: as(2) }); // renter
  const tok = (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token;
  const H = { authorization: `Bearer ${tok}` };
  const l = (await app.inject({ method: 'POST', url: '/api/admin/listings', headers: H, payload: { kind: 'gift', title: 'Bear', price_per_day: 100, min_days: 1, max_days: 10, owner_id: 1, deposit: 15000 } })).json();
  assert.equal(JSON.parse(l.meta).deposit, 15000);
  svc.adjustBalance(2, 100000, 't');
  const q = (await app.inject({ url: `/api/quote?listing=${l.id}&days=2`, headers: as(2) })).json();
  assert.equal(q.deposit, 15000);
  const r = (await app.inject({ method: 'POST', url: '/api/rent', headers: as(2), payload: { listing: l.id, days: 2 } })).json();
  assert.equal(r.deposit, 15000);
  assert.equal((await app.inject({ method: 'POST', url: `/api/admin/rentals/${r.id}/forfeit-deposit`, headers: H })).statusCode, 400); // still pending
  await app.inject({ method: 'POST', url: `/api/rentals/${r.id}/delivered`, headers: as(1) });
  const before = svc.user(1)!.balance;
  const closed = (await app.inject({ method: 'POST', url: `/api/admin/rentals/${r.id}/forfeit-deposit`, headers: H })).json();
  assert.equal(closed.status, 'returned');
  assert.equal(svc.user(1)!.balance, before + Math.floor(200 * 0.6) + 15000);
});

test('admin: gift listing model/backdrop/symbol are stored and editable, and show up for shoppers to filter by', async () => {
  const { app, as } = setup();
  await app.inject({ url: '/api/me', headers: as(1) });
  const tok = (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token;
  const H = { authorization: `Bearer ${tok}` };
  const l = (await app.inject({ method: 'POST', url: '/api/admin/listings', headers: H, payload: { kind: 'gift', title: 'Wreath', price_per_day: 100, min_days: 1, max_days: 10, owner_id: 1, model: 'Sprinkles', backdrop: 'Blue', symbol: 'Star' } })).json();
  assert.deepEqual(JSON.parse(l.meta), { model: 'Sprinkles', backdrop: 'Blue', symbol: 'Star' });
  const found = (await app.inject({ url: '/api/listings', headers: as(1) })).json().find((x: any) => x.id === l.id);
  assert.deepEqual(found.meta, { model: 'Sprinkles', backdrop: 'Blue', symbol: 'Star' });
  const edited = (await app.inject({ method: 'POST', url: `/api/admin/listings/${l.id}`, headers: H, payload: { model: '' } })).json();
  assert.equal(JSON.parse(edited.meta).model, undefined);
  assert.equal(JSON.parse(edited.meta).backdrop, 'Blue');
});

test('chat: user writes, admin sees and replies, media is validated, presence and unread work', async () => {
  const notes: string[] = [];
  const svc = makeService(openDb(':memory:'), (u, t) => notes.push(u + ':' + t));
  const dir = mkdtempSync(join(tmpdir(), 'chat-'));
  const app = buildApi(svc, '/nonexistent', dir);
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  await app.inject({ url: '/api/me', headers: as(2) });
  const H = { authorization: 'Bearer ' + (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token };

  assert.equal((await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { text: '   ' } })).statusCode, 400);
  const sent = await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { text: 'Salom admin' } });
  assert.equal(sent.statusCode, 200);
  assert.equal(sent.json().messages.length, 1);
  assert.equal(sent.json().adminOnline, false);
  assert.ok(notes.some(n => n.startsWith('1:') && n.includes('Salom admin')), 'admin is told about the message');

  const threads = (await app.inject({ url: '/api/admin/chat', headers: H })).json();
  assert.equal(threads.length, 1);
  assert.equal(threads[0].unread, 1);
  assert.equal((await app.inject({ url: '/api/admin/stats', headers: H })).json().unreadChat, 1);
  const th = (await app.inject({ url: '/api/admin/chat/2', headers: H })).json();
  assert.equal(th.messages[0].body, 'Salom admin');
  assert.equal((await app.inject({ url: '/api/admin/chat', headers: H })).json()[0].unread, 0);

  // admin is "online" for the user right after touching the panel
  assert.equal((await app.inject({ url: '/api/chat', headers: as(2) })).json().adminOnline, true);
  assert.equal((await app.inject({ url: '/api/me', headers: as(2) })).json().chatUnread, 0);
  assert.equal((await app.inject({ method: 'POST', url: '/api/admin/chat/2', headers: H, payload: { text: 'Labbay' } })).statusCode, 200);
  assert.equal((await app.inject({ url: '/api/me', headers: as(2) })).json().chatUnread, 1);
  const mine = (await app.inject({ url: '/api/chat', headers: as(2) })).json();
  assert.deepEqual(mine.messages.map((m: any) => [m.from_admin, m.body]), [[0, 'Salom admin'], [1, 'Labbay']]);
  assert.equal((await app.inject({ url: '/api/me', headers: as(2) })).json().chatUnread, 0);
  assert.ok(notes.some(n => n.startsWith('2:') && n.includes('Labbay')), 'user is told about the reply');

  // media: voice and video stored, junk and wrong types rejected, other users cannot read this thread
  const b64 = (n: number) => Buffer.alloc(n, 7).toString('base64');
  const voice = await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { mime: 'audio/webm;codecs=opus', data: b64(2000) } });
  assert.equal(voice.statusCode, 200);
  const vm = voice.json().messages.at(-1);
  assert.equal(vm.kind, 'voice');
  assert.ok(/^\/uploads\/[a-f0-9]+\.webm$/.test(vm.media_url) && existsSync(join(dir, vm.media_url.slice(9))));
  assert.equal((await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { mime: 'video/mp4', data: b64(3000), text: 'qarang' } })).json().messages.at(-1).kind, 'video');
  for (const bad of [{ mime: 'text/html', data: b64(500) }, { mime: 'image/png', data: b64(500) }, { mime: 'audio/webm', data: 'not base64!' }, { mime: 'audio/webm', data: b64(4 << 20) }])
    assert.equal((await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: bad })).statusCode, 400, JSON.stringify(bad).slice(0, 40));
  assert.equal((await app.inject({ url: '/api/chat', headers: as(3) })).json().messages.length, 0);
  assert.equal((await app.inject({ url: '/api/admin/chat' })).statusCode, 401);
});

test('chat: admin profile (name, avatar) from settings and last-seen reach the user', async () => {
  const svc = makeService(openDb(':memory:'));
  const app = buildApi(svc, '/nonexistent', mkdtempSync(join(tmpdir(), 'chat-')));
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  const H = { authorization: 'Bearer ' + (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token };
  const first = (await app.inject({ url: '/api/chat', headers: as(2) })).json();
  assert.deepEqual([first.admin.name, first.admin.avatar, first.admin.online, first.admin.seen], ['Admin', null, false, 0]);

  assert.equal((await app.inject({ method: 'POST', url: '/api/admin/settings', headers: H, payload: { admin_avatar: 'javascript:alert(1)' } })).statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: '/api/admin/settings', headers: H, payload: { admin_name: 'Aziz', admin_avatar: '/uploads/abcdef0123456789.jpg' } })).statusCode, 200);
  const after = (await app.inject({ url: '/api/chat', headers: as(2) })).json();
  assert.deepEqual([after.admin.name, after.admin.avatar, after.admin.online], ['Aziz', '/uploads/abcdef0123456789.jpg', true]);
  assert.ok(Math.abs(after.admin.seen - Date.now() / 1000) < 5, 'last seen is when the admin last touched the panel');
  assert.ok(Number(svc.textSetting('admin_seen')) > 0, 'last seen survives a restart');
});

test('chat: photos, voice and video are forwarded to Telegram as real media (both directions)', async () => {
  const sent: any[] = [], notes: string[] = [];
  const svc = makeService(openDb(':memory:'), (u, t) => notes.push(u + ':' + t));
  const dir = mkdtempSync(join(tmpdir(), 'chat-'));
  const app = buildApi(svc, '/nonexistent', dir, undefined, undefined, async (uid, kind, file, caption) => { sent.push({ uid, kind, file, caption, exists: existsSync(file) }); });
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  const H = { authorization: 'Bearer ' + (await app.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token };
  await app.inject({ url: '/api/me', headers: as(2) });
  const b64 = Buffer.alloc(2000, 7).toString('base64');

  await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { mime: 'audio/mp4', data: b64 } });
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].uid, sent[0].kind, sent[0].exists], [1, 'voice', true]);
  assert.ok(sent[0].file.startsWith(dir) && sent[0].file.endsWith('.m4a'));
  assert.ok(sent[0].caption.includes('U2'));
  assert.equal(notes.length, 0, 'media goes as media, not as a text note');

  await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { text: 'matn' } });
  assert.equal(sent.length, 1);
  assert.ok(notes.some(n => n.includes('matn')), 'plain text stays a text note');

  await app.inject({ method: 'POST', url: '/api/admin/chat/2', headers: H, payload: { mime: 'video/mp4', data: b64, text: 'mana' } });
  assert.deepEqual([sent[1].uid, sent[1].kind, sent[1].exists], [2, 'video', true]);
  assert.ok(sent[1].caption.includes('mana'));
});

test('chat: a WebM voice message is converted to a universally playable .m4a when ffmpeg is installed', async t => {
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'ff-')), webm = join(dir, 's.webm');
  const mk = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'libopus', webm]);
  if (mk.status !== 0) return t.skip('ffmpeg yo\'q');
  const { readFileSync } = await import('node:fs');
  const svc = makeService(openDb(':memory:'));
  const app = buildApi(svc, '/nonexistent', dir);
  const as = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
  const r = await app.inject({ method: 'POST', url: '/api/chat', headers: as(2), payload: { mime: 'audio/webm;codecs=opus', data: readFileSync(webm).toString('base64') } });
  assert.equal(r.statusCode, 200);
  const m = r.json().messages.at(-1);
  assert.ok(m.media_url.endsWith('.m4a'), m.media_url);
  const file = join(dir, m.media_url.slice('/uploads/'.length));
  assert.ok(existsSync(file) && !existsSync(file.replace(/\.m4a$/, '.webm')), 'original removed, converted kept');
  assert.equal(readFileSync(file).subarray(4, 8).toString(), 'ftyp', 'a real MP4/M4A container');
});

test('marketapp client: sends raw token header, parses list, errors without token', async () => {
  const { makeMarketapp } = await import('../server/marketapp.ts');
  let seen: any;
  const f = (async (url: string, init: any) => { seen = { url, auth: init.headers.Authorization }; return new Response(JSON.stringify({ cursor: null, items: [{ nft_address: 'EQx', nft_name: 'Gift #1', owner: 'o', attributes: [], min_duration: 86400, max_duration: 864000, price_per_day: '1500000000' }] }), { status: 200 }); }) as any;
  const m = makeMarketapp('tok123', f);
  const p = await m.list('gifts', { limit: 5, sort_by: 'price' });
  assert.equal(seen.auth, 'tok123'); // no "Bearer " prefix, per the API docs
  assert.match(seen.url, /\/v1\/rent\/gifts\/\?limit=5&sort_by=price$/);
  assert.equal(p.items[0].nft_name, 'Gift #1');
  await assert.rejects(makeMarketapp('', f).list('gifts'), /MARKETAPP_TOKEN/);
});

test("konkurs ulashish: rasm+matn+shaxsiy havola tayyorlanadi, xato bo'lsa oddiy matn qaytadi", async () => {
  const oldUrl = config.baseUrl; config.baseUrl = 'https://x.uz';
  try {
    let got: any, boom = false;
    const svc = makeService(openDb(':memory:'));
    const app = buildApi(svc, '/nonexistent', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, async (uid, r) => { if (boom) throw new Error('x'); got = { uid, r }; return 'pid'; });
    const go = async () => (await app.inject({ method: 'POST', url: '/api/ny/share', payload: {}, headers: { 'x-init-data': signInitData({ id: 7, first_name: 'A' }, config.botToken) } })).json();
    const a = await go();
    assert.equal(a.id, 'pid'); assert.equal(got.uid, 7); assert.equal(got.r.photo_url, 'https://x.uz/ny-share.jpg');
    assert.match(got.r.caption, /250 000 so'm/); assert.match(got.r.reply_markup.inline_keyboard[0][0].url, /ref_7$/); assert.doesNotMatch(a.text, /</);
    svc.run("INSERT INTO settings(key,value) VALUES('ny_p1','200000')"); await go();
    assert.equal(got.r.type, 'article', "sovrin o'zgarsa eski raqamli rasm ketmaydi"); assert.match(got.r.input_message_content.message_text, /320 000/);
    boom = true; const b = await go(); assert.equal(b.id, ''); assert.match(b.link, /ref_7$/);
  } finally { config.baseUrl = oldUrl; }
});
