'use strict';
const crypto = require('node:crypto');
const cfg = require('./config');
const { tx } = require('./db');
const bnpl = require('./bnpl');
const { smsProvider, gateway } = require('./providers');
const makeClick = require('./click');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = m => new HttpError(400, m);
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const SERVICES = ['Ucell', 'Beeline', 'UzMobile', 'Internet', 'Elektr', 'Gaz', 'Suv', 'Maktab'];

function money(v, min, max = 1e12) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) throw bad(`Summa kamida ${min} so'm bo'lishi kerak`);
  if (n > max) throw bad('Summa juda katta');
  return n;
}
function phoneOf(v) {
  const p = String(v || '').replace(/\D/g, '').replace(/^998/, '');
  if (!/^\d{9}$/.test(p)) throw bad("Telefon raqami 9 ta raqamdan iborat bo'lishi kerak");
  return p;
}

module.exports = function make(db, now = () => Date.now()) {
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  const balance = uid => q(`SELECT COALESCE(SUM(amount),0) b FROM ledger WHERE user_id=? AND account='wallet'`, uid).b;
  const entry = (uid, account, kind, amount, memo) =>
    run('INSERT INTO ledger(user_id,account,kind,amount,memo,created_at) VALUES(?,?,?,?,?,?)', uid, account, kind, amount, memo, now());

  // Bring a loan up to date and save it.
  function freshLoan(row) {
    const l = bnpl.accrue(row, now(), cfg);
    if (l.interest_owed !== row.interest_owed || l.accrued_until !== row.accrued_until)
      run('UPDATE loans SET interest_owed=?,interest_total=?,accrued_until=? WHERE id=?', l.interest_owed, l.interest_total, l.accrued_until, row.id);
    return l;
  }
  function openLoans(uid) {
    return all(`SELECT * FROM loans WHERE user_id=? AND status='open' ORDER BY due_at`, uid).map(freshLoan);
  }

  // ---- auth ----
  function startAuth(phoneRaw) {
    const phone = phoneOf(phoneRaw), t = now();
    const closed = cfg.gateway !== 'mock' && cfg.smsProvider === 'console';   // real money but no SMS provider yet
    if (closed && !cfg.testPhones.includes(phone)) throw bad("Hozircha yopiq test: faqat ruxsat berilgan raqamlar kira oladi");
    const prev = q('SELECT sent_at FROM otps WHERE phone=?', phone);
    if (prev && t - prev.sent_at < cfg.otpResendMs) throw new HttpError(429, "Kodni qayta yuborish uchun biroz kuting");
    const code = String(crypto.randomInt(100000, 1000000));
    run('INSERT OR REPLACE INTO otps(phone,code_hash,expires_at,attempts,sent_at) VALUES(?,?,?,0,?)', phone, sha(phone + code), t + cfg.otpTtlMs, t);
    smsProvider().send(phone, `MyPay tasdiqlash kodi: ${code}. Uni hech kimga bermang.`);
    return { phone, devCode: (cfg.production || cfg.smsProvider !== 'console') ? undefined : code };   // closed test: only TEST_PHONES reach this line
  }
  function verifyAuth(phoneRaw, code) {
    const phone = phoneOf(phoneRaw), t = now();
    const o = q('SELECT * FROM otps WHERE phone=?', phone);
    if (!o || o.expires_at < t) throw bad('Kod eskirgan. Yangi kod so\'rang');
    if (o.attempts >= cfg.otpMaxAttempts) throw new HttpError(429, "Urinishlar ko'p. Yangi kod so'rang");
    run('UPDATE otps SET attempts=attempts+1 WHERE phone=?', phone);
    if (sha(phone + String(code).trim()) !== o.code_hash) throw bad("Kod noto'g'ri");
    run('DELETE FROM otps WHERE phone=?', phone);
    let u = q('SELECT * FROM users WHERE phone=?', phone), isNew = false;
    if (!u) {
      run('INSERT INTO users(phone,credit_limit,created_at) VALUES(?,?,?)', phone, cfg.defaultCreditLimit, t);
      u = q('SELECT * FROM users WHERE phone=?', phone); isNew = true;
    }
    const token = crypto.randomBytes(32).toString('hex');
    run('INSERT INTO sessions VALUES(?,?,?)', sha(token), u.id, t + cfg.sessionTtlMs);
    return { token, isNew };
  }
  function userByToken(token) {
    if (!token) return null;
    const s = q('SELECT * FROM sessions WHERE token_hash=? AND expires_at>?', sha(token), now());
    return s ? q('SELECT * FROM users WHERE id=?', s.user_id) : null;
  }
  const logout = token => run('DELETE FROM sessions WHERE token_hash=?', sha(token));

  // ---- profile ----
  function setName(u, name) {
    name = String(name || '').trim().slice(0, 24);
    if (name.length < 2) throw bad('Ismni kiriting');
    run('UPDATE users SET name=? WHERE id=?', name, u.id);
  }
  function me(uid) {
    const u = q('SELECT * FROM users WHERE id=?', uid);
    const loans = openLoans(uid);
    const used = loans.reduce((s, l) => s + bnpl.owed(l), 0);
    return {
      phone: u.phone, name: u.name, balance: balance(uid),
      credit: { limit: u.credit_limit, used, available: Math.max(0, u.credit_limit - used), graceDays: cfg.graceDays, dailyRatePct: cfg.dailyRateBp / 100 },
      loans: loans.map(l => ({ id: l.id, memo: l.memo, principal: l.principal, owed: bnpl.owed(l), interestOwed: l.interest_owed,
        dueAt: l.due_at, daysLeft: bnpl.daysLeft(l, now()), overdue: now() > l.due_at })),
      cards: all(`SELECT id,last4,brand,status FROM cards WHERE user_id=? AND status!='removed' ORDER BY id`, uid),
      services: SERVICES,
    };
  }
  const history = uid => all('SELECT id,account,kind,amount,memo,created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100', uid);

  // ---- cards ----
  function linkCard(uid, body) {
    let r; try { r = gateway().linkCard(body); } catch (e) { throw bad(e.message); }
    const dup = q(`SELECT id FROM cards WHERE user_id=? AND last4=? AND brand=? AND status!='removed'`, uid, r.last4, r.brand);
    if (dup) throw bad('Bu karta allaqachon ulangan');
    const info = run('INSERT INTO cards(user_id,token,last4,brand,status,created_at) VALUES(?,?,?,?,?,?)', uid, r.token, r.last4, r.brand, r.needsCode ? 'pending' : 'active', now());
    return { cardId: Number(info.lastInsertRowid), needsCode: r.needsCode };
  }
  function confirmCard(uid, cardId, code) {
    cardId = Number(cardId); if (!Number.isInteger(cardId)) throw bad('Kartani tanlang');
    const c = q(`SELECT * FROM cards WHERE id=? AND user_id=? AND status='pending'`, cardId, uid);
    if (!c) throw bad('Karta topilmadi');
    if (!gateway().confirmCard(c.token, code)) throw bad("Tasdiqlash kodi noto'g'ri");
    run(`UPDATE cards SET status='active' WHERE id=?`, c.id);
  }
  function removeCard(uid, id) { id = Number(id); if (!Number.isInteger(id)) throw bad('Kartani tanlang'); run(`UPDATE cards SET status='removed' WHERE id=? AND user_id=?`, id, uid); }

  // ---- money ----
  function topup(uid, cardId, amount) {
    cardId = Number(cardId); if (!Number.isInteger(cardId)) throw bad('Karta tanlang');
    amount = money(amount, 1000, cfg.maxTopup);
    const c = q(`SELECT * FROM cards WHERE id=? AND user_id=? AND status='active'`, cardId, uid);
    if (!c) throw bad('Karta tanlang');
    const r = gateway().charge(c.token, amount);           // charge first, record only if it worked
    if (!r.ok) throw bad("Kartadan yechib bo'lmadi");
    tx(db, () => entry(uid, 'wallet', 'topup', amount, `${c.brand} •••• ${c.last4}`));
  }
  function transfer(uid, toPhone, amount) {
    amount = money(amount, cfg.minTransfer);
    const phone = phoneOf(toPhone);
    return tx(db, () => {
      const to = q('SELECT * FROM users WHERE phone=?', phone);
      if (!to) throw bad("Bu raqam MyPay'da ro'yxatdan o'tmagan");
      if (to.id === uid) throw bad("O'zingizga o'tkazib bo'lmaydi");
      if (balance(uid) < amount) throw bad("Mablag' yetarli emas");
      const from = q('SELECT phone,name FROM users WHERE id=?', uid);
      entry(uid, 'wallet', 'transfer_out', -amount, `+998 ${phone}`);
      entry(to.id, 'wallet', 'transfer_in', amount, `+998 ${from.phone}`);
    });
  }
  function pay(uid, service, account, amount, funding) {
    if (!SERVICES.includes(service)) throw bad('Xizmatni tanlang');
    account = String(account || '').replace(/\D/g, '');
    if (account.length < 5) throw bad("Hisob raqamini to'liq kiriting");
    amount = money(amount, cfg.minPay);
    if (!['wallet', 'later'].includes(funding)) throw bad("To'lov usulini tanlang");
    return tx(db, () => {
      const memo = `${service} · ${account}`;
      if (funding === 'wallet') {
        if (balance(uid) < amount) throw bad("Mablag' yetarli emas");
        entry(uid, 'wallet', 'pay', -amount, memo);
      } else {
        const u = q('SELECT credit_limit FROM users WHERE id=?', uid);
        const used = openLoans(uid).reduce((s, l) => s + bnpl.owed(l), 0);
        if (used + amount > u.credit_limit) throw bad(`Limit yetarli emas. Mavjud: ${Math.max(0, u.credit_limit - used)} so'm`);
        const l = bnpl.newLoan(amount, now(), cfg);
        run('INSERT INTO loans(user_id,memo,principal,principal_left,interest_owed,interest_total,created_at,due_at,accrued_until,status) VALUES(?,?,?,?,?,?,?,?,?,?)',
          uid, memo, l.principal, l.principal_left, 0, 0, l.created_at, l.due_at, l.accrued_until, 'open');
        entry(uid, 'credit', 'pay_later', -amount, memo);
      }
      run('INSERT INTO payouts(user_id,service,account,amount,funding,status,created_at) VALUES(?,?,?,?,?,?,?)', uid, service, account, amount, funding, 'queued', now());
    });
  }
  function repay(uid, loanId, amount) {
    loanId = Number(loanId); if (!Number.isInteger(loanId)) throw bad('Nasiyani tanlang');
    return tx(db, () => {
      const row = q(`SELECT * FROM loans WHERE id=? AND user_id=? AND status='open'`, loanId, uid);
      if (!row) throw bad('Nasiya topilmadi');
      const l = freshLoan(row);
      amount = Math.min(money(amount, 1), bnpl.owed(l));
      if (balance(uid) < amount) throw bad("Hamyonda mablag' yetarli emas. Avval hisobni to'ldiring");
      const r = bnpl.repay(l, amount);
      run('UPDATE loans SET principal_left=?,interest_owed=?,status=? WHERE id=?', r.loan.principal_left, r.loan.interest_owed, r.loan.status, row.id);
      entry(uid, 'wallet', 'repay', -r.applied, `Nasiya #${row.id}`);
      entry(uid, 'credit', 'repay', r.applied, `Nasiya #${row.id}`);
      return { applied: r.applied, closed: r.loan.status === 'closed' };
    });
  }

  const click = makeClick(db, entry, now);
  return { click, startAuth, verifyAuth, userByToken, logout, setName, me, history, linkCard, confirmCard, removeCard,
           topup, transfer, pay, repay, balance };
};
module.exports.HttpError = HttpError;
