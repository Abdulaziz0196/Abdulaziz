'use strict';
// Click SHOP API (Prepare / Complete), written from the merchant guide:
//   sign_string = md5(click_trans_id + service_id + SECRET_KEY + merchant_trans_id
//                     + merchant_prepare_id (Complete only) + amount + action + sign_time)
// Error codes: 0 ok, -1 bad sign, -2 bad amount, -3 unknown action, -4 already paid,
//              -5 no such payment, -6 not prepared, -8 missing fields, -9 cancelled.
const crypto = require('node:crypto');
const cfg = require('./config');
const { tx } = require('./db');

const md5 = s => crypto.createHash('md5').update(s).digest('hex');
const PREPARE_FIELDS = ['click_trans_id', 'service_id', 'merchant_trans_id', 'amount', 'action', 'sign_time', 'sign_string'];
const NOTES = { 0: 'Success', '-1': 'SIGN CHECK FAILED!', '-2': 'Incorrect parameter amount', '-3': 'Action not found',
  '-4': 'Already paid', '-5': 'Transaction does not exist', '-6': 'Transaction not prepared', '-8': 'Error in request from click', '-9': 'Transaction cancelled' };

function signOk(p, complete, secret) {
  const base = String(p.click_trans_id) + p.service_id + secret + p.merchant_trans_id + (complete ? p.merchant_prepare_id : '') + p.amount + p.action + p.sign_time;
  const a = Buffer.from(md5(base)), b = Buffer.from(String(p.sign_string || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const tiyin = v => Math.round(parseFloat(v) * 100);

module.exports = function makeClick(db, entry, now = () => Date.now()) {
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const enabled = () => cfg.gateway === 'click' && cfg.click.serviceId && cfg.click.merchantId && cfg.click.secretKey;
  const reply = (p, error, extra = {}) => ({ click_trans_id: p.click_trans_id, merchant_trans_id: p.merchant_trans_id, ...extra, error, error_note: NOTES[error] });

  function createTopup(uid, amount) {
    if (!enabled()) throw Object.assign(new Error("Click ulanmagan"), { status: 400 });
    if (!Number.isInteger(amount) || amount < 1000 || amount > cfg.maxTopup) throw Object.assign(new Error("Summa 1 000 so'mdan kam bo'lmasligi kerak"), { status: 400 });
    const id = Number(run('INSERT INTO topups(user_id,amount,status,created_at) VALUES(?,?,?,?)', uid, amount, 'created', now()).lastInsertRowid);
    const u = new URL('https://my.click.uz/services/pay');
    u.searchParams.set('service_id', cfg.click.serviceId);
    u.searchParams.set('merchant_id', cfg.click.merchantId);
    u.searchParams.set('amount', amount.toFixed(2));
    u.searchParams.set('transaction_param', String(id));
    if (cfg.baseUrl) u.searchParams.set('return_url', `${cfg.baseUrl}/?paid=${id}`);
    return { topupId: id, payUrl: u.toString() };
  }

  function check(p, complete) {
    if (!enabled()) return -8;
    const need = complete ? [...PREPARE_FIELDS, 'merchant_prepare_id'] : PREPARE_FIELDS;
    if (need.some(k => p[k] === undefined || p[k] === '')) return -8;
    if (String(p.service_id) !== String(cfg.click.serviceId) || !signOk(p, complete, cfg.click.secretKey)) return -1;
    if (Number(p.action) !== (complete ? 1 : 0)) return -3;
    return 0;
  }

  function prepare(p) {
    const e = check(p, false); if (e) return reply(p, e);
    return tx(db, () => {
      const t = q('SELECT * FROM topups WHERE id=?', Number(p.merchant_trans_id));
      if (!t) return reply(p, -5);
      if (t.status === 'paid') return reply(p, -4);
      if (t.status === 'cancelled') return reply(p, -9);
      if (tiyin(p.amount) !== t.amount * 100) return reply(p, -2);
      run(`UPDATE topups SET status='prepared', click_trans_id=? WHERE id=?`, String(p.click_trans_id), t.id);
      return reply(p, 0, { merchant_prepare_id: t.id });
    });
  }

  function complete(p) {
    const e = check(p, true); if (e) return reply(p, e);
    return tx(db, () => {
      const t = q('SELECT * FROM topups WHERE id=?', Number(p.merchant_trans_id));
      if (!t) return reply(p, -5);
      if (Number(p.merchant_prepare_id) !== t.id) return reply(p, -6);
      if (t.status === 'paid') return reply(p, -4);
      if (t.status === 'cancelled') return reply(p, -9);
      if (t.status !== 'prepared' || t.click_trans_id !== String(p.click_trans_id)) return reply(p, -6);
      if (tiyin(p.amount) !== t.amount * 100) return reply(p, -2);
      if (Number(p.error) < 0) {                       // Click says the payment failed
        run(`UPDATE topups SET status='cancelled' WHERE id=?`, t.id);
        return reply(p, -9, { merchant_confirm_id: t.id });
      }
      run(`UPDATE topups SET status='paid', paid_at=? WHERE id=?`, now(), t.id);
      entry(t.user_id, 'wallet', 'topup', t.amount, 'Click');   // credited exactly once: status flips under the same transaction
      return reply(p, 0, { merchant_confirm_id: t.id });
    });
  }
  const status = (uid, id) => q('SELECT id,amount,status FROM topups WHERE id=? AND user_id=?', id, uid);
  return { enabled, createTopup, prepare, complete, status, md5 };
};
