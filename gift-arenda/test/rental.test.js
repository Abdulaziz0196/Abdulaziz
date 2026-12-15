'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.ADMIN_IDS = '9'; process.env.OPEN_MARKET = '1';
process.env.STAR_RATE = '1'; process.env.MIN_TOPUP = '1'; process.env.MIN_WITHDRAW = '1'; // 1 star = 1 so'm keeps the arithmetic readable
const { open } = require('../src/db');
const { fakeTg } = require('../src/tg');
const make = require('../src/service');
const makeBot = require('../src/bot');
const { verifyInitData, signInitData } = require('../src/auth');

const DAY = 86400e3;
function setup() {
  let t = Date.UTC(2026, 0, 1);
  const clock = { now: () => t, add: ms => { t += ms; } };
  const db = open(':memory:'), tg = fakeTg(), svc = make(db, tg, clock.now);
  const owner = { id: 1, first_name: 'Owner' }, renter = { id: 2, first_name: 'Renter' };
  svc.upsertUser(owner); svc.upsertUser(renter); svc.upsertUser({ id: 9, first_name: 'Admin' });
  svc.saveConnection(tg.connect(1)); svc.saveConnection(tg.connect(2));
  tg.acc(1).stars = 100; tg.acc(2).stars = 100;
  tg.addGift(1, { base: 'Lucky Duck', name: 'LuckyDuck-7', number: 7, model: 'Santa', backdrop: 'Ice', center: 1, edge: 2, cost: 25 });
  return { db, tg, svc, clock };
}
const credit = (svc, id, n) => svc.paid(id, { currency: 'XTR', total_amount: n, invoice_payload: `topup:${id}:${n}`, telegram_payment_charge_id: `c${id}${n}${Math.random()}` });
async function listGift(svc) {
  await svc.syncGifts(1);
  const l = svc.myListings(1)[0];
  return svc.saveListing(1, { id: l.id, price_per_day: 50, deposit: 100, max_days: 7 });
}

test('gift is delivered, then returned automatically and money settles', async () => {
  const { svc, tg, clock } = setup();
  const l = await listGift(svc);
  assert.equal(l.status, 'active');
  credit(svc, 2, 300);
  const r = await svc.rent(2, l.id, 2880);
  assert.equal(r.status, 'active');
  assert.equal(svc.user(2).balance, 300 - 100 - 100);
  assert.equal(tg.acc(2).gifts[0].gift.name, 'LuckyDuck-7');
  assert.equal(tg.acc(1).gifts.length, 0);
  assert.equal(tg.acc(1).stars, 75); // the owner's account paid the transfer
  await assert.rejects(svc.rent(2, l.id, 1440), /hozir ijaraga berilmaydi/);

  clock.add(2 * DAY - 30 * 60e3); await svc.tick();
  assert.ok(tg.sent.some(m => m.chat.id === 2 && /daqiqadan so'ng tugaydi/.test(m.text)));
  clock.add(31 * 60e3); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'returned');
  assert.equal(tg.acc(1).gifts[0].gift.name, 'LuckyDuck-7');
  assert.equal(svc.user(1).balance, 90);            // 100 minus 10% commission
  assert.equal(svc.user(2).balance, 200);           // deposit back
  assert.equal(svc.listing(l.id).status, 'active');
  // Rent again: the gift has a new owned_gift_id in the owner's account and is found by name.
  assert.equal((await svc.rent(2, l.id, 1440)).status, 'active');
});

test('renter without Business (no Premium) can rent a gift with a deposit and returns it by hand', async () => {
  const { svc, tg, clock } = setup();
  const l = await listGift(svc);
  svc.upsertUser({ id: 3, first_name: 'X' }); credit(svc, 3, 500);
  const r = await svc.rent(3, l.id, 1440);
  assert.equal(r.status, 'active');
  assert.equal(svc.rental(r.id).manual_return, 1);
  assert.equal(tg.acc(3).gifts.length, 1);                       // owner's bot delivered it
  clock.add(DAY + 1000); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'returning');            // no automatic take-back
  assert.equal((await svc.confirmManual(1, r.id, 'returned')).status, 'returned');
  assert.equal(svc.user(3).balance, 500 - 50);                    // deposit back, price paid
  tg.acc(1).gifts.push(...tg.acc(3).gifts.splice(0));              // the renter sent it back in Telegram
  // no deposit and no Business: refused
  svc.saveListing(1, { id: l.id, price_per_day: 50, deposit: 0, max_days: 7 });
  svc.upsertUser({ id: 4, first_name: 'Y' }); credit(svc, 4, 500);
  await assert.rejects(svc.rent(4, l.id, 1440), /Premium|Business/);
  svc.saveListing(1, { id: l.id, price_per_day: 50, deposit: 100, max_days: 7 });
  // not returned in time: deposit goes to the owner
  const r2 = await svc.rent(3, l.id, 1440);
  clock.add(DAY + 1000); await svc.tick();
  clock.add(25 * 3600e3); await svc.tick();
  assert.equal(svc.rental(r2.id).status, 'lost');
});

test('not enough balance changes nothing', async () => {
  const { svc } = setup();
  const l = await listGift(svc);
  credit(svc, 2, 120);
  await assert.rejects(svc.rent(2, l.id, 1440), /Balans yetarli emas/);
  assert.equal(svc.listing(l.id).status, 'active');
  assert.equal(svc.user(2).balance, 120);
});

test('failed delivery refunds the renter', async () => {
  const { svc, tg } = setup();
  const l = await listGift(svc);
  credit(svc, 2, 300);
  tg.acc(1).gifts = [];  // the owner gave the gift away meanwhile
  await assert.rejects(svc.rent(2, l.id, 1440), /Topshirib bo'lmadi/);
  assert.equal(svc.user(2).balance, 300);
  assert.equal(svc.listing(l.id).status, 'hidden');
});

test('renter disconnects: retries, then deposit goes to the owner after the grace period', async () => {
  const { svc, tg, clock } = setup();
  const l = await listGift(svc);
  credit(svc, 2, 300);
  const r = await svc.rent(2, l.id, 1440);
  const off = tg.connect(2, { enabled: false }); svc.saveConnection(off);
  clock.add(DAY + 1); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'overdue');
  // Renter reconnects in time: the next retry returns the gift.
  svc.saveConnection(tg.connect(2));
  clock.add(6 * 60e3); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'returned');

  const r2 = await svc.rent(2, l.id, 1440);
  svc.saveConnection(tg.connect(2, { enabled: false }));
  clock.add(DAY + 1); await svc.tick();
  clock.add(25 * 3600e3); await svc.tick();
  assert.equal(svc.rental(r2.id).status, 'lost');
  assert.equal(svc.listing(l.id).status, 'lost');
  assert.equal(svc.user(1).balance, 45 + 45 + 100);  // two 1-day incomes + forfeited deposit
});

test('extend adds days and charges', async () => {
  const { svc, clock } = setup();
  const l = await listGift(svc);
  credit(svc, 2, 400);
  const r = await svc.rent(2, l.id, 1440);
  const x = await svc.extend(2, r.id, 2 * 1440);
  assert.equal(x.end_at - x.start_at, 3 * DAY);
  assert.equal(svc.user(2).balance, 400 - 150 - 100);
  clock.add(3 * DAY); await svc.tick();
  assert.equal(svc.user(1).balance, 150 - 15);
});

test('manual username rental: owner confirms delivery and return', async () => {
  const { svc, clock } = setup();
  const l = svc.saveListing(1, { kind: 'username', title: '@coolname', price_per_day: 10, deposit: 0, max_days: 5 });
  assert.equal(l.delivery, 'manual');
  credit(svc, 2, 100);
  const r = await svc.rent(2, l.id, 4320);
  assert.equal(r.status, 'awaiting_owner');
  await assert.rejects(svc.confirmManual(2, r.id, 'delivered'), /Faqat egasi/);
  assert.equal((await svc.confirmManual(1, r.id, 'delivered')).status, 'active');
  clock.add(3 * DAY); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'returning');
  await svc.confirmManual(1, r.id, 'returned');
  assert.equal(svc.rental(r.id).status, 'returned');
  assert.equal(svc.user(1).balance, 27);
});

test('manual rental is cancelled and refunded if the owner never delivers', async () => {
  const { svc, clock } = setup();
  const l = svc.saveListing(1, { kind: 'number', title: '+888 1234 5678', price_per_day: 10, deposit: 5 });
  credit(svc, 2, 100);
  const r = await svc.rent(2, l.id, 2880);
  clock.add(25 * 3600e3); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'cancelled');
  assert.equal(svc.user(2).balance, 100);
  assert.equal(svc.listing(l.id).status, 'active');
});

test('stars payment is credited once and withdrawals reserve the balance', async () => {
  const { svc } = setup();
  const sp = { currency: 'XTR', total_amount: 200, invoice_payload: 'topup:2:200', telegram_payment_charge_id: 'ch1' };
  assert.equal(svc.paid(2, sp), true);
  assert.equal(svc.paid(2, sp), false);
  assert.equal(svc.paid(2, { ...sp, telegram_payment_charge_id: 'ch2', invoice_payload: 'topup:1:200' }), false);
  assert.equal(svc.user(2).balance, 200);
  const w = svc.withdraw(2, 150, '@renter');
  assert.equal(svc.user(2).balance, 50);
  svc.adminWithdrawal(w.id, 'rejected');
  assert.equal(svc.user(2).balance, 200);
});

test('bot handles business connection, pre-checkout and payment updates', async () => {
  const { svc, tg } = setup();
  const bot = makeBot(svc, tg);
  await bot.handle({ business_connection: tg.connect(5) });
  assert.equal(svc.connection(5).can_transfer, 1);
  await bot.handle({ pre_checkout_query: { id: 'q', from: { id: 5 }, currency: 'XTR', total_amount: 50, invoice_payload: 'topup:5:50' } });
  assert.equal(tg.sent.at(-1).precheckout.ok, true);
  await bot.handle({ message: { chat: { id: 5, type: 'private' }, from: { id: 5, first_name: 'U' }, successful_payment: { currency: 'XTR', total_amount: 50, invoice_payload: 'topup:5:50', telegram_payment_charge_id: 'z' } } });
  assert.equal(svc.user(5).balance, 50);
});

test('initData signature check', () => {
  const tok = '123:ABC', u = { id: 42, first_name: 'A' };
  const s = signInitData(u, tok);
  assert.equal(verifyInitData(s, tok, 3600).id, 42);
  assert.equal(verifyInitData(s, '123:XYZ', 3600), null);
  assert.equal(verifyInitData(s.replace('42', '43'), tok, 3600), null);
  assert.equal(verifyInitData(signInitData(u, tok, 1000), tok, 3600), null);
});

test('website login through the bot: code, approval, session, logout', async () => {
  const { svc, tg, clock } = setup();
  const bot = makeBot(svc, tg);
  const { code } = svc.startLogin();
  assert.deepEqual(svc.checkLogin(code), { pending: true });
  await bot.handle({ message: { chat: { id: 2, type: 'private' }, from: { id: 2, first_name: 'Renter' }, text: `/start login_${code}` } });
  assert.match(tg.sent.at(-1).text, /Saytga kirdingiz/);
  const { token } = svc.checkLogin(code);
  assert.equal(svc.userByToken(token).id, 2);
  assert.throws(() => svc.checkLogin(code), /eskirdi/);          // single use
  assert.equal(svc.approveLogin(code, { id: 3 }), false);
  svc.logout(token);
  assert.equal(svc.userByToken(token), null);
  const late = svc.startLogin();
  clock.add(11 * 60e3);
  assert.equal(svc.approveLogin(late.code, { id: 2, first_name: 'R' }), false);
});

test('favorites toggle and owner income stats', async () => {
  const { svc, clock } = setup();
  const l = await listGift(svc);
  assert.equal(svc.toggleFavorite(2, l.id).favorite, true);
  assert.deepEqual(svc.favoriteIds(2), [l.id]);
  assert.equal(svc.favorites(2)[0].title, l.title);
  assert.equal(svc.toggleFavorite(2, l.id).favorite, false);
  credit(svc, 2, 300);
  await svc.rent(2, l.id, 1440);
  clock.add(DAY + 1); await svc.tick();
  const st = svc.myStats(1);
  assert.equal(st.series.length, 14);
  assert.equal(st.total, 45);
  assert.equal(st.series.at(-1).amount, 45);
  assert.equal(svc.publicStats().rentals, 1);
});

test('referral: inviter gets a share of the platform fee; weekly top shows rank', async () => {
  const { svc, tg, clock } = setup();
  svc.upsertUser({ id: 5, first_name: 'Inviter' });
  const bot = makeBot(svc, tg);
  await bot.handle({ update_id: 1, message: { message_id: 1, chat: { id: 2, type: 'private' }, from: { id: 2, first_name: 'Renter' }, text: '/start ref_5' } });
  assert.equal(svc.user(2).ref_by, 5);
  assert.equal(svc.setRef(2, 9), false);                         // only once
  const l = await listGift(svc);
  credit(svc, 2, 300);
  await svc.rent(2, l.id, 2880);                                    // price 100, fee 10
  clock.add(2 * DAY + 60e3); await svc.tick();
  assert.equal(svc.user(5).balance, 2);                           // 20% of 10
  assert.deepEqual([svc.refInfo(5).invited, svc.refInfo(5).earned], [1, 2]);
  assert.equal(svc.setRef(2, 5), false);
  const t = svc.top('week', 2);
  assert.equal(t.renters[0].id, 2);
  assert.deepEqual(t.me, { rank: 1, spent: 100, need: 0 });
  assert.equal(svc.top('week', 5).me.need, 1);                 // top 10 still has room
  clock.add(8 * DAY);
  assert.equal(svc.top('week', 2).renters.length, 0);
  assert.equal(svc.top('all', 2).renters.length, 1);
});

test('services: Telegram gift and Premium paid from balance, refund when Telegram refuses', async () => {
  const { svc, tg } = setup();
  svc.upsertUser({ id: 7, first_name: 'Friend', username: 'friend' });
  const s = await svc.services();
  const g = s.gifts[0];
  assert.equal(g.price, Math.ceil(g.stars * 110 / 100 / 100) * 100);
  credit(svc, 2, 2000);
  await svc.buyService(2, { kind: 'gift', giftId: g.id, to: '@Friend', text: 'Tabriklayman' });
  assert.ok(tg.sent.some(m => m.gift && m.gift.user_id === 7 && m.gift.gift_id === g.id));
  assert.equal(svc.user(2).balance, 2000 - g.price);
  await assert.rejects(svc.buyService(2, { kind: 'gift', giftId: g.id, to: 'nobody' }), /botni ishga tushirmagan/);
  const b = svc.user(2).balance;
  await svc.buyService(2, { kind: 'premium', months: 3 });
  assert.ok(tg.sent.some(m => m.premium && m.premium.user_id === 2 && m.premium.star_count === 1000));
  assert.equal(svc.user(2).balance, b - 1100);
  await assert.rejects(svc.buyService(2, { kind: 'premium', months: 6 }), /Balans yetarli emas/);
  const orig = tg.call; tg.call = async (m, p) => { if (m === 'sendGift') throw new Error('BALANCE_TOO_LOW'); return orig(m, p); };
  const b2 = svc.user(2).balance;
  await assert.rejects(svc.buyService(2, { kind: 'gift', giftId: g.id }), /pul qaytarildi/);
  assert.equal(svc.user(2).balance, b2);
});

test('rental can be as short as 10 minutes, price is prorated', async () => {
  const { svc, tg, clock } = setup();
  const l = svc.saveListing(1, { kind: 'username', title: '@shortone', price_per_day: 14400, deposit: 0, max_days: 5 });
  credit(svc, 2, 1000);
  await assert.rejects(svc.rent(2, l.id, 5), /Muddat/);              // below the 10-minute minimum
  const r = await svc.rent(2, l.id, 10);
  assert.equal(r.price, 100);                                         // 14 400 so'm/day = 10 so'm/min
  assert.equal(r.minutes, 10);
  await svc.confirmManual(1, r.id, 'delivered');
  assert.equal(svc.rental(r.id).end_at - svc.rental(r.id).start_at, 10 * 60e3);
  assert.ok(!tg.sent.some(m => /daqiqadan so'ng tugaydi/.test(m.text))); // no "1 hour left" reminder for short rentals
  clock.add(10 * 60e3 + 1000); await svc.tick();
  assert.equal(svc.rental(r.id).status, 'returning');
  await svc.confirmManual(1, r.id, 'returned');
  assert.equal(svc.user(1).balance, 90);
});

test('admin: stats, search, ban, settings and listing moderation', async () => {
  const { svc } = setup();
  const l = await listGift(svc);
  credit(svc, 2, 500);
  const a = svc.admin();
  assert.equal(a.stats.users, 3);
  assert.equal(a.stats.topups, 500);
  assert.equal(a.series.length, 14);
  assert.equal(svc.adminUsers('user2').length, 1);
  assert.equal(svc.adminUsers('').length, 3);
  assert.equal(svc.adminListings('Lucky').length, 1);
  svc.adminListing(l.id, 'hide');
  assert.equal(svc.listing(l.id).status, 'hidden');
  assert.deepEqual(svc.adminBan(9, 2, true), { banned: true });
  assert.equal(svc.user(2).banned, 1);
  assert.throws(() => svc.adminBan(9, 9, true), /Administrator/);
  assert.equal(svc.adminSettings({ commissionPct: 20 }).commissionPct, 20);
  assert.throws(() => svc.adminSettings({ commissionPct: 99 }), /oralig/);
  svc.adminSettings({ commissionPct: 10 });
});

test('admin password sign-in', () => {
  const { svc } = setup();
  const cfg = require('../src/config'); cfg.adminPassword = 'Secret1'; cfg.adminIds = [9];
  assert.throws(() => svc.adminLogin('nope', 'ip1'), /Parol noto/);
  const { token } = svc.adminLogin('Secret1', 'ip1');
  assert.equal(svc.userByToken(token).id, 9);
  for (let i = 0; i < 5; i++) assert.throws(() => svc.adminLogin('bad', 'ip2'));
  assert.throws(() => svc.adminLogin('Secret1', 'ip2'), /ko'p urinish/);
});

test('closed market: only the administrator can list items', () => {
  const { svc } = setup();
  const cfg = require('../src/config'); cfg.openMarket = false;
  try {
    assert.throws(() => svc.saveListing(1, { kind: 'username', title: '@abcde', price_per_day: 100 }), /faqat administrator/);
    assert.equal(svc.saveListing(9, { kind: 'username', title: '@abcde', price_per_day: 100 }).owner_id, 9);
  } finally { cfg.openMarket = true; }
});
