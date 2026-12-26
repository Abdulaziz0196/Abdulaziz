import { config } from '../server/config.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts';
import { makeService, AppError } from '../server/service.ts';
import { validateInitData, signInitData, signToken, verifyToken } from '../server/auth.ts';

function setup() {
  const db = openDb(':memory:');
  const msgs: [number, string][] = [];
  const svc = makeService(db, (u, t) => msgs.push([u, t]));
  const owner = svc.upsertUser({ id: 1, first_name: 'Owner' });
  const renter = svc.upsertUser({ id: 2, first_name: 'Renter' });
  const listing = svc.saveListing(1, { kind: 'other', title: '@zipona', price_per_day: 473, min_days: 1, max_days: 77 });
  return { db, svc, msgs, owner, renter, listing };
}

test('quote matches the screenshot example: 473 x 3 + 1800 fee = 3219', () => {
  const { svc, listing } = setup();
  const q = svc.quote(2, listing.id, 3);
  assert.deepEqual([q.rent, q.fee, q.total, q.shortfall], [1419, 1800, 3219, 3219]);
});

test('rent fails without balance, works with it, and holds the money', () => {
  const { svc, listing } = setup();
  assert.throws(() => svc.rent(2, listing.id, 3), (e: any) => e instanceof AppError && e.status === 402);
  svc.adjustBalance(2, 5000, 'test');
  const r = svc.rent(2, listing.id, 3);
  assert.equal(r.status, 'pending');
  assert.equal(svc.user(2)!.balance, 5000 - 3219);
  assert.equal(svc.get<any>('SELECT status FROM listings WHERE id=?', listing.id).status, 'rented');
  assert.throws(() => svc.rent(2, listing.id, 3), /ijarada/);
});

test('owner cannot rent own listing; days range enforced', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(1, 99999, 't');
  assert.throws(() => svc.rent(1, listing.id, 3), /o'z e'loningizni|O'z e'loningizni/i);
  assert.throws(() => svc.quote(2, listing.id, 78), /1–77/);
  assert.throws(() => svc.quote(2, listing.id, 0), /1–77/);
});

test('full cycle: deliver -> return pays owner minus commission, service fee stays', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(2, 5000, 't');
  const r = svc.rent(2, listing.id, 3);
  assert.throws(() => svc.confirmDelivered(r.id, 2), /Ruxsat/); // renter cannot confirm
  assert.equal(svc.confirmDelivered(r.id, 1).status, 'active');
  assert.equal(svc.confirmReturned(r.id, 1).status, 'returned');
  assert.equal(svc.user(1)!.balance, 1419 - Math.floor(1419 * 0.2)); // odamlar e'loni: egasiga 80%
  assert.equal(svc.get<any>('SELECT status FROM listings WHERE id=?', listing.id).status, 'active');
  assert.throws(() => svc.confirmReturned(r.id, 1), /holati/);
});

test('cancel refunds in full; cannot cancel after delivery', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(2, 5000, 't');
  const r = svc.rent(2, listing.id, 2);
  svc.cancelRental(r.id, 2);
  assert.equal(svc.user(2)!.balance, 5000);
  const r2 = svc.rent(2, listing.id, 2);
  svc.confirmDelivered(r2.id, 1);
  assert.throws(() => svc.cancelRental(r2.id, 2), /topshirilmagan/);
});

test('sweep cancels stale pending rentals and flags ended ones', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(2, 9000, 't');
  const r = svc.rent(2, listing.id, 1);
  const future = Math.floor(Date.now() / 1000) + 25 * 3600;
  assert.deepEqual(svc.sweep(future), { cancelled: 1, ended: 0, endedIds: [] });
  assert.equal(svc.user(2)!.balance, 9000);
  const r2 = svc.rent(2, listing.id, 1);
  svc.confirmDelivered(r2.id, 1);
  assert.deepEqual(svc.sweep(future + 2 * 86400), { cancelled: 0, ended: 1, endedIds: [2] });
  assert.equal(svc.get<any>('SELECT status FROM rentals WHERE id=?', r2.id).status, 'ended');
  assert.equal(svc.confirmReturned(r2.id, 'admin').status, 'returned');
  void r;
});

test("listListings shows rented listings with their active rental's end time (free_at), so shoppers can see when it frees up", () => {
  const { svc, listing, renter } = setup();
  svc.adjustBalance(renter.id, 50000, 't');
  const before = svc.listListings({});
  assert.equal(before.find((l: any) => l.id === listing.id)!.free_at, null);
  const r = svc.rent(renter.id, listing.id, 2);
  svc.confirmDelivered(r.id, 1);
  const after = svc.listListings({});
  const row: any = after.find((l: any) => l.id === listing.id);
  assert.equal(row.status, 'rented');
  assert.equal(row.free_at, svc.get<any>('SELECT ends_at FROM rentals WHERE id=?', r.id).ends_at);
});

test('sweep auto-closes and relists Fragment-connected (auto) username rentals without owner confirmation', () => {
  const { svc, owner, renter } = setup();
  const auto = svc.saveListing(1, { kind: 'username', title: '@autouser', price_per_day: 100, min_days: 1, max_days: 10, meta: JSON.stringify({ auto: true }) });
  svc.adjustBalance(renter.id, 50000, 't');
  const r = svc.rent(renter.id, auto.id, 2);
  svc.confirmDelivered(r.id, 'admin');
  const beforeOwner = svc.user(owner.id)!.balance;
  const future = Math.floor(Date.now() / 1000) + 3 * 86400;
  const res = svc.sweep(future);
  assert.deepEqual(res.endedIds, [r.id]);
  assert.equal(svc.get<any>('SELECT status FROM rentals WHERE id=?', r.id).status, 'returned');
  assert.equal(svc.get<any>('SELECT status FROM listings WHERE id=?', auto.id).status, 'active');
  assert.equal(svc.user(owner.id)!.balance, beforeOwner + Math.floor(200 * 0.8));
  const r2 = svc.rent(renter.id, auto.id, 1);
  assert.equal(r2.status, 'pending');
});

test('referral: 5% of the friend\'s first paid rental, once per friend, only when the rental starts', () => {
  const { svc, listing } = setup();
  svc.upsertUser({ id: 3, first_name: 'Invited' }, 1);
  svc.upsertUser({ id: 4, first_name: 'Invited2' }, 1);
  assert.equal(svc.user(3)!.referrer_id, 1);
  svc.adjustBalance(3, 100000, 't'); svc.adjustBalance(4, 100000, 't');
  const base = svc.user(1)!.balance;
  const r = svc.rent(3, listing.id, 10);          // rent = 4730
  assert.equal(svc.user(1)!.balance, base);        // hali ijara boshlanmadi: bonus yo'q
  svc.cancelRental(r.id, 3);
  assert.equal(svc.user(1)!.balance, base);        // bekor qilindi: bonus yo'q
  const r2 = svc.rent(3, listing.id, 10);
  svc.confirmDelivered(r2.id, 'admin');
  assert.equal(svc.user(1)!.balance - base, 236);  // floor(4730 * 5%)
  svc.confirmReturned(r2.id, 'admin');
  const r3 = svc.rent(3, listing.id, 10); svc.confirmDelivered(r3.id, 'admin');
  assert.equal(svc.user(1)!.balance - base - svc.get<any>("SELECT COALESCE(SUM(amount),0) n FROM ledger WHERE user_id=1 AND kind='rent_payout'")!.n, 236); // shu do'st ikkinchi marta bonus bermaydi
  svc.confirmReturned(r3.id, 'admin');
  const r4 = svc.rent(4, listing.id, 10); svc.confirmDelivered(r4.id, 'admin');
  assert.equal(svc.get<any>("SELECT SUM(amount) n FROM ledger WHERE user_id=1 AND kind='referral'")!.n, 472); // yangi do'st — yangi bonus
  assert.equal(svc.referralInfo(1).invited, 2);
});

test('self-referral and unknown referrer are ignored', () => {
  const { svc } = setup();
  assert.equal(svc.upsertUser({ id: 9, first_name: 'X' }, 9).referrer_id, null);
  assert.equal(svc.upsertUser({ id: 10, first_name: 'Y' }, 12345).referrer_id, null);
});

test('topup approval credits balance exactly once', () => {
  const { svc } = setup();
  const t = svc.requestTopup(2, 10000);
  assert.equal(t.amount, 10000, 'amount is not changed, credited in full');
  assert.throws(() => svc.requestTopup(3, 10000), /boshqa summa/i, 'same exact amount is locked for 5 minutes');
  assert.doesNotThrow(() => svc.requestTopup(3, 12000));
  assert.equal(svc.requestTopup(2, 10000).id, t.id, 'same user gets the same pending request');
  svc.decideTopup(t.id, true);
  assert.equal(svc.user(2)!.balance, t.amount);
  assert.throws(() => svc.decideTopup(t.id, true), /ko'rilgan/);
  assert.throws(() => svc.requestTopup(2, 10), /Summa/);
});

test('admin cannot push balance negative', () => {
  const { svc } = setup();
  assert.throws(() => svc.adjustBalance(2, -1, 'x'), /manfiy/);
});

test('top ranks by spend and excludes cancelled', () => {
  const { svc, listing } = setup();
  const l2 = svc.saveListing(1, { kind: 'gift', title: 'Lol Pop', price_per_day: 363, min_days: 2, max_days: 180 });
  svc.adjustBalance(2, 50000, 't'); svc.upsertUser({ id: 3, first_name: 'Third' }); svc.adjustBalance(3, 50000, 't');
  svc.rent(2, listing.id, 3); svc.rent(3, l2.id, 10);
  const t = svc.top('week', 2);
  assert.deepEqual(t.rows.map(r => r.id), [3, 2]);
  assert.equal(t.me, 2);
});

test('initData signature validation and admin tokens', () => {
  const tok = '123:ABC';
  const data = signInitData({ id: 7, first_name: 'A' }, tok);
  assert.equal(validateInitData(data, tok)?.id, 7);
  assert.equal(validateInitData(data, '123:OTHER'), null);
  assert.equal(validateInitData(data.replace('user=', 'user=x'), tok), null);
  assert.equal(validateInitData(signInitData({ id: 7 }, tok, 1000), tok), null); // expired
  const t = signToken({ admin: true }, 's');
  assert.equal(verifyToken(t, 's')?.admin, true);
  assert.equal(verifyToken(t, 'other'), null);
  assert.equal(verifyToken(signToken({ a: 1 }, 's', -10), 's'), null);
});

test('test listing: flat price + normal service fee, ends after the given minutes', () => {
  const { svc } = setup();
  const l = svc.saveListing(1, { kind: 'username', title: '@test', price_per_day: 1000, min_days: 1, max_days: 30, meta: JSON.stringify({ test_minutes: 10 }) });
  const q = svc.quote(2, l.id, 7);
  assert.deepEqual([q.days, q.rent, q.fee, q.total, q.minutes], [1, 1000, 1800, 2800, 10]);
  svc.adjustBalance(2, 2800, 't');
  const r = svc.rent(2, l.id, 7);
  const a = svc.confirmDelivered(r.id, 'admin');
  assert.equal(a.ends_at! - a.starts_at!, 600);
});

test('analytics: periods, income, forecast, tops and audiences', () => {
  const { svc, listing } = setup();
  const l2 = svc.saveListing(1, { kind: 'gift', title: 'Gift', price_per_day: 1000, min_days: 1, max_days: 10 });
  svc.adjustBalance(2, 100000, 't'); svc.adjustBalance(1, 100000, 't');
  const r1 = svc.rent(2, listing.id, 2);              // rent 946, fee 1800
  svc.rent(2, l2.id, 1);                               // rent 1000, fee 1800
  svc.cancelRental(svc.get<any>('SELECT id FROM rentals WHERE listing_id=?', l2.id).id, 'admin'); // cancelled ones do not count
  const a = svc.analytics();
  assert.equal(a.periods.d7.rentals, 1);
  assert.equal(a.periods.today.rentals, 1);
  assert.equal(a.periods.d7.turnover, 946 + 1800);
  assert.equal(a.periods.d7.income, 1800 + Math.floor(946 * 20 / 100));
  assert.equal(a.series.length, 30);
  assert.equal(a.series.at(-1)!.rentals, 1);
  assert.equal(a.topListings[0].id, listing.id);
  assert.equal(a.kinds[0].kind, 'other');
  assert.equal(a.weekdays.reduce((x, y) => x + y, 0), 1);
  assert.equal(a.forecast.reliable, false, 'less than 7 days of data');
  assert.equal(a.forecast.daysOfData, 1);
  assert.equal(a.forecast.income30, Math.round(a.periods.d7.income / 1 * 30) /* 1 day of data: avg = all income */);
  assert.equal(a.utilization.total, 2);
  assert.deepEqual(svc.audience('renters'), [2]);
  assert.deepEqual(svc.audience('owners'), [1]);
  assert.equal(svc.audience('all').length, 2);
  svc.run('UPDATE users SET banned=1 WHERE id=2');
  assert.deepEqual(svc.audience('renters'), []);
  const card = svc.userCard(2);
  assert.equal(card.asRenter.length, 2); assert.equal(card.spent, 946 + 1800);
  assert.throws(() => svc.userCard(999), /Topilmadi/);
  void r1;
});

test('test rental (listing test_minutes) works repeatedly by anyone; fee charged; reset wipes stats but keeps users', () => {
  const { svc, msgs, listing: base } = setup();
  const listing = svc.saveListing(1, { kind: 'other', title: 'Test', price_per_day: 1000, min_days: 1, max_days: 30, meta: JSON.stringify({ test_minutes: 10 }) });
  svc.adjustBalance(2, 20000, 'test');
  const q = svc.quote(2, listing.id, 3, true);
  assert.deepEqual([q.short, q.minutes, q.days, q.rent, q.fee, q.total], [false, 10, 1, 1000, 1800, 2800]);
  for (let i = 0; i < 3; i++) {
    const r = svc.rent(2, listing.id, 3);
    const a = svc.confirmDelivered(r.id, 'admin');
    assert.equal(a.ends_at! - a.starts_at!, 600);
    svc.confirmReturned(r.id, 'admin');
    assert.equal(svc.get<any>('SELECT status FROM listings WHERE id=?', listing.id).status, 'active');
  }
  assert.equal(svc.user(2)!.balance, 20000 - 3 * 2800);
  assert.equal(svc.user(1)!.balance, 3 * 800);
  // regular days quote unaffected
  assert.equal(svc.quote(2, base.id, 3).rent, 1419);
  assert.ok(msgs.length > 0);
  svc.reset();
  assert.equal(svc.user(1)!.balance, 0); assert.equal(svc.user(2)!.balance, 0);
  assert.equal(svc.get<any>('SELECT COUNT(*) c FROM rentals').c, 0);
  assert.equal(svc.get<any>('SELECT COUNT(*) c FROM ledger').c, 0);
  assert.equal(svc.get<any>('SELECT COUNT(*) c FROM listings').c, 2);
  assert.equal(svc.get<any>('SELECT COUNT(*) c FROM users').c, 2);
});

test('VAT (QQS) is paid off the top, then the net profit is split 60/40; price hint uses the market median', () => {
  const { svc, listing } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('vat_pct','12')");
  assert.deepEqual(svc.split(1000), { vat: 120, net: 880, platform: 352, owner: 528 });
  svc.adjustBalance(2, 50000, 't');
  const r = svc.rent(2, listing.id, 3);
  svc.confirmDelivered(r.id, 1); svc.confirmReturned(r.id, 1);
  assert.equal(svc.user(1)!.balance, svc.split(1419, 1).owner);
  const h = svc.priceHint('other');
  assert.equal(h.suggested, 500); assert.equal(h.ownerPct, 60); assert.equal(h.vatPct, 12);
  assert.deepEqual(svc.priceHint('gift').options, [2100, 3000, 4500]);
});

test('deposit (garov): held on top of rent+fee, refunded on return, kept by owner if the item is not returned', () => {
  const { svc, owner, renter } = setup();
  const gift = svc.saveListing(1, { kind: 'gift', title: 'Teddy bear', price_per_day: 100, min_days: 1, max_days: 10, meta: JSON.stringify({ deposit: 20000 }) });
  svc.adjustBalance(renter.id, 100000, 't');
  const q = svc.quote(renter.id, gift.id, 3);
  assert.deepEqual([q.rent, q.fee, q.deposit, q.total], [300, 1800, 20000, 22100]);
  // normal return: deposit comes back to the renter, owner gets the usual payout
  const r = svc.rent(renter.id, gift.id, 3);
  assert.equal(r.deposit, 20000);
  svc.confirmDelivered(r.id, owner.id);
  const beforeOwner = svc.user(owner.id)!.balance, beforeRenter = svc.user(renter.id)!.balance;
  svc.confirmReturned(r.id, owner.id);
  assert.equal(svc.user(owner.id)!.balance, beforeOwner + Math.floor(300 * 0.8));
  assert.equal(svc.user(renter.id)!.balance, beforeRenter + 20000);

  // not returned: admin forfeits the deposit to the owner; renter gets nothing back
  const r2 = svc.rent(renter.id, gift.id, 3);
  svc.confirmDelivered(r2.id, 'admin');
  const beforeOwner2 = svc.user(owner.id)!.balance, beforeRenter2 = svc.user(renter.id)!.balance;
  const closed = svc.forfeitDeposit(r2.id, 'admin');
  assert.equal(closed.status, 'returned');
  assert.equal(svc.user(owner.id)!.balance, beforeOwner2 + Math.floor(300 * 0.8) + 20000);
  assert.equal(svc.user(renter.id)!.balance, beforeRenter2); // no refund
  assert.throws(() => svc.forfeitDeposit(r2.id, 'admin'), /holati/);
});

test('deposit: forfeit requires an active/ended rental with a deposit, and is admin-only in effect', () => {
  const { svc, owner, renter } = setup();
  const gift = svc.saveListing(1, { kind: 'gift', title: 'Teddy', price_per_day: 100, min_days: 1, max_days: 10, meta: JSON.stringify({ deposit: 5000 }) });
  svc.adjustBalance(renter.id, 50000, 't');
  const r = svc.rent(renter.id, gift.id, 2);
  assert.throws(() => svc.forfeitDeposit(r.id, 'admin'), /holati/); // still pending
  svc.confirmDelivered(r.id, owner.id);
  const beforeOwner = svc.user(owner.id)!.balance;
  const closed = svc.forfeitDeposit(r.id, 'admin');
  assert.equal(closed.status, 'returned');
  assert.equal(svc.user(owner.id)!.balance, beforeOwner + Math.floor(200 * 0.8) + 5000);
  assert.equal(svc.user(renter.id)!.balance, 50000 - (200 + 1800 + 5000)); // no deposit refund
  assert.throws(() => svc.forfeitDeposit(r.id, 'admin'), /holati/);
  // a listing with no deposit cannot be forfeited
  const plain = svc.saveListing(1, { kind: 'gift', title: 'Plain', price_per_day: 100, min_days: 1, max_days: 10 });
  svc.adjustBalance(renter.id, 50000, 't');
  const r2 = svc.rent(renter.id, plain.id, 1);
  svc.confirmDelivered(r2.id, owner.id);
  assert.throws(() => svc.forfeitDeposit(r2.id, 'admin'), /garov/);
});

test('withdrawal: only earnings, min 5000, reject refunds, paid keeps debit', () => {
  const { svc, listing } = setup();
  assert.equal(svc.canWithdraw(2), false);
  assert.throws(() => svc.requestWithdraw(2, 5000, '8600123456789012'), /e'lon qo'ygan/);
  svc.adjustBalance(1, 50000, 'topped up'); // admin credit is not withdrawable
  assert.equal(svc.withdrawable(1), 0);
  svc.adjustBalance(2, 200000, 't');
  const r = svc.rent(2, listing.id, 77);
  svc.confirmDelivered(r.id, 1); svc.confirmReturned(r.id, 1);
  const can = svc.withdrawable(1);
  assert.ok(can >= 5000);
  const card = '8600 1234 5678 9012';
  assert.throws(() => svc.requestWithdraw(1, 4000, card), /Minimal/);
  assert.throws(() => svc.requestWithdraw(1, 5000, '1234'), /Karta/);
  assert.throws(() => svc.requestWithdraw(1, can + 1, card), /Yechish mumkin/);
  const before = svc.user(1)!.balance;
  const w = svc.requestWithdraw(1, 5000, card);
  assert.equal(svc.user(1)!.balance, before - 5000);
  assert.equal(svc.decideWithdraw(w.id, false).status, 'rejected');
  assert.equal(svc.user(1)!.balance, before);
  assert.equal(svc.withdrawable(1), can);
  const w2 = svc.requestWithdraw(1, 5000, card);
  assert.equal(svc.decideWithdraw(w2.id, true).status, 'paid');
  assert.equal(svc.user(1)!.balance, before - 5000);
  assert.throws(() => svc.decideWithdraw(w2.id, false), /allaqachon/);
});

test('weekly contest: ranking, min points, prizes paid once, nothing retroactive', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(2, 500000, 't');
  svc.confirmDelivered(svc.rent(2, listing.id, 77).id, 'admin'); // ~36 000+ points for user 2
  svc.run("INSERT INTO settings(key,value) VALUES('prize_min','1000')");
  svc.run("INSERT INTO settings(key,value) VALUES('prize_pool','90000')");
  svc.run("INSERT INTO settings(key,value) VALUES('prize_winners','3')");
  const c = svc.contest(2);
  assert.equal(c.me!.rank, 1);
  assert.equal(c.rows[0].prize, 45000); // 3/6 of the pool
  assert.equal(svc.contest(1).me, null);
  svc.upsertUser({ id: 77, first_name: 'Yulduz' }); svc.adjustBalance(77, 200000, 't');
  svc.createDirectOrder(77, '⭐ 500 Stars', 150000, '@x');
  for (const p of ['week', 'month'] as const) { const s = svc.contest(77, undefined, p); assert.equal(s.me!.rank, 1); assert.equal(s.me!.points, 150000); assert.equal(s.me!.prize, 0); }
  assert.equal(svc.contest(2).me!.rank, 2); assert.equal(svc.contest(2).me!.prize, 45000); // sovrin ijarachida qoladi
  assert.equal(svc.userCard(77).spent, 150000);
  const t = Math.floor(Date.now() / 1000);
  assert.deepEqual(svc.payPrizes(t), []); // first run only records the week
  const before = svc.user(2)!.balance;
  const paid = svc.payPrizes(t + 7 * 86400);
  assert.equal(paid.length, 1);
  assert.equal(svc.user(2)!.balance, before + 45000);
  assert.deepEqual(svc.payPrizes(t + 7 * 86400), []); // once only
});

test('promo codes: limits per person, total uses, expiry, single-user, case-insensitive', () => {
  const { svc } = setup();
  const p = svc.createPromo({ code: 'yangi', amount: 5000, max_uses: 3, per_user: 2 });
  assert.equal(p.code, 'YANGI');
  assert.equal(svc.redeemPromo(2, ' yangi ').amount, 5000);
  svc.redeemPromo(2, 'YANGI');
  assert.throws(() => svc.redeemPromo(2, 'YANGI'), /martagacha/);
  assert.equal(svc.user(2)!.balance, 10000);
  svc.redeemPromo(1, 'YANGI'); // 3rd use overall
  svc.upsertUser({ id: 3, first_name: 'C' });
  assert.throws(() => svc.redeemPromo(3, 'YANGI'), /limiti/);
  assert.throws(() => svc.redeemPromo(3, 'YOQ'), /topilmadi/);
  assert.throws(() => svc.createPromo({ code: 'YANGI', amount: 1 }), /allaqachon/);
  const one = svc.createPromo({ amount: 100, user_id: 3 });
  assert.throws(() => svc.redeemPromo(2, one.code), /tegishli emas/);
  assert.equal(svc.redeemPromo(3, one.code).amount, 100);
  assert.throws(() => svc.redeemPromo(3, one.code), /allaqachon/);
  const old = svc.createPromo({ code: 'ESKI', amount: 100 });
  svc.run('UPDATE promo_codes SET expires_at=1 WHERE id=?', old.id);
  assert.throws(() => svc.redeemPromo(3, 'ESKI'), /muddati/);
  assert.equal(svc.withdrawable(3), 0); // promo money cannot be cashed out
});

test('marketapp fee: (500 fee) * 1.30 is added once on top of the per-day price; service fee separate', () => {
  const { svc } = setup();
  const l = svc.saveListing(1, { kind: 'gift', title: 'Plush', price_per_day: 1300, min_days: 1, max_days: 30, meta: JSON.stringify({ marketapp: { nft_address: 'x', kind: 'gifts', nano_per_day: '1', sellable: false } }) } as any);
  svc.run("INSERT INTO settings(key,value) VALUES('marketapp_fee','500'),('marketapp_markup','30')");
  const q = svc.quote(2, l.id, 1);
  assert.deepEqual([q.extra, q.rent, q.fee, q.total], [650, 1950, 1800, 3750]);
  const q2 = svc.quote(2, l.id, 2);
  assert.equal(q2.rent, 2600 + 650);
});

test('Pro obunachi: marketapp ustamasi past (lekin haqiqiy gaz/tannarx o\'zgarmaydi)', () => {
  const { svc } = setup();
  const l = svc.saveListing(1, { kind: 'gift', title: 'Plush', price_per_day: 1300, min_days: 1, max_days: 30, meta: JSON.stringify({ marketapp: { nft_address: 'x', kind: 'gifts', nano_per_day: '1', sellable: false } }) } as any);
  svc.run("INSERT INTO settings(key,value) VALUES('marketapp_fee','500'),('marketapp_markup','30'),('sub_markup_rent','5')");
  const normal = svc.quote(2, l.id, 1);
  assert.equal(normal.extra, 650); // 500 * 1.30
  svc.adjustBalance(2, 500000, 'test'); svc.buySub(2);
  const pro = svc.quote(2, l.id, 1);
  assert.equal(pro.rent, 1050 + 525); // kunlik narx ham Pro foizida: 1300 / 1.30 * 1.05
  assert.deepEqual([normal.fee, pro.fee], [1800, 900]); // xizmat haqi: foizsiz, Pro 50%
  assert.equal(pro.extra, 525); // 500 * 1.05 — haqiqiy 500 so'mlik tannarx o'zgarmadi, faqat ustama 30% -> 5%
  // sub_markup_rent normaldan yuqori bo'lsa ham Pro hech qachon oddiy narxdan qimmat to'lamaydi
  svc.run("UPDATE settings SET value='50' WHERE key='sub_markup_rent'");
  assert.equal(svc.quote(2, l.id, 1).extra, 650);
});

test("Pro: aniq kunlik narx (meta.exact), oddiy mijozga pro_total ko'rsatiladi", () => {
  const { svc } = setup();
  const l = svc.saveListing(1, { kind: 'gift', title: 'Plush', price_per_day: 100, min_days: 1, max_days: 30, meta: JSON.stringify({ exact: 30, marketapp: { nft_address: 'x', kind: 'gifts', nano_per_day: '1' } }) } as any);
  svc.run("INSERT INTO settings(key,value) VALUES('service_fee','999'),('marketapp_markup','15'),('sub_markup_rent','5'),('marketapp_gas_som','900')");
  const normal = svc.quote(2, l.id, 30);
  assert.equal(normal.total, 100 * 30 + 1035 + 999);
  svc.adjustBalance(2, 500000, 'test'); svc.buySub(2);
  const pro = svc.quote(2, l.id, 30);
  assert.equal(pro.total, Math.ceil(30 * 30 * 105 / 115) + 945 + 500);
  svc.run("UPDATE settings SET value='35' WHERE key='marketapp_markup'"); svc.run("DELETE FROM settings WHERE key='sub_markup_rent'"); assert.equal(svc.quote(2, l.id, 30).rent, Math.ceil(30 * 30 * 120 / 135) + 1080, 'standart 20%');
  svc.run("INSERT INTO settings(key,value) VALUES('sub_markup_rent','5')"); svc.run("UPDATE settings SET value='15' WHERE key='marketapp_markup'");
  assert.equal(normal.pro_total, pro.total);
  assert.equal(svc.proSave(2, svc.listListings({ sort: 'cheap' })[0]).save, 0); // Pro'ning o'ziga «tejaysiz» ko'rsatilmaydi
  assert.ok(svc.proSave(1, svc.listListings({ sort: 'cheap' })[0]).save > 0);
  assert.equal(pro.pro_total, 0);
});

test('obuna aksiyasi: vaqtinchalik past narx, muddat tugagach avtomatik oddiy narxga qaytadi', () => {
  const { svc } = setup();
  svc.adjustBalance(2, 20000, 'test');
  assert.equal(svc.subInfo(2).price, 15000); // aksiyasiz — standart
  svc.run(`INSERT INTO settings(key,value) VALUES('sub_promo_price','5999'),('sub_promo_until','${Math.floor(Date.now() / 1000) + 3600}')`);
  assert.equal(svc.subInfo(2).price, 5999); // aksiya faol
  svc.buySub(2);
  assert.equal(svc.user(2)!.balance, 20000 - 5999); // haqiqatan aksiya narxida yechildi
  svc.run("UPDATE settings SET value='1' WHERE key='sub_promo_until'"); // aksiya o'tmishda tugadi
  assert.equal(svc.subInfo(2).price, 15000); // avtomatik oddiy narxga qaytdi
});

test('services: order takes balance, admin can refund or mark done', () => {
  const { svc, msgs } = setup();
  const p = svc.saveProduct({ kind: 'premium', title: 'Premium 1 oy', price: 50000 });
  assert.throws(() => svc.createOrder(2, p.id, '@renter'), /Balans yetmaydi/);
  svc.adjustBalance(2, 60000, 'test');
  assert.throws(() => svc.createOrder(2, p.id, 'x'), /username/i);
  const o = svc.createOrder(2, p.id, 'renter_x');
  assert.equal(o.target, '@renter_x');
  assert.equal(svc.user(2)!.balance, 10000);
  svc.decideOrder(o.id, false);
  assert.equal(svc.user(2)!.balance, 60000);
  assert.throws(() => svc.decideOrder(o.id, true), /allaqachon/);
  const o2 = svc.createOrder(2, p.id, '@renter_x');
  svc.decideOrder(o2.id, true);
  assert.equal(svc.user(2)!.balance, 10000);
  assert.ok(msgs.some(m => /bajarildi/.test(m[1])));
});

test('daily check-in: once a day, streak bonus on day 3, coins redeem to non-withdrawable balance', () => {
  const { svc } = setup();
  const r1 = svc.checkin(2);
  assert.equal(r1.got, 1); assert.equal(r1.streak, 1); assert.equal(r1.checked, true);
  assert.throws(() => svc.checkin(2), /allaqachon/);
  const yday = new Date(Date.now() + 5 * 3600_000 - 86_400_000).toISOString().slice(0, 10);
  svc.run('UPDATE users SET last_checkin=?, streak=2 WHERE id=2', yday);
  const r3 = svc.checkin(2);
  assert.equal(r3.streak, 3); assert.equal(r3.bonus, 2); assert.equal(r3.got, 3); assert.equal(r3.coins, 4);
  svc.run('UPDATE users SET last_checkin=?, streak=9 WHERE id=2', '2000-01-01');
  assert.equal(svc.daily(2).streak, 0); // seriya uzilgan
  svc.run('UPDATE users SET coins=0 WHERE id=2');
  assert.throws(() => svc.rentWithCoins(2, 1), /Coin yetmaydi|topilmadi|bo'lmaydi/);
});

test('coins rent only the owner\'s own listings, refund coins on failure', async () => {
  const { config } = await import('../server/config.ts');
  const { svc, listing } = setup();
  config.adminIds = [1];
  svc.run("UPDATE users SET coins=3 WHERE id=2");
  const shop = svc.coinShop(2);
  assert.equal(shop.length, 1);
  assert.throws(() => svc.rentWithCoins(2, listing.id), /Coin yetmaydi/);
  svc.run("UPDATE users SET coins=100 WHERE id=2");
  const need = shop[0].coins, bal = svc.user(2)!.balance;
  const r = svc.rentWithCoins(2, listing.id);
  assert.equal(r.status, 'pending');
  assert.equal(svc.daily(2).coins, 100 - need);
  assert.equal(svc.user(2)!.balance, bal);
  config.adminIds = [999];
  assert.throws(() => svc.rentWithCoins(2, listing.id), /coin bilan/);
});

test('15-day streak gives a free 1-day rental voucher for the configured gift', async () => {
  const { config } = await import('../server/config.ts');
  const { svc } = setup();
  config.adminIds = [1];
  const yday = new Date(Date.now() + 5 * 3600_000 - 86_400_000).toISOString().slice(0, 10);
  svc.run('UPDATE users SET last_checkin=?, streak=14 WHERE id=2', yday);
  assert.equal(svc.daily(2).voucher, false);
  assert.equal(svc.checkin(2).streak, 15);
  assert.equal(svc.daily(2).voucher, true);
  assert.throws(() => svc.claimGiftVoucher(2), /band/);           // gift e'loni yo'q — voucher saqlanadi
  assert.equal(svc.daily(2).voucher, true);
  svc.saveListing(1, { kind: 'gift', title: 'ChillFlame #31641', price_per_day: 5000, min_days: 1, max_days: 7 });
  const bal = svc.user(2)!.balance;
  const r = svc.claimGiftVoucher(2);
  assert.equal(r.status, 'pending');
  assert.equal(svc.user(2)!.balance, bal);                          // pul ketmadi
  assert.equal(svc.daily(2).voucher, false);
  assert.throws(() => svc.claimGiftVoucher(2), /yo'q/);             // ikkinchi marta olinmaydi
});

test('streak gift costs a fixed 15 coins; day-31 streak gives a free number voucher', async () => {
  const { config } = await import('../server/config.ts');
  const { svc } = setup();
  config.adminIds = [1];
  const g = svc.saveListing(1, { kind: 'gift', title: 'ChillFlame #31641', price_per_day: 5000, min_days: 1, max_days: 7 });
  const shop = svc.coinShop(2);
  assert.equal(shop.find((x: any) => x.id === g.id)!.coins, 15);
  assert.equal(shop[0].id, g.id);                                   // streak gifti ro'yxat boshida
  svc.run('UPDATE users SET coins=14 WHERE id=2');
  assert.throws(() => svc.rentWithCoins(2, g.id), /15 coin/);
  svc.run('UPDATE users SET coins=20 WHERE id=2');
  svc.rentWithCoins(2, g.id);
  assert.equal(svc.daily(2).coins, 5);
  const yday = new Date(Date.now() + 5 * 3600_000 - 86_400_000).toISOString().slice(0, 10);
  svc.run('UPDATE users SET last_checkin=?, streak=30 WHERE id=3', yday); // 3-foydalanuvchi
  svc.upsertUser({ id: 3, first_name: 'C' });
  svc.run('UPDATE users SET last_checkin=?, streak=30 WHERE id=3', yday);
  svc.checkin(3);
  assert.equal(svc.daily(3).numberVoucher, true);
  assert.throws(() => svc.claimVoucher(3, 'number'), /band/);
  svc.saveListing(1, { kind: 'number', title: '+888 0000 1111', price_per_day: 3000, min_days: 1, max_days: 7 });
  assert.equal(svc.claimVoucher(3, 'number').status, 'pending');
  assert.equal(svc.daily(3).numberVoucher, false);
});

test("o'z username'im ham narx pog'onasida, Pro'ga 31 kun; eski 7 kunlik yozuv bir marta ochiladi; 10 daqiqalik yo'q", () => {
  const { svc } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('short_minutes','10'),('short_price','500')");
  const u = svc.saveListing(1, { kind: 'username', title: '@abcde', price_per_day: 1000, min_days: 1, max_days: 7 });
  const m = svc.saveListing(1, { kind: 'username', title: '@market', price_per_day: 2000, min_days: 1, max_days: 30, meta: JSON.stringify({ marketapp: { nft_address: 'x' } }) });
  const saved = config.adminIds.slice();
  config.adminIds.push(1);
  try {
    svc.sweep();
    assert.equal(svc.quote(2, u.id, 31).days, 31); // birinchi buyurtma
    const t = svc.saveListing(1, { kind: 'other', title: 'tmp', price_per_day: 100, min_days: 1, max_days: 5 }); svc.adjustBalance(2, 5000, 't'); svc.rent(2, t.id, 1);
    assert.equal(svc.quote(2, u.id, 14).days, 14); assert.throws(() => svc.quote(2, u.id, 15));
    svc.run('UPDATE listings SET price_per_day=500 WHERE id=?', u.id); assert.throws(() => svc.quote(2, u.id, 8)); svc.run('UPDATE listings SET price_per_day=501 WHERE id=?', u.id); assert.equal(svc.quote(2, u.id, 14).days, 14);
    svc.run('UPDATE users SET sub_until=? WHERE id=2', Math.floor(Date.now() / 1000) + 9e5); assert.equal(svc.quote(2, u.id, 31).days, 31); svc.run('UPDATE users SET sub_until=0 WHERE id=2');
    svc.run('UPDATE listings SET max_days=7 WHERE id=?', u.id); svc.sweep(); assert.equal(svc.get<any>('SELECT max_days d FROM listings WHERE id=?', u.id).d, 7, "keyin admin 7 qo'ysa tegilmaydi");
    assert.equal(svc.quote(2, m.id, 20).days, 20);
    assert.equal(svc.quote(2, m.id, 3, true).short, false);
  } finally { config.adminIds.length = 0; config.adminIds.push(...saved); }
});

test("muddat narxga qarab: ≤500 — 7 kun, ≤1000 — 14, undan ortig'i — 31 (botning narsalari)", () => {
  const { svc } = setup();
  const saved = config.adminIds.slice(); config.adminIds.push(1);
  try {
    const mk = (title: string, price: number) => svc.saveListing(1, { kind: 'gift', title, price_per_day: price, min_days: 1, max_days: 60, meta: JSON.stringify({ marketapp: { nft_address: title } }) });
    const a = mk('cheap', 100), b = mk('mid', 700), c = mk('top', 2000);
    // birinchi buyurtma imtiyozi: hamma narsa 31 kungacha
    assert.equal(svc.perkOf(2), 'first'); assert.equal(svc.quote(2, a.id, 31).days, 31);
    svc.adjustBalance(2, 50000, 'test');
    svc.rent(2, c.id, 2); // birinchi buyurtma ishlatildi
    assert.equal(svc.perkOf(2), null);
    assert.equal(svc.quote(2, a.id, 7).days, 7); assert.throws(() => svc.quote(2, a.id, 8));
    assert.equal(svc.quote(2, b.id, 14).days, 14); assert.throws(() => svc.quote(2, b.id, 15));
    assert.equal(svc.quote(2, c.id, 31).days, 31); assert.throws(() => svc.quote(2, c.id, 32));
  } finally { config.adminIds.length = 0; config.adminIds.push(...saved); }
});

test('avto uzaytirish: balansdan yechiladi, muddat oshadi; balans yetmasa xato', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(2, 20000, 'test');
  const r = svc.rent(2, listing.id, 3);
  svc.confirmDelivered(r.id, 'admin');
  const before = svc.get<any>('SELECT * FROM rentals WHERE id=?', r.id), bal = svc.user(2)!.balance;
  svc.setAutoRenew(2, r.id, true);
  assert.equal(svc.renewalsDue(before.ends_at - 100).length, 1);
  const q = svc.renewQuote(r.id);
  assert.equal(q.days, 3);
  svc.applyRenewal(r.id);
  const after = svc.get<any>('SELECT * FROM rentals WHERE id=?', r.id);
  assert.equal(after.days, 6); assert.equal(after.ends_at, before.ends_at + 3 * 86400); assert.equal(after.total, before.total + q.total);
  assert.equal(svc.user(2)!.balance, bal - q.total);
  svc.adjustBalance(2, -svc.user(2)!.balance, 'zero');
  assert.throws(() => svc.applyRenewal(r.id));
  assert.throws(() => svc.setAutoRenew(1, r.id, false)); // faqat ijarachi
});

test('obuna: sotib olinadi, 31 kungacha ruxsat, balans yetmasa xato', () => {
  const { svc } = setup();
  const saved = config.adminIds.slice(); config.adminIds.push(1);
  try {
    svc.run("INSERT INTO settings(key,value) VALUES('sub_price','20000')");
    const a = svc.saveListing(1, { kind: 'gift', title: 'cheap', price_per_day: 100, min_days: 1, max_days: 60, meta: JSON.stringify({ marketapp: { nft_address: 'x' } }) });
    svc.adjustBalance(2, 12000, 'test');
    const o = svc.saveListing(1, { kind: 'other', title: 'tmp', price_per_day: 100, min_days: 1, max_days: 5 });
    svc.rent(2, o.id, 1); // birinchi buyurtma sarflandi
    assert.throws(() => svc.quote(2, a.id, 10)); // 7 kundan ko'p — yo'q
    assert.throws(() => svc.buySub(2)); // balans yetmaydi (12000 - ijara)
    svc.adjustBalance(2, 30000, 'test');
    const before = svc.user(2)!.balance;
    svc.buySub(2);
    assert.equal(svc.user(2)!.balance, before - 20000);
    assert.equal(svc.perkOf(2), 'sub');
    assert.equal(svc.quote(2, a.id, 31).days, 31);
    assert.throws(() => svc.quote(2, a.id, 32));
  } finally { config.adminIds.length = 0; config.adminIds.push(...saved); }
});

test('obuna imtiyozlari: xizmat haqi −50%, coin ×2, oylik bepul gift vaucheri, referal ×2', () => {
  const { svc, listing } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('sub_price','5000')");
  svc.adjustBalance(2, 50000, 'test');
  const fee0 = svc.quote(2, listing.id, 1).fee;
  assert.equal(svc.checkin(2).got, 1);
  svc.upsertUser({ id: 3, first_name: 'Sub' });
  svc.adjustBalance(3, 50000, 'test');
  svc.buySub(3);
  assert.equal(svc.quote(3, listing.id, 1).fee, Math.round(fee0 / 2));
  assert.equal(svc.checkin(3).got, 2);
  assert.equal(svc.setting('gift_voucher_3', 0), 0); // eski 1 kunlik vaucher o'rniga obuna sovg'asi
});

test('admin: foydalanuvchi statistikasi va sovg\'a (coin, obuna, vaucher)', () => {
  const { svc } = setup();
  svc.upsertUser({ id: 7, first_name: 'Yangi' });
  const s0 = svc.userStats();
  assert.ok(s0.total >= 2 && s0.online >= 1 && s0.subs === 0);
  svc.giveGift(7, 'coins', 5);
  assert.equal((svc.user(7) as any).coins, 5);
  svc.giveGift(7, 'sub', 10);
  assert.equal(svc.userStats().subs, 1);
  assert.equal(svc.perkOf(7), 'sub');
  svc.giveGift(7, 'voucher', 1);
  assert.equal(svc.daily(7).voucher, true);
  assert.throws(() => svc.giveGift(7, 'sub', 0), AppError);
});

test('obuna sovg\'asi: o\'z e\'lon 5 kunga bepul, oyiga bir marta; band bo\'lsa kutish', () => {
  const { svc, listing } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('sub_price','5000')");
  svc.run("INSERT INTO settings(key,value) VALUES('subgift_username',?)", String(listing.id));
  svc.upsertUser({ id: 9, first_name: 'Sub' });
  assert.deepEqual(svc.subGifts(9), []); // obunasiz — yo'q
  assert.throws(() => svc.claimSubGift(9, 'username'), AppError);
  svc.adjustBalance(9, 20000, 'test'); svc.buySub(9);
  assert.equal(svc.subGifts(9)[0].state, 'ready');
  const before = (svc.user(9) as any).balance;
  const r = svc.claimSubGift(9, 'username');
  assert.equal(r.days, 5);
  assert.equal((svc.user(9) as any).balance, before); // pul yechilmadi
  assert.equal(svc.subGifts(9)[0].state, 'used');
  assert.throws(() => svc.claimSubGift(9, 'username'), AppError);
  // obunani oldindan yana 2 marta olsa ham shu davrda ikkinchi sovg'a yo'q; keyingi davrda bor
  svc.buySub(9); svc.buySub(9); assert.equal(svc.subGifts(9)[0].state, 'used');
  svc.run('UPDATE users SET sub_until=sub_until-26*86400 WHERE id=9'); svc.run("UPDATE settings SET value=CAST(value AS INTEGER)-26*86400 WHERE key='sg_username_9'"); assert.notEqual(svc.subGifts(9)[0].state, 'used');
});

test('muddat tugashiga 1 kun qolganda 3 mahal eslatma (har biri bir martadan)', () => {
  const { svc, listing } = setup();
  svc.adjustBalance(2, 50000, 'test');
  const r = svc.rent(2, listing.id, 1); svc.confirmDelivered(r.id, 'admin');
  const day0 = Math.floor((Date.now() / 1000 + 5 * 3600) / 86400) * 86400 - 5 * 3600 + 2 * 86400; // Toshkent yarim kechasi, 2 kun keyin
  svc.run('UPDATE rentals SET ends_at=? WHERE id=?', day0 + 30 * 3600, r.id); // ertasi 06:00 da tugaydi
  assert.equal(svc.expiryReminders(day0 + 5 * 3600), 0, 'hali 1 kundan ko\'p qolgan');
  assert.equal(svc.expiryReminders(day0 + 9 * 3600 + 60), 1, 'ertalab');
  assert.equal(svc.expiryReminders(day0 + 9 * 3600 + 120), 0, 'bir marta');
  assert.equal(svc.expiryReminders(day0 + 14 * 3600 + 60), 1, 'kunduzi');
  assert.equal(svc.expiryReminders(day0 + 20 * 3600 + 60), 1, 'kechqurun');
  assert.equal(svc.expiryReminders(day0 + 23 * 3600), 0);
});

test('oylik reyting: alohida jamg\'arma/min/g\'oliblar, PRO belgisi, oy yangilanganda bir marta beriladi', () => {
  const { svc, listing } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('sub_price','1000')");
  svc.adjustBalance(2, 500000, 't'); svc.buySub(2);
  svc.confirmDelivered(svc.rent(2, listing.id, 7).id, 'admin');
  svc.run("INSERT INTO settings(key,value) VALUES('prize_pool_month','150000')");
  svc.run("INSERT INTO settings(key,value) VALUES('prize_winners_month','5')");
  svc.run("INSERT INTO settings(key,value) VALUES('prize_min_month','1000')");
  const c = svc.contest(2, undefined, 'month');
  assert.equal(c.period, 'month');
  assert.deepEqual(c.shares, [50000, 40000, 30000, 20000, 10000]); // 5:4:3:2:1
  assert.equal(c.rows[0].prize, 50000);
  assert.ok(c.rows[0].pro, 'obunachida PRO belgisi');
  assert.equal(svc.contest(2).pool, 50000); // haftalik jamg'arma boshqa
  const t = Math.floor(Date.now() / 1000);
  svc.payPrizes(t); // birinchi marta faqat yozib qo'yadi
  const before = svc.user(2)!.balance;
  const d = new Date(); const nextMonth = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 2) / 1000; // keyingi oyning 2-sanasi
  svc.payPrizes(nextMonth);
  assert.equal(svc.user(2)!.balance, before + 50000);
  assert.deepEqual(svc.payPrizes(nextMonth + 3600), []); // bir marta
});

test('avto uzaytirish: obuna tugasa muddat oddiy chegaraga (7 kun) tushadi, obuna qaytsa asliga qaytadi; obuna 25 kun', () => {
  const { svc } = setup();
  const saved = config.adminIds.slice(); config.adminIds.push(1);
  try {
    svc.run("INSERT INTO settings(key,value) VALUES('sub_price','1000')");
    const a = svc.saveListing(1, { kind: 'gift', title: 'cheap', price_per_day: 100, min_days: 1, max_days: 60, meta: JSON.stringify({ marketapp: { nft_address: 'x' } }) });
    svc.adjustBalance(2, 100000, 'test'); svc.buySub(2);
    const sub = svc.subInfo(2);
    assert.ok(Math.abs(sub.until - (Math.floor(Date.now() / 1000) + 25 * 86400)) < 5, 'obuna 25 kun');
    const r = svc.rent(2, a.id, 30); svc.confirmDelivered(r.id, 'admin');
    svc.setAutoRenew(2, r.id, true);
    assert.equal(svc.renewQuote(r.id).days, 30); // obuna bor — asl muddat
    svc.run('UPDATE users SET sub_until=0 WHERE id=2'); // obuna tugadi
    const q = svc.renewQuote(r.id);
    assert.equal(q.days, 7); assert.equal(q.want, 30); // 100 so'mlik narsa: oddiy chegara 7 kun
    svc.buySub(2); // qayta obuna
    assert.equal(svc.renewQuote(r.id).days, 30); // asliga qaytdi
  } finally { config.adminIds.length = 0; config.adminIds.push(...saved); }
});

test('keyin to\'laysiz: limit ishonchga qarab, faqat o\'z narsa, qarz manfiy balans, to\'ldirilsa yopiladi', () => {
  const { svc } = setup();
  const saved = config.adminIds.slice(); config.adminIds.push(1);
  try {
    const own = svc.saveListing(1, { kind: 'other', title: 'own', price_per_day: 1000, min_days: 1, max_days: 5 });
    const ma = svc.saveListing(1, { kind: 'gift', title: 'ma', price_per_day: 1000, min_days: 1, max_days: 5, meta: JSON.stringify({ marketapp: { nft_address: 'x' } }) });
    // yangi odam: limit yo'q
    assert.equal(svc.creditLimit(2), 0);
    assert.equal(svc.laterQuote(2, own.id, 1).ok, false);
    svc.upsertUser({ id: 77, first_name: "Do'st" }); const fr = svc.saveListing(77, { kind: 'other', title: "do'stniki", price_per_day: 1, min_days: 1, max_days: 5 }); svc.adjustBalance(2, 20000, 't'); // do'stining 1 so'mlik narsasi limit ochmaydi
    for (let i = 0; i < 3; i++) { const r = svc.rent(2, fr.id, 1); svc.confirmDelivered(r.id, 'admin'); svc.confirmReturned(r.id, 'admin'); }
    assert.equal(svc.creditLimit(2), 0); svc.adjustBalance(2, -svc.user(2)!.balance, 'zero');
    // 2 ta ijarani muvaffaqiyatli tugatadi -> limit 5000
    svc.adjustBalance(2, 20000, 't');
    for (let i = 0; i < 2; i++) { const r = svc.rent(2, own.id, 1); svc.confirmDelivered(r.id, 'admin'); svc.confirmReturned(r.id, 'admin'); }
    assert.equal(svc.creditLimit(2), 5000);
    svc.adjustBalance(2, -svc.user(2)!.balance, 'zero');
    const lq = svc.laterQuote(2, own.id, 1);
    assert.equal(lq.ok, true); // total ~1000+fee -> limitdan past
    assert.equal(svc.laterQuote(2, ma.id, 1).ok, false); // Marketapp narsasi — yo'q
    const r = svc.rentLater(2, own.id, 1);
    assert.ok(svc.user(2)!.balance < 0 && svc.debtOf(2) === lq.after);
    assert.equal(svc.laterQuote(2, own.id, 1).ok, false); // endi limit/ qarz tufayli (yoki holat) — yangi qarz yo'q
    assert.throws(() => svc.requestWithdraw(2, 1000, '8600123456789012'));
    svc.adjustBalance(2, svc.debtOf(2) + 100, 't'); // to'ldirdi
    assert.equal(svc.debtOf(2), 0);
    void r;
  } finally { config.adminIds.length = 0; config.adminIds.push(...saved); }
});

test('garov evaziga qarz: taklif, tasdiq, yechish, qaytarish, garov qaytishi', () => {
  const { svc } = setup();
  const o = svc.loanOffer(100000);
  assert.equal(o.amount, 40000); assert.deepEqual(o.tiers.map(x => x.total), [44000, 48000, 50000, 52000]);
  const l = svc.loanRequest(2, 'gift', 'Plush Pepe', 100000, 7, true);
  assert.equal(l.status, 'requested'); assert.match(l.terms, /bizning mulkimizga/);
  assert.throws(() => svc.loanRequest(3, 'gift', 'X Y Z', 1000, 7, false)); // galochkasiz yo'q
  assert.throws(() => svc.loanRequest(2, 'gift', 'Plush Pepe', 100000, 7, true)); // ikkinchi so'rov yo'q
  svc.loanDecide(l.id, true);
  assert.equal(svc.user(2)!.balance, 40000);
  const w = svc.requestWithdraw(2, 40000, '8600123456789012'); // naqt kartaga yechish mumkin
  assert.equal(w.amount, 40000);
  assert.throws(() => svc.loanRepay(2, l.id)); // balans yetmaydi
  svc.adjustBalance(2, 44000, 't');
  svc.loanRepay(2, l.id);
  assert.equal(svc.user(2)!.balance, 0);
  svc.loanClose(l.id, 'returned');
  const l2 = svc.loanRequest(2, 'username', '@abc', 0, 7, true);
  assert.equal(l2.amount, 0); // qo'lda baholanadi
  svc.loanDecide(l2.id, true, 30000);
  assert.throws(() => svc.loanClose(l2.id, 'returned'));
  svc.loanClose(l2.id, 'forfeit');
  // kechikish: 7 kunlik qarz, 4 kun kechiksa +20%, 5 kundan keyin avtomatik garov qoladi
  svc.adjustBalance(2, 100000, 't');
  const l3 = svc.loanRequest(2, 'gift', 'Whip Cupcake', 100000, 7, true); svc.loanDecide(l3.id, true);
  const a = svc.get<any>('SELECT * FROM loans WHERE id=?', l3.id);
  assert.equal(svc.loanDue(a), 44000);
  assert.equal(svc.loanDue(a, a.due_at + 4 * 86400 + 5), 44000 + 2 * 4000);
  svc.loanReminders(a.due_at + 6 * 86400);
  assert.equal(svc.get<any>('SELECT status FROM loans WHERE id=?', l3.id).status, 'forfeited');
});

test('reset: hisobot tozalanadi, foydalanuvchi/e\'lon qoladi, balans ixtiyoriy saqlanadi', () => {
  const { svc } = setup();
  svc.adjustBalance(2, 5000, 't');
  svc.reset(true);
  assert.equal(svc.user(2)!.balance, 5000);
  assert.equal(svc.get<any>('SELECT COUNT(*) n FROM users')!.n >= 2, true);
  assert.equal(svc.get<any>("SELECT COUNT(*) n FROM listings")!.n >= 1, true);
  assert.equal(svc.get<any>("SELECT COALESCE(SUM(amount),0) n FROM ledger WHERE kind<>'opening'")!.n, 0);
  svc.reset(false);
  assert.equal(svc.user(2)!.balance, 0);
  svc.adjustBalance(2, 10000, 't');
  const r = svc.rent(2, svc.get<any>('SELECT id FROM listings LIMIT 1')!.id, 1);
  svc.run("INSERT INTO withdrawals(user_id,amount,card,created_at) VALUES(2,1000,'8600',1)"); svc.run("INSERT INTO loans(user_id,item,amount,status,created_at) VALUES(2,'x',1000,'active',1),(2,'y',1000,'returned',1)");
  svc.reset(true); // faol ijara saqlanadi
  assert.equal(svc.get<any>('SELECT COUNT(*) n FROM withdrawals')!.n, 1); assert.deepEqual(svc.all<any>('SELECT item FROM loans').map(x => x.item), ['x']);
  assert.equal(svc.get<any>('SELECT status FROM rentals WHERE id=?', r.id)!.status, 'pending');
});

test('ijaralarni qo\'lda tiklash', () => {
  const { svc, listing } = setup();
  svc.upsertUser({ id: 7, first_name: 'Ali', username: 'ali_x' });
  const r = svc.restoreRentals(`@ali_x ${listing.id} 5\nxato qator\n999 ${listing.id} 3`);
  assert.equal(r.ok, 1);
  const row = svc.get<any>("SELECT * FROM rentals WHERE renter_id=7")!;
  assert.equal(row.status, 'active'); assert.equal(row.total, 0);
  assert.match(svc.restoreRentals(`@ali_x ${listing.id} 2`).report[0], /allaqachon/);
});

test('reklama manbasi: yangi foydalanuvchiga yoziladi, eskisiga tegilmaydi', () => {
  const { svc } = setup();
  svc.upsertUser({ id: 50, first_name: 'A' }, undefined, 'uzbozor');
  svc.upsertUser({ id: 2, first_name: 'Renter' }, undefined, 'uzbozor'); // eski user
  const st = svc.userStats();
  assert.equal(st.sources.length, 1); assert.equal(st.sources[0].src, 'uzbozor'); assert.equal(st.sources[0].users, 1);
});

test('reklama kanallari: royxat, narx va foyda', () => {
  const { svc } = setup();
  svc.adSave('TezkorUZ', 'Tezkor', 50000);
  assert.equal(svc.adSave('TezkorUZ', 'Tezkor', 1000, true).src, 'TezkorUZ_2');
  svc.upsertUser({ id: 50, first_name: 'A' }, undefined, 'TezkorUZ');
  svc.upsertUser({ id: 51, first_name: 'B' }, undefined, 'TezkorUZ');
  svc.upsertUser({ id: 52, first_name: 'C' }, undefined, 'boshqa');
  const l = svc.adChannels();
  const c = l.find(x => x.src === 'TezkorUZ')!;
  assert.equal(c.p.all.users, 2); assert.equal(c.p.d7.users, 2); assert.equal(c.cost, 50000); assert.equal(c.profit, -50000);
  assert.ok(c.link.endsWith('?start=src_TezkorUZ'));
  assert.ok(l.find(x => x.src === 'boshqa'));
  assert.equal(c.pct, 5); assert.equal(c.owed, 0);
  svc.adPay('TezkorUZ', 100); assert.equal(svc.adChannels().find(x => x.src === 'TezkorUZ')!.paid, 100);
  svc.adDelete('TezkorUZ');
  assert.equal(svc.adChannels().find(x => x.src === 'TezkorUZ'), undefined);
  svc.adSave('TezkorUZ', 'Qayta', 10);
  assert.equal(svc.adChannels().find(x => x.src === 'TezkorUZ')!.p.all.users, 2);
});

test('donat: paket, buyurtma, balans yechiladi', () => {
  const { svc } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('donat_first_pct','0')");
  svc.donatSave({ game: 'mlbb', title: '86 Almaz', price: 20000 });
  const pack = svc.donatCatalog().find(g => g.slug === 'mlbb')!.packs[0];
  assert.throws(() => svc.donatOrder(2, pack.id, '12345678', '2345'), /Balans/);
  svc.adjustBalance(2, 30000, 'test');
  assert.throws(() => svc.donatOrder(2, pack.id, '12345678', ''), /Zone|Server/);
  const o = svc.donatOrder(2, pack.id, '12345678', '2345');
  assert.equal(o.price, 20000); assert.match(o.target, /Zone: 2345/);
  assert.equal(svc.user(2)!.balance, 10000);
  svc.decideOrder(o.id, false); assert.equal(svc.user(2)!.balance, 30000);
});

test('GamesDrop: adapter, narx hisobi va poller', async () => {
  const { createServer } = await import('node:http');
  const { makeGamesDrop, gdPoll, GdError } = await import('../server/gamesdrop.ts');
  const status: Record<string, string> = { 'ijara-1': 'COMPLETED', 'ijara-2': 'FAILED' };
  const srv = createServer((req, res) => {
    let body = ''; req.on('data', c => (body += c)); req.on('end', () => {
      const j = body ? JSON.parse(body) : {}; res.setHeader('content-type', 'application/json');
      if (req.headers.authorization !== 'TOK') { res.statusCode = 401; return res.end(JSON.stringify({ error: { code: 'INVALID_TOKEN', message: 'bad' } })); }
      if (req.url === '/api/v1/offers/sync') return res.end(JSON.stringify({ count: 1, rows: [{ offerGroupId: 101, productName: 'PUBG Mobile', offerGroupName: '60 UC', price: 0.99, currency: 'USD', inStock: true, isRequiredGameUserId: true, isRequiredGameServerId: false }] }));
      if (req.url === '/api/v1/offers/find-one') return res.end(JSON.stringify({ offerId: j.offerId, productOfferId: 7, unitPrice: 1, price: 1, currency: 'USD', canFulfillQuantity: true, isRequiredGameUserId: true, isReturnDataForCustomer: false, offerName: '60 UC' }));
      if (req.url === '/api/v1/offers/check-game-data') return res.end(JSON.stringify(j.gameUserId === '111111' ? { status: 'VALID', gameUserLogin: 'Ali' } : { status: 'INVALID', message: 'yo\'q' }));
      if (req.url === '/api/v1/offers/create-order') return res.end(JSON.stringify({ orderId: 5, status: 'PROCESSING', transactionId: j.transactionId }));
      if (req.url === '/api/v1/offers/order-status') return res.end(JSON.stringify({ orderId: 5, status: status[j.transactionId] || 'PROCESSING' }));
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise<void>(r => srv.listen(0, r));
  const gd = makeGamesDrop(() => 'TOK', fetch, `http://127.0.0.1:${(srv.address() as any).port}`);
  try {
    assert.equal((await gd.search('PUBG'))[0].offerId, 101);
    const q = await gd.findOne(101); assert.equal(q.price, 1); assert.equal(q.direct, true); assert.equal(q.inStock, true);
    assert.equal((await gd.check(101, '111111')).ok, true); assert.equal((await gd.check(101, '222222')).ok, false);
    assert.equal((await gd.createOrder({ offerId: 101, price: 1, transactionId: 't1', gameUserId: '111111' })).status, 'PROCESSING');
    const bad = makeGamesDrop(() => 'XXX', fetch, `http://127.0.0.1:${(srv.address() as any).port}`);
    await assert.rejects(bad.findOne(101), (e: any) => e instanceof GdError && e.code === 'INVALID_TOKEN');

    const { svc } = setup();
    svc.donatAddAuto({ game: 'pubgm', offerId: 101, title: '60 UC', cost: 1, cur: 'USD', needsServer: false });
    const pk = svc.donatCatalog().find(g => g.slug === 'pubgm')!.packs[0];
    assert.equal(pk.price, Math.ceil(12700 * 1.08 / 100) * 100); // 13800
    svc.donatCost(101, 1, 'USD', false); assert.equal(svc.donatCatalog().find(g => g.slug === 'pubgm')!.packs.length, 0);
    svc.donatCost(101, 1, 'USD', true);
    svc.adjustBalance(2, 50000, 'test');
    const o1 = svc.donatOrder(2, pk.id, '111111', '', false), o2 = svc.donatOrder(2, pk.id, '222222', '', false);
    svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `gdo_${o1.id}`, 'ijara-1'); svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `gdo_${o2.id}`, 'ijara-2');
    assert.equal(svc.user(2)!.balance, 50000 - 2 * 13800);
    await gdPoll(svc, gd, () => {});
    assert.equal(svc.get<any>('SELECT status FROM orders WHERE id=?', o1.id).status, 'done');
    assert.equal(svc.get<any>('SELECT status FROM orders WHERE id=?', o2.id).status, 'refunded');
    assert.equal(svc.user(2)!.balance, 50000 - 13800);
  } finally { srv.close(); }
});

test('GamesDrop: kod (voucher) mahsulotida ID so\'ralmaydi va kod mijozga yuboriladi', async () => {
  const { gdDeliverKey } = await import('../server/gamesdrop.ts');
  const { svc, msgs } = setup();
  svc.donatAddAuto({ game: 'pubgm', offerId: 202, title: '60 UC kod', cost: 1, cur: 'USD', needsServer: false, needsUser: false });
  const pk = svc.donatCatalog().find(g => g.slug === 'pubgm')!.packs[0];
  assert.equal(pk.needs_user, 0);
  svc.adjustBalance(2, 50000, 'test');
  const o = svc.donatOrder(2, pk.id, '', '', false);
  assert.match(o.target, /Kod/);
  gdDeliverKey(svc, o.id, 'ABCD-1234');
  assert.ok(msgs.some(m => m[0] === 2 && m[1].includes('ABCD-1234')));
});

test("o'z username'imiz hamma saralashda birinchi, chegirma arzon narsada ham narxni tushiradi", () => {
  const { db, svc } = setup(), old = [...config.adminIds];
  config.adminIds.splice(0, 99, 9);
  try {
    svc.upsertUser({ id: 9, first_name: 'Admin' });
    const own = svc.saveListing(9, { kind: 'username', title: '@vip_iiv', price_per_day: 190, min_days: 1, max_days: 7 });
    svc.saveListing(9, { kind: 'username', title: '@a', price_per_day: 100, min_days: 1, max_days: 7, meta: '{"marketapp":{"x":1},"hot":1}' } as any);
    svc.saveListing(9, { kind: 'username', title: '@qimmat', price_per_day: 9000, min_days: 1, max_days: 7, meta: '{"marketapp":{"x":2}}' } as any);
    for (const sort of [undefined, 'new', 'cheap', 'expensive', 'short', 'short_exp']) for (const kind of [undefined, 'username']) assert.equal(svc.listListings({ sort, kind })[0].id, own.id, `${sort} ${kind}`);
    assert.deepEqual(svc.setDiscount(own.id, 10), { price: 171, base: 190 });
    assert.deepEqual(svc.setDiscount(own.id, 20), { price: 152, base: 190 }); // eski narxdan, ustma-ust emas
    assert.deepEqual(svc.setDiscount(own.id, 0), { price: 190 });
    // eski xato qolgan e'lon (190 → 200) keyingi ishga tushishda o'zi to'g'rilanadi
    svc.run('UPDATE listings SET price_per_day=200, meta=? WHERE id=?', '{"discount":10,"base":190}', own.id);
    makeService(db);
    assert.equal(svc.get<any>('SELECT price_per_day p FROM listings WHERE id=?', own.id)!.p, 171);
  } finally { config.adminIds.splice(0, 99, ...old); }
});

test("odamlar bozori: bot ulushi 20%, Pro egadan 10%, manba filtri", () => {
  const { svc, listing } = setup(), old = [...config.adminIds];
  config.adminIds.splice(0, 99, 9);
  try {
    svc.upsertUser({ id: 9, first_name: 'Admin' });
    const own = svc.saveListing(9, { kind: 'other', title: '@bizniki', price_per_day: 500, min_days: 1, max_days: 7 });
    const ma = svc.saveListing(9, { kind: 'other', title: '@hamkor', price_per_day: 500, min_days: 1, max_days: 7, meta: '{"marketapp":{"x":1}}' } as any);
    const ids = (src: string) => svc.listListings({ src }).map(l => l.id);
    assert.deepEqual([ids('own'), ids('users'), ids('partner'), ids('').length], [[own.id], [listing.id], [ma.id], 3]);
    assert.deepEqual([svc.split(1000, 1).owner, svc.split(1000, 9).owner], [800, 600]);
    svc.run('UPDATE users SET sub_until=? WHERE id=1', Math.floor(Date.now() / 1000) + 9999);
    assert.equal(svc.split(1000, 1).owner, 900);
    assert.equal(svc.priceHint('other', 1).ownerPct, 90);
  } finally { config.adminIds.splice(0, 99, ...old); }
});

test("Yangi yil konkursi: pul va gift mukofoti bir marta; do'st e'loni, bekor va topshirilmagan ijara aldamaydi", () => {
  const old = [...config.adminIds]; config.adminIds.splice(0, 99, 9);
  try {
    const { svc, listing } = setup(), END = Date.UTC(2026, 11, 31, 19) / 1000, IN = END - 3 * 86400;
    svc.upsertUser({ id: 9, first_name: 'Admin' }); svc.upsertUser({ id: 3, first_name: 'Uch' }); svc.upsertUser({ id: 4, first_name: "To'rt" }); svc.upsertUser({ id: 5, first_name: 'Besh' }); svc.upsertUser({ id: 6, first_name: 'Olti' });
    const put = (k: string, v: number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
    for (const i of [1, 2, 3]) put('ny_min' + i, 5000); put('ny_min_gift', 2000);
    const buy = (u: number, price: number, deliver = true, lid?: number) => {
      const id = lid ?? svc.saveListing(9, { kind: 'other', title: `n${u}-${price}`, price_per_day: price, min_days: 1, max_days: 7 }).id;
      svc.adjustBalance(u, 900000, 't'); const r = svc.rent(u, id, 1); if (deliver) svc.confirmDelivered(r.id, 'admin');
      svc.run('UPDATE rentals SET created_at=? WHERE id=?', IN, r.id); return r;
    };
    buy(2, 40000); buy(3, 30000); buy(4, 20000); buy(5, 10000); buy(6, 90000, false); // 6 topshirilmagan
    svc.saveListing(1, { price_per_day: 100000 }, listing.id); const fr = buy(5, 0, true, listing.id); // do'st e'loni: 100000 dan faqat 10%
    assert.equal(svc.nyContest(5, IN + 9).me!.points, 11800 + 10000 + 1800);
    assert.equal(svc.nyContest(6, IN + 9).me!.rank, 1); assert.equal(svc.nyContest(6, END + 1).me, null);
    assert.ok(fr.id);
const aw = () => svc.nyContest(3, END + 1).rows.map(r => [r.id, r.prize, r.gift]);
    put('ny_min1', 90000); assert.deepEqual(aw(), [[2, 70000, false], [3, 50000, false], [5, 0, true], [4, 0, true]], '1-o\'rin savdosi yetmasa keyingi sovrin'); put('ny_min1', 5000);
    assert.equal(svc.payNy(END + 5), 0); // o'chiq
    put('ny_on', 1); assert.equal(svc.payNy(END - 5), 0);
    const b = [2, 3, 5, 4].map(u => svc.user(u)!.balance);
    assert.equal(svc.payNy(END + 5), 4); assert.equal(svc.payNy(END + 65), 0);
    assert.deepEqual([2, 3, 5, 4].map((u, i) => svc.user(u)!.balance - b[i]), [130000, 70000, 50000, 0]);
    assert.ok(svc.nyVoucher(4)); assert.ok(!svc.nyVoucher(2));
    const g = svc.saveListing(9, { kind: 'gift', title: 'Gift #1', price_per_day: 300, min_days: 1, max_days: 31 });
    const dear = svc.saveListing(9, { kind: 'gift', title: 'Gift #2', price_per_day: 9000, min_days: 1, max_days: 31 });
    assert.throws(() => svc.claimNyGift(2, g.id), /yo'q/); assert.throws(() => svc.claimNyGift(4, dear.id), /boshqasini/);
    const bal = svc.user(4)!.balance, r = svc.claimNyGift(4, g.id);
    assert.equal(r.days, 30); assert.equal(svc.user(4)!.balance, bal); assert.ok(!svc.nyVoucher(4));
    svc.cancelRental(r.id, 4); assert.equal(svc.user(4)!.balance, bal, "bekor qilinsa pul emas, sovg'a qaytadi"); assert.ok(svc.nyVoucher(4));
  } finally { config.adminIds.splice(0, 99, ...old); }
});

test("Yangi yil konkursi: Stars 30% ball, do'st faqat yangi va o'zi xarid qilsa sanaladi, admin qatnashmaydi", () => {
  const old = [...config.adminIds]; config.adminIds.splice(0, 99, 9);
  try {
    const { svc } = setup(), END = Date.UTC(2026, 11, 31, 19) / 1000, IN = END - 3 * 86400;
    svc.upsertUser({ id: 9, first_name: 'Admin' });
    for (const id of [21, 22, 23]) { svc.upsertUser({ id, first_name: 'd' + id }, 2); svc.run('UPDATE users SET created_at=? WHERE id=?', id === 23 ? IN - 30 * 86400 : IN, id); }
    svc.run("INSERT INTO settings(key,value) VALUES('ny_stars_pct','30')");
    const order = (u: number, price: number) => { svc.adjustBalance(u, price, 't'); const o = svc.createDirectOrder(u, 'Stars', price, '@x'); svc.run('UPDATE orders SET created_at=? WHERE id=?', IN, o.id); return o.id; };
    const me = (t = IN) => svc.nyContest(2, t).me;
    const a = order(21, 20000); order(22, 5000); const c = order(23, 50000); // 21: 6000 ball; 22: 1500 (yetmaydi); 23: eski foydalanuvchi
    assert.deepEqual([me()!.points, me()!.friends, me()!.shop], [5000, 1, 0]);
    const b = order(2, 10000); assert.equal(me()!.points, 8000);
    order(9, 900000); assert.ok(!svc.nyContest(2, IN).rows.some(r => r.id === 9));
    assert.equal(me(END + 1), null, 'yakunda faqat bajarilgan buyurtma');
    svc.run("DELETE FROM settings WHERE key='ny_stars_pct'"); assert.equal(me()!.shop, 10000, 'standart: Stars 100% ball'); svc.run("INSERT INTO settings(key,value) VALUES('ny_stars_pct','30')");
    const gs = Array.from({ length: 22 }, (_, i) => svc.saveListing(9, { kind: 'gift', title: 'G' + i, price_per_day: 100 + i, min_days: 1, max_days: 31 }));
    assert.equal(svc.nyGiftCap(), 119); assert.ok(svc.nyGiftOk(gs[19])); assert.ok(!svc.nyGiftOk(gs[20]), 'faqat eng arzon 20 tasi');
    svc.nyJoined(23); assert.equal(me()!.joined, 0, 'konkursdan oldin kelgan');
    svc.nyJoined(22); svc.nyJoined(22); assert.deepEqual([me()!.points, me()!.joined], [8500, 1]);
    assert.equal(me()!.own, 3000, "do'st bali savdoga qo'shilmaydi"); svc.run("INSERT INTO settings(key,value) VALUES('ny_join_max','0')"); assert.equal(me()!.points, 8000);
    svc.decideOrder(a, true); svc.decideOrder(b, true); svc.decideOrder(c, false);
    assert.equal(me(END + 1)!.points, 8000); assert.ok(!svc.nyContest(2, END + 1).rows.some(r => r.id === 23));
  } finally { config.adminIds.splice(0, 99, ...old); }
});

test('balans o\'zgarsa odamga botdan xabar boradi', () => {
  const got: [number, string][] = [], svc = makeService(openDb(':memory:'), (u, t) => got.push([u, t])), last = () => got.at(-1)![1];
  svc.upsertUser({ id: 7, first_name: 'Ali' });
  svc.adjustBalance(7, 5000, 'ichki izoh'); assert.equal(got.at(-1)![0], 7); assert.match(last(), /5 000 so'm qo'shildi\. Balansingiz: 5 000 so'm/); assert.doesNotMatch(last(), /ichki/);
  svc.adjustBalance(7, -1500, ''); assert.match(last(), /1 500 so'm ayirildi\. Balansingiz: 3 500/);
  svc.createDirectOrder(7, 'Ayiqcha', 3000, '@ali_ali'); assert.match(last(), /Ayiqcha.*3 000 so'm yechildi\. Balansingiz: 500/);
});

test('donat: tayyor paketlar bir marta qo\'shiladi, Pro arzonroq, tannarx mijozga ketmaydi', () => {
  const { svc } = setup();
  svc.run("INSERT INTO settings(key,value) VALUES('rate_USD','12100')"); svc.donatSave({ game: 'mlbb', title: 'Meniki', price: 5000 });
  svc.run("INSERT INTO settings(key,value) VALUES('donat_first_pct','0')");
  assert.ok(svc.donatSeed() > 15); assert.equal(svc.donatSeed(), 0);
  const cat = svc.donatCatalog(false, 2), g = (s: string) => cat.find(x => x.slug === s)!;
  assert.deepEqual(g('mlbb').packs.map((p: any) => p.title), ['Meniki']); assert.equal(g('roblox').packs.length, 0);
  assert.ok(!/"cost|"cur":"USD"|price_pro/.test(JSON.stringify(cat)));
  svc.run("INSERT INTO settings(key,value) VALUES('rate_USD','12200') ON CONFLICT(key) DO UPDATE SET value=excluded.value");
  for (const x of svc.donatCatalog(true)) for (const p of x.packs) if (p.cost) assert.ok(p.price_pro > p.cost_som && p.price > p.price_pro, p.title); // Pro'da ham minus yo'q
  const uc = g('pubgm').packs[0]; assert.deepEqual([uc.title, uc.price, uc.full, uc.pro], ['60 UC', 11000, 11000, 10500]);
  svc.adjustBalance(2, 200000, 'test');
  assert.throws(() => svc.donatOrder(2, uc.id, 'abc12345'), /raqamdan/);
  assert.throws(() => svc.donatOrder(2, uc.id, '5123456789', '', true, 10000), /Narx/);
  assert.throws(() => svc.donatOrder(2, g('genshin').packs[0].id, '700123456', 'Mars'), /Server/);
  assert.match(svc.donatOrder(2, g('genshin').packs[0].id, '700123456', 'Europe').target, /Europe/);
  assert.equal(svc.donatOrder(2, uc.id, '5123456789', '', true, 11000).price, 11000);
  svc.run('UPDATE users SET sub_until=? WHERE id=2', Math.floor(Date.now() / 1000) + 9999);
  assert.equal(svc.donatOrder(2, uc.id, '5123456789').price, 10500);
  assert.throws(() => svc.donatSave({ id: uc.id, game: 'pubgm', title: '60 UC', price: 9000 }), /Pro narxi/);
  svc.donatSave({ id: uc.id, game: 'pubgm', title: '60 UC', price: 12000 }); assert.equal(svc.donatCatalog(true).find(x => x.slug === 'pubgm')!.packs[0].price_pro, 10500);
});

test("donat: birinchi xaridga 10% (ko'pi 3000), bir mijoz va bir ID'ga bir marta; «Yana olish»", () => {
  const { svc } = setup(); svc.run("INSERT INTO settings(key,value) VALUES('rate_USD','10000')"); svc.donatSeed(); for (const u of [2, 3]) { svc.upsertUser({ id: u, first_name: 'M' }); svc.adjustBalance(u, 500000, 't'); }
  const packs = (u: number) => svc.donatCatalog(false, u).find(x => x.slug === 'pubgm')!.packs, [a, b] = packs(2);
  assert.deepEqual([a.price, a.first, a.full, b.price], [9900, 1100, 11000, 52000]); // 325 UC: 10% emas, 3000
  const o = svc.donatOrder(2, a.id, '5123456789', '', true, 9900); assert.equal(o.price, 9900); assert.equal(packs(2)[0].price, 11000);
  svc.decideOrder(o.id, false); assert.equal(packs(2)[0].price, 9900); assert.deepEqual(svc.donatAgain(2), []); // qaytarilsa, chegirma yana ochiladi
  assert.equal(svc.donatOrder(2, a.id, '5123456789', '', true, 9900).price, 9900);
  const bal = svc.user(3)!.balance; assert.deepEqual(svc.donatOrder(3, a.id, '5123456789', '', true, 9900), { reprice: 11000 }); assert.equal(svc.user(3)!.balance, bal); // shu ID, boshqa akkaunt
  assert.equal(svc.donatOrder(3, a.id, '5123456789', '', true, 11000).price, 11000);
  assert.deepEqual(svc.donatAgain(2), [{ game: 'pubgm', pack: a.id, uid: '5123456789', zone: '' }]); svc.donatDelete(a.id); assert.deepEqual(svc.donatAgain(2), []);
});

test("Pro eslatma: faqat bajarilgan xariddan keyin, 3 kunda bir marta, Pro mijozga yo'q", () => {
  const { svc } = setup(), sent: string[] = [], s2 = makeService(openDb(':memory:'), (_u, t) => { if (t.startsWith('💡')) sent.push(t); });
  void svc; s2.upsertUser({ id: 2, first_name: 'M' }); s2.adjustBalance(2, 900000, 't');
  const buy = (save: number, ok = true) => { const o = s2.createDirectOrder(2, 'x', 1000, 'y'); s2.proMiss(`o${o.id}`, 2, save); s2.decideOrder(o.id, ok); };
  buy(5000, false); assert.equal(sent.length, 0); buy(700); assert.equal(sent.length, 1); assert.match(sent[0], /700 so'm tejardingiz\.\nPro hozir/);
  buy(20000); assert.equal(sent.length, 1);
  s2.run("UPDATE settings SET value='1' WHERE key='pro_hint_2'"); buy(100); assert.equal(sent.length, 2); assert.match(sent[1], /jami: 20 800 so'm[^]*oqlardi/);
  s2.run("UPDATE settings SET value='1' WHERE key='pro_hint_2'"); s2.run('UPDATE users SET sub_until=9999999999 WHERE id=2'); buy(5000); assert.equal(sent.length, 2);
});

test("tekin ijara bekor bo'lsa pul emas, coin yoki sovg'aning o'zi qaytadi; garov puli ham berilmaydi", () => {
  const old = config.adminIds.splice(0, 99, 1);
  try {
    const { svc, listing } = setup(); svc.run("UPDATE listings SET meta='{\"deposit\":50000}' WHERE id=?", listing.id); svc.run('UPDATE users SET coins=9000 WHERE id=2');
    const a = svc.rentWithCoins(2, listing.id); assert.ok(svc.daily(2).coins < 9000);
    svc.cancelRental(a.id, 2); assert.equal(svc.user(2)!.balance, 0); assert.equal(svc.daily(2).coins, 9000);
    const b = svc.rentWithCoins(2, listing.id); svc.confirmDelivered(b.id, 'admin'); svc.confirmReturned(b.id, 'admin');
    assert.equal(svc.user(2)!.balance, 0, "to'lanmagan garov qaytarilmaydi"); assert.equal(svc.creditInfo(2).trust, 0);
    svc.run("INSERT INTO settings(key,value) VALUES('sub_price','5000'),('subgift_username',?)", String(listing.id)); svc.adjustBalance(2, 5000, 't'); svc.buySub(2);
    svc.cancelRental(svc.claimSubGift(2, 'username').id, 2); assert.equal(svc.user(2)!.balance, 0); assert.equal(svc.subGifts(2)[0].state, 'ready');
    svc.adjustBalance(2, 90000, 't'); const c = svc.rent(2, listing.id, 1); svc.cancelRental(c.id, 2); assert.equal(svc.user(2)!.balance, 90000, 'pullik ijara: pul qaytadi');
  } finally { config.adminIds.splice(0, 99, ...old); }
});

test("uzaytirish bajarilmasa pul va muddat orqaga qaytadi", () => {
  const { svc, listing } = setup(); svc.adjustBalance(2, 20000, 't');
  const r = svc.rent(2, listing.id, 3); svc.confirmDelivered(r.id, 'admin'); svc.setAutoRenew(2, r.id, true);
  const was = svc.get<any>('SELECT days,rent,fee,total,ends_at FROM rentals WHERE id=?', r.id), bal = svc.user(2)!.balance, q = svc.applyRenewal(r.id);
  assert.ok(svc.user(2)!.balance < bal); svc.undoRenewal(r.id, q);
  assert.equal(svc.user(2)!.balance, bal); assert.deepEqual(svc.get<any>('SELECT days,rent,fee,total,ends_at FROM rentals WHERE id=?', r.id), was);
});

test("Pro hisobi: Pro yo'qqa qancha yo'qotgani, Pro borga qancha tejagani; bekor xarid sanalmaydi", () => {
  const { svc, listing } = setup(); svc.adjustBalance(2, 900_000, 't'); svc.run("UPDATE listings SET meta='{\"marketapp\":{\"kind\":\"gifts\"}}' WHERE id=?", listing.id);
  const no = svc.quote(2, listing.id, 3); assert.ok(no.pro_total > 0 && no.full_total === 0); const c = svc.proSave(2, svc.get<any>('SELECT * FROM listings WHERE id=?', listing.id)); assert.ok(c.save > 0 && c.total > 0 && c.won === 0);
  svc.proMiss('oX', 2, 100); assert.deepEqual(svc.proStat(2), { won: 0, missed: 0 });
  const a = svc.createDirectOrder(2, 'x', 1000, 'y'); svc.proMiss(`o${a.id}`, 2, 700); svc.decideOrder(a.id, true); assert.deepEqual(svc.proStat(2), { won: 0, missed: 700 });
  svc.run('UPDATE users SET sub_until=9999999999 WHERE id=2'); const pro = svc.quote(2, listing.id, 3);
  assert.equal(pro.total, no.pro_total); assert.equal(pro.full_total, no.total); assert.equal(pro.pro_total, 0);
  const r = svc.rent(2, listing.id, 3); assert.equal(svc.proStat(2).won, 0); svc.confirmDelivered(r.id, 'admin'); assert.deepEqual(svc.proStat(2), { won: no.total - no.pro_total, missed: 700 });
  const b = svc.createDirectOrder(2, 'x', 1000, 'y'); svc.proMiss(`o${b.id}`, 2, 9000); svc.decideOrder(b.id, false); assert.equal(svc.proStat(2).won, no.total - no.pro_total);
});

test("egasi reyting, sovrin va eng faol mijozlar ro'yxatida chiqmaydi, savdo jami esa o'zgarmaydi", () => {
  const { svc, listing } = setup(), saved = config.adminIds.slice();
  try {
    svc.adjustBalance(2, 100000, 't'); svc.rent(2, listing.id, 2);
    assert.equal(svc.analytics().topRenters[0].id, 2);
    assert.equal(svc.contest().rows.length, 1);
    config.adminIds = [2];
    const a = svc.analytics();
    assert.equal(a.topRenters.length, 0); assert.equal(a.periods.d7.sales, 1);
    assert.equal(svc.contest().rows.length, 0); assert.equal(svc.top('week').rows.length, 0);
  } finally { config.adminIds = saved; }
});

test("statistika: haqiqiy mijoz = kanalga a'zo, faqat Start bosgani alohida; kanal tekshirilmasa hech kim o'chmaydi", async () => {
  const { makeMembers } = await import('../server/members.ts'), svc = makeService(openDb(':memory:')), t = Math.floor(Date.now() / 1000);
  for (const id of [11, 12, 13]) svc.upsertUser({ id, first_name: 'M' + id });
  let st: Record<number, any> = { 11: true, 12: false, 13: new Error('Bad Request: PARTICIPANT_ID_INVALID') }, clock = t;
  const tick = makeMembers(svc, async uid => { if (st[uid] instanceof Error) throw st[uid]; return st[uid]; }, () => clock);
  assert.equal(await tick(), 0, "majburiy kanal yo'q"); svc.run("INSERT INTO settings(key,value) VALUES('required_channels','@kanal')");
  assert.equal(svc.userStats().unchecked, 3); assert.equal(await tick(), 3);
  const u = svc.userStats(); assert.deepEqual([u.members.all, u.starts.all, u.starts.today, u.unchecked, u.total], [1, 2, 2, 0, 3]);
  const p = svc.analytics().periods.today; assert.deepEqual([p.users, p.starts, p.only], [1, 3, 2]);
  assert.equal(await tick(), 0, 'bir kunda bir marta'); clock += 90_000;
  const good = st; st = { 11: new Error('Forbidden: bot is not a member'), 12: new Error('timeout'), 13: new Error('timeout') };
  assert.equal(await tick(), 0); assert.equal(svc.userStats().members.all, 1); st = { ...good, 11: false, 12: true }; await tick();
  assert.deepEqual(svc.all<any>('SELECT id FROM users WHERE member=1 ORDER BY id').map(x => x.id), [11, 12], "chiqib ketgan ham mijozligicha qoladi"); assert.equal(svc.userStats().left, 1);
  svc.requestTopup(13, 5000); svc.setMember(13, false); assert.deepEqual([svc.userStats().members.all, svc.userStats().left, svc.userStats().starts.all], [3, 2, 0], "to'ldirgan odam avval kirgan");
  svc.setMember(11, true); assert.equal(svc.userStats().left, 1, 'qaytib kirdi');
});
