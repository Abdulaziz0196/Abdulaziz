'use strict';
// Pay-later maths. Pure functions, no database, easy to test.
const DAY = 86400000;

function newLoan(principal, now, cfg) {
  const due = now + cfg.graceDays * DAY;
  return { principal, principal_left: principal, interest_owed: 0, interest_total: 0,
           created_at: now, due_at: due, accrued_until: due, status: 'open' };
}

// Interest starts the day after due_at: every full overdue day adds rate * unpaid principal.
function accrue(loan, now, cfg) {
  const l = { ...loan };
  if (l.status !== 'open' || l.principal_left <= 0) return l;
  const start = Math.max(l.accrued_until, l.due_at);
  const days = Math.floor((now - start) / DAY);
  if (days <= 0) return l;
  const cap = Math.round(l.principal * cfg.maxInterestPct / 100);
  let add = Math.round(l.principal_left * cfg.dailyRateBp * days / 10000);
  add = Math.max(0, Math.min(add, cap - l.interest_total));
  l.interest_owed += add;
  l.interest_total += add;
  l.accrued_until = start + days * DAY;
  return l;
}

const owed = l => l.principal_left + l.interest_owed;

// Payment goes to interest first, then principal. Returns the updated loan and what was applied.
function repay(loan, amount) {
  const l = { ...loan };
  const payI = Math.min(amount, l.interest_owed);
  const payP = Math.min(amount - payI, l.principal_left);
  l.interest_owed -= payI;
  l.principal_left -= payP;
  if (l.principal_left === 0 && l.interest_owed === 0) l.status = 'closed';
  return { loan: l, applied: payI + payP, interestPaid: payI, principalPaid: payP };
}

function daysLeft(loan, now) { return Math.ceil((loan.due_at - now) / DAY); }

module.exports = { DAY, newLoan, accrue, repay, owed, daysLeft };
