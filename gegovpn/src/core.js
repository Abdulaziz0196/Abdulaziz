'use strict';
// Biznes mantiq: balans, sotib olish, sinov, referal, to'lov hisoblari. Telegramdan mustaqil (test qilish oson).
const P = require('./pricing');
const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);

class Core {
  constructor({ db, marzban, defaultRate = 150, clock = now }) {
    this.db = db; this.mz = marzban; this.clock = clock; this.defaultRate = defaultRate;
  }
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  // ---- sozlamalar
  getRate() { const r = this.db.prepare('SELECT v FROM settings WHERE k=?').get('rate'); return r ? Number(r.v) : this.defaultRate; }
  setRate(v) { this.db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run('rate', String(v)); }
  // ---- foydalanuvchi
  user(id) { return this.db.prepare('SELECT * FROM users WHERE id=?').get(id); }
  ensureUser(id, username, refBy) {
    let u = this.user(id);
    if (u) return u;
    if (refBy && (refBy === id || !this.user(refBy))) refBy = null;
    this.db.prepare('INSERT INTO users(id,username,ref_by,created) VALUES(?,?,?,?)').run(id, username || null, refBy || null, this.clock());
    return this.user(id);
  }
  sub(id) { return this.db.prepare('SELECT * FROM subs WHERE user_id=?').get(id); }
  keys(id) { return this.db.prepare('SELECT * FROM keys WHERE user_id=? ORDER BY idx').all(id); }
  isActive(id) { const s = this.sub(id); return !!s && s.expire > this.clock(); }
  _ledger(id, delta, reason) {
    this.db.prepare('UPDATE users SET balance=balance+? WHERE id=?').run(delta, id);
    this.db.prepare('INSERT INTO ledger(user_id,delta,reason,ts) VALUES(?,?,?,?)').run(id, delta, reason, this.clock());
  }
  credit(id, kopeks, reason) { this.tx(() => this._ledger(id, kopeks, reason)); }
  // ---- Marzban bilan sinxronlash: har bir qurilma uchun alohida kalit
  async provision(id, expire, devices) {
    const existing = this.keys(id);
    for (let i = 0; i < devices; i++) {
      const name = `g${id}_${i + 1}`;
      const url = await this.mz.upsert(name, expire);
      this.db.prepare('INSERT INTO keys(user_id,idx,marzban_user,sub_url) VALUES(?,?,?,?) ON CONFLICT(user_id,idx) DO UPDATE SET sub_url=excluded.sub_url')
        .run(id, i + 1, name, url);
    }
    for (const k of existing.filter((k) => k.idx > devices)) {
      await this.mz.remove(k.marzban_user);
      this.db.prepare('DELETE FROM keys WHERE user_id=? AND idx=?').run(id, k.idx);
    }
    this.db.prepare('INSERT INTO subs(user_id,expire,devices) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET expire=excluded.expire, devices=excluded.devices')
      .run(id, expire, devices);
  }
  // ---- 3 kunlik bepul sinov (faqat bir marta, 1 qurilma)
  async startTrial(id) {
    const u = this.user(id);
    if (!u) throw new Error('Foydalanuvchi topilmadi');
    if (u.trial_used || u.paid_once) return { ok: false, reason: 'used' };
    this.db.prepare('UPDATE users SET trial_used=1 WHERE id=?').run(id);
    try {
      await this.provision(id, this.clock() + P.TRIAL_DAYS * DAY, 1);
    } catch (e) {
      this.db.prepare('UPDATE users SET trial_used=0 WHERE id=?').run(id);
      throw e;
    }
    return { ok: true, keys: this.keys(id), sub: this.sub(id) };
  }
  // ---- Sotib olish (balansdan). Mavjud obuna bo'lsa muddat ustiga qo'shiladi.
  async purchase(id, months, devices) {
    const rub = P.priceRub(months, devices); const cost = P.kop(rub);
    const u = this.user(id);
    if (!u) throw new Error('Foydalanuvchi topilmadi');
    if (u.balance < cost) return { ok: false, reason: 'balance', need: cost - u.balance, cost };
    const before = this.sub(id); const t = this.clock();
    const base = before && before.expire > t ? before.expire : t;
    const expire = base + months * 30 * DAY;
    const firstPaid = !u.paid_once;
    this.tx(() => {
      if (this.user(id).balance < cost) throw new Error('balance');
      this._ledger(id, -cost, `buy ${months}m x${devices}`);
      this.db.prepare('UPDATE users SET paid_once=1 WHERE id=?').run(id);
    });
    try {
      await this.provision(id, expire, devices);
    } catch (e) {
      this.tx(() => { this._ledger(id, cost, 'refund: provisioning failed'); if (firstPaid) this.db.prepare('UPDATE users SET paid_once=0 WHERE id=?').run(id); });
      throw e;
    }
    let bonusTo = null;
    if (firstPaid && u.ref_by) {
      this.credit(u.ref_by, P.kop(P.REFERRAL_BONUS), `referral ${id}`);
      bonusTo = u.ref_by;
    }
    return { ok: true, cost, expire, devices, keys: this.keys(id), bonusTo };
  }
  // ---- To'lov hisoblari
  _pendingAmounts() {
    return new Set(this.db.prepare("SELECT amount FROM invoices WHERE method='humo' AND status='pending' AND expires>?").all(this.clock()).map((r) => r.amount));
  }
  // Humo avtomatik: so'm miqdoriga 1..99 so'm tasodifiy qo'shiladi, shu orqali to'lov kimniki ekani aniqlanadi.
  createHumoInvoice(userId, baseUzs, ttlMin = 30) {
    const used = this._pendingAmounts();
    for (let tries = 0; tries < 200; tries++) {
      const amount = baseUzs + 1 + Math.floor(Math.random() * 99);
      if (!used.has(amount)) {
        const t = this.clock();
        const r = this.db.prepare("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(?,?,?,?,?,?,?)")
          .run(userId, 'humo', 'UZS', amount, 'pending', t, t + ttlMin * 60);
        return this.invoice(Number(r.lastInsertRowid));
      }
    }
    throw new Error('Hozir band, keyinroq urinib ko\'ring');
  }
  createManualInvoice(userId, currency, amount) {
    const t = this.clock();
    const r = this.db.prepare("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(?,?,?,?,?,?,?)")
      .run(userId, 'manual', currency, amount, 'pending', t, t + 24 * 3600);
    return this.invoice(Number(r.lastInsertRowid));
  }
  awaitingProof(userId) { return this.db.prepare("SELECT * FROM invoices WHERE user_id=? AND method='manual' AND status='pending' AND proof IS NULL AND expires>? ORDER BY id DESC LIMIT 1").get(userId, this.clock()); }
  invoice(id) { return this.db.prepare('SELECT * FROM invoices WHERE id=?').get(id); }
  attachProof(invoiceId, proof) { this.db.prepare("UPDATE invoices SET proof=? WHERE id=? AND status='pending'").run(proof, invoiceId); }
  _kopFor(inv) { return inv.currency === 'RUB' ? P.kop(inv.amount) : P.uzsToKop(inv.amount, this.getRate()); }
  // Invoice'ni tasdiqlaydi va balansga qo'shadi (ikki marta qo'shilmaydi).
  settle(invoiceId, note = 'topup') {
    return this.tx(() => {
      const inv = this.invoice(invoiceId);
      if (!inv || inv.status !== 'pending') return null;
      const k = this._kopFor(inv);
      this.db.prepare("UPDATE invoices SET status='paid' WHERE id=?").run(invoiceId);
      this._ledger(inv.user_id, k, `${note} #${invoiceId} ${inv.amount} ${inv.currency}`);
      return { inv, kopeks: k };
    });
  }
  reject(invoiceId) { return this.db.prepare("UPDATE invoices SET status='rejected' WHERE id=? AND status='pending'").run(invoiceId).changes > 0; }
  // Humo webhook: to'langan so'm miqdoriga mos kutayotgan invoice'ni topadi.
  matchHumo(amountUzs) {
    const inv = this.db.prepare("SELECT * FROM invoices WHERE method='humo' AND status='pending' AND amount=? AND expires>? ORDER BY id DESC LIMIT 1")
      .get(amountUzs, this.clock());
    return inv ? this.settle(inv.id, 'humo') : null;
  }
  // ---- admin panel
  adminStats() {
    const q = (s, ...a) => this.db.prepare(s).get(...a); const t = this.clock();
    const inc = (since) => q("SELECT COALESCE(SUM(delta),0) s FROM ledger WHERE delta>0 AND ts>? AND (reason LIKE 'manual%' OR reason LIKE 'humo%' OR reason LIKE 'topup%')", since).s;
    return { ...this.stats(), rate: this.getRate(),
      today: q('SELECT COUNT(*) c FROM users WHERE created>?', t - DAY).c,
      trials: q('SELECT COUNT(*) c FROM users WHERE trial_used=1').c,
      pending: q("SELECT COUNT(*) c FROM invoices WHERE method='manual' AND status='pending' AND proof IS NOT NULL").c,
      income7: inc(t - 7 * DAY), income30: inc(t - 30 * DAY) };
  }
  pendingInvoices() {
    return this.db.prepare(`SELECT i.*, u.username FROM invoices i LEFT JOIN users u ON u.id=i.user_id
      WHERE i.method='manual' AND i.status='pending' AND i.proof IS NOT NULL ORDER BY i.id DESC LIMIT 50`).all();
  }
  findUsers(q) {
    q = String(q || '').trim().replace(/^@/, '');
    const sel = `SELECT u.*, s.expire, s.devices FROM users u LEFT JOIN subs s ON s.user_id=u.id`;
    if (!q) return this.db.prepare(`${sel} ORDER BY u.created DESC LIMIT 30`).all();
    if (/^\d+$/.test(q)) return this.db.prepare(`${sel} WHERE u.id=?`).all(Number(q));
    return this.db.prepare(`${sel} WHERE u.username LIKE ? ORDER BY u.created DESC LIMIT 30`).all(`%${q}%`);
  }
  userIds() { return this.db.prepare('SELECT id FROM users').all().map((r) => r.id); }
  stats() {
    const q = (s) => this.db.prepare(s).get();
    return { users: q('SELECT COUNT(*) c FROM users').c, active: q('SELECT COUNT(*) c FROM subs WHERE expire>' + this.clock()).c,
      paid: q('SELECT COUNT(*) c FROM users WHERE paid_once=1').c, balance: q('SELECT COALESCE(SUM(balance),0) s FROM users').s };
  }
}
module.exports = { Core, DAY };
