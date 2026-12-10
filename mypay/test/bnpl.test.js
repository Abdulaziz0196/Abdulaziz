const test = require('node:test'), assert = require('node:assert');
const b = require('../src/bnpl');
const cfg = { graceDays: 10, dailyRateBp: 30, maxInterestPct: 100 };
const T0 = 1_700_000_000_000, D = b.DAY;

test('no interest during the 10 days', () => {
  const l = b.newLoan(100000, T0, cfg);
  assert.equal(b.accrue(l, T0 + 10 * D, cfg).interest_owed, 0);
});
test('paying exactly at the deadline costs nothing extra', () => {
  const l = b.accrue(b.newLoan(100000, T0, cfg), T0 + 10 * D, cfg);
  const r = b.repay(l, 100000);
  assert.equal(r.loan.status, 'closed'); assert.equal(r.interestPaid, 0);
});
test('each overdue day adds 0.30% of the unpaid principal', () => {
  const l = b.accrue(b.newLoan(100000, T0, cfg), T0 + 13 * D + 5, cfg);   // 3 full overdue days
  assert.equal(l.interest_owed, 900);
  assert.equal(b.accrue(l, T0 + 13 * D + 6, cfg).interest_owed, 900);    // idempotent within the day
});
test('payment covers interest first, then principal', () => {
  const l = b.accrue(b.newLoan(100000, T0, cfg), T0 + 13 * D, cfg);
  const r = b.repay(l, 5000);
  assert.equal(r.interestPaid, 900); assert.equal(r.loan.principal_left, 95900);
});
test('interest stops at the cap', () => {
  const l = b.accrue(b.newLoan(100000, T0, cfg), T0 + 2000 * D, cfg);
  assert.equal(l.interest_total, 100000);
});
