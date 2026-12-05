'use strict';
// Ma'lumotlar bazasi: Node 22.5+ da o'rnatilgan node:sqlite; eski Node (hosting) uchun sql.js (WASM, kompilyatsiyasiz).
const fs = require('node:fs');
const path = require('node:path');

const SCHEMA = `
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, username TEXT, balance INTEGER NOT NULL DEFAULT 0,
      ref_by INTEGER, trial_used INTEGER NOT NULL DEFAULT 0, paid_once INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS subs(user_id INTEGER PRIMARY KEY, expire INTEGER NOT NULL, devices INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS keys(
      user_id INTEGER NOT NULL, idx INTEGER NOT NULL, marzban_user TEXT NOT NULL, sub_url TEXT,
      PRIMARY KEY(user_id, idx));
    CREATE TABLE IF NOT EXISTS invoices(
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, method TEXT NOT NULL,
      currency TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL,
      created INTEGER NOT NULL, expires INTEGER NOT NULL, proof TEXT);
    CREATE TABLE IF NOT EXISTS ledger(
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, delta INTEGER NOT NULL,
      reason TEXT NOT NULL, ts INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS promos(code TEXT PRIMARY KEY, kop INTEGER NOT NULL, uses_left INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS promo_uses(code TEXT NOT NULL, user_id INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(code, user_id));
    CREATE TABLE IF NOT EXISTS reminders(user_id INTEGER NOT NULL, expire INTEGER NOT NULL, PRIMARY KEY(user_id, expire));
`;

function mkdir(file) { if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true }); }

let native = null;
try { native = require('node:sqlite'); } catch { /* eski Node: sql.js ishlatiladi */ }

/** Node 22.5+: sinxron ochiladi. */
function open(file) {
  if (!native) throw new Error('node:sqlite yo\'q (Node < 22.5): openAsync() ishlating');
  mkdir(file);
  const db = new native.DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;' + SCHEMA);
  return db;
}

/** Har qanday Node 18+: node:sqlite bo'lsa uni, bo'lmasa sql.js ni ochadi. */
async function openAsync(file, { forceSqlJs = false } = {}) {
  if (native && !forceSqlJs) return open(file);
  let initSqlJs;
  try { initSqlJs = require('sql.js'); } catch {
    throw new Error("Node 22.5 dan eski: 'npm install sql.js' kerak (yoki Node 22.5+ tanlang)");
  }
  const SQL = await initSqlJs();
  mkdir(file);
  const mem = file === ':memory:';
  const raw = new SQL.Database(!mem && fs.existsSync(file) ? fs.readFileSync(file) : undefined);
  raw.exec(SCHEMA);
  return new SqlJsAdapter(raw, mem ? null : file);
}

/** sql.js ni node:sqlite (DatabaseSync) kabi ishlatadi: prepare().get/all/run, exec. Diskka o'zgarishdan keyin yoziladi. */
class SqlJsAdapter {
  constructor(raw, file) {
    this.raw = raw; this.file = file; this.inTx = false; this.timer = null; this.closed = false;
    if (file) process.once('exit', () => this.flush());
  }
  exec(sql) {
    const s = sql.trim().toUpperCase();
    if (s.startsWith('BEGIN')) { this.raw.exec('BEGIN'); this.inTx = true; return; }
    this.raw.exec(sql);
    if (s.startsWith('COMMIT') || s.startsWith('ROLLBACK')) this.inTx = false;
    this.dirty();
  }
  prepare(sql) {
    const self = this;
    const rows = (params) => {
      const st = self.raw.prepare(sql);
      try {
        st.bind(params.map((v) => (v === undefined ? null : v)));
        const out = [];
        while (st.step()) out.push(st.getAsObject());
        return out;
      } finally { st.free(); }
    };
    return {
      get: (...p) => rows(p)[0],
      all: (...p) => rows(p),
      run: (...p) => {
        rows(p);
        const changes = self.raw.getRowsModified();
        const id = self.raw.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
        self.dirty();
        return { changes, lastInsertRowid: id };
      },
    };
  }
  dirty() {
    if (!this.file || this.inTx) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }
  flush() {
    if (!this.file || this.closed) return;
    clearTimeout(this.timer);
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, Buffer.from(this.raw.export()));
    fs.renameSync(tmp, this.file);
  }
  close() { this.flush(); this.closed = true; this.raw.close(); }
}

module.exports = { open, openAsync, SqlJsAdapter };
