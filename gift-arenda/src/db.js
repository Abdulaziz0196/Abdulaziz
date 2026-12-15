'use strict';
const { DatabaseSync } = require('node:sqlite');

function open(file) {
  const db = new DatabaseSync(file);
  db.exec(`
  PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS users(
    id INTEGER PRIMARY KEY,                -- Telegram user id
    username TEXT, first_name TEXT, photo_url TEXT,
    balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
    created_at INTEGER NOT NULL);
  -- The bot connected to a Telegram Business account. Needed to move gifts automatically.
  CREATE TABLE IF NOT EXISTS connections(
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, user_chat_id INTEGER NOT NULL,
    can_view INTEGER NOT NULL, can_transfer INTEGER NOT NULL, can_stars INTEGER NOT NULL,
    enabled INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS conn_user ON connections(user_id, updated_at);
  CREATE TABLE IF NOT EXISTS listings(
    id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
    kind TEXT NOT NULL CHECK(kind IN ('gift','username','number','other')),
    delivery TEXT NOT NULL CHECK(delivery IN ('auto','manual')),
    title TEXT NOT NULL, description TEXT,
    gift_name TEXT,                        -- unique gift slug, e.g. PlushPepe-123. Stays the same between owners
    collection TEXT, model TEXT, backdrop TEXT, symbol TEXT,
    color_center INTEGER, color_edge INTEGER,
    thumb_file_id TEXT, sticker_file_id TEXT,
    transfer_cost INTEGER NOT NULL DEFAULT 0,
    price_per_day INTEGER NOT NULL DEFAULT 0, deposit INTEGER NOT NULL DEFAULT 0,
    min_days INTEGER NOT NULL DEFAULT 1, max_days INTEGER NOT NULL DEFAULT 7,
    status TEXT NOT NULL CHECK(status IN ('draft','active','rented','hidden','lost','gone')),
    rent_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS listing_gift ON listings(owner_id, gift_name) WHERE gift_name IS NOT NULL;
  CREATE INDEX IF NOT EXISTS listing_status ON listings(status, kind);
  CREATE TABLE IF NOT EXISTS rentals(
    id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL REFERENCES listings(id),
    renter_id INTEGER NOT NULL REFERENCES users(id), owner_id INTEGER NOT NULL REFERENCES users(id),
    days INTEGER NOT NULL, price INTEGER NOT NULL, fee INTEGER NOT NULL, deposit INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('delivering','awaiting_owner','active','returning','overdue','returned','cancelled','lost')),
    start_at INTEGER, end_at INTEGER, next_try_at INTEGER, tries INTEGER NOT NULL DEFAULT 0,
    reminded INTEGER NOT NULL DEFAULT 0, last_error TEXT,
    created_at INTEGER NOT NULL, closed_at INTEGER);
  CREATE INDEX IF NOT EXISTS rental_status ON rentals(status, end_at);
  -- Every balance change is a row here; users.balance is the running total.
  CREATE TABLE IF NOT EXISTS ledger(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    kind TEXT NOT NULL, amount INTEGER NOT NULL, ref TEXT, memo TEXT, created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, id);
  CREATE TABLE IF NOT EXISTS payments(
    charge_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, stars INTEGER NOT NULL, created_at INTEGER NOT NULL);
  -- Website logins: the browser shows a one-time code, the user confirms it in the bot.
  CREATE TABLE IF NOT EXISTS login_codes(
    code_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS favorites(
    user_id INTEGER NOT NULL REFERENCES users(id), listing_id INTEGER NOT NULL REFERENCES listings(id),
    created_at INTEGER NOT NULL, PRIMARY KEY(user_id, listing_id));
  -- Telegram gifts and Premium bought from the balance (the bot pays with its own Stars).
  CREATE TABLE IF NOT EXISTS orders(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), target_id INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('gift','premium')), item TEXT NOT NULL, stars INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','done','failed')), error TEXT, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS withdrawals(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), amount INTEGER NOT NULL,
    details TEXT, status TEXT NOT NULL CHECK(status IN ('pending','paid','rejected')),
    created_at INTEGER NOT NULL, closed_at INTEGER);
  `);
  // Columns added after the first release.
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!cols.includes('ref_by')) db.exec('ALTER TABLE users ADD COLUMN ref_by INTEGER');
  const rc = db.prepare('PRAGMA table_info(rentals)').all().map(c => c.name);
  if (!rc.includes('minutes')) db.exec('ALTER TABLE rentals ADD COLUMN minutes INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('banned')) db.exec('ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0');
  const pc = db.prepare('PRAGMA table_info(payments)').all().map(c => c.name);
  if (!rc.includes('manual_return')) db.exec('ALTER TABLE rentals ADD COLUMN manual_return INTEGER NOT NULL DEFAULT 0');
  if (!pc.includes('sum')) db.exec('ALTER TABLE payments ADD COLUMN sum INTEGER NOT NULL DEFAULT 0');
  db.exec('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  return db;
}

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { open, tx };
