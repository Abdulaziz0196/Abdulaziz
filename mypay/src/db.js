'use strict';
const { DatabaseSync } = require('node:sqlite');

function open(file) {
  const db = new DatabaseSync(file);
  db.exec(`
  PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS users(
    id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT,
    credit_limit INTEGER NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS otps(
    phone TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
  -- We never store card numbers. Only the gateway token and the last 4 digits.
  CREATE TABLE IF NOT EXISTS cards(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    token TEXT NOT NULL, last4 TEXT NOT NULL, brand TEXT NOT NULL,
    status TEXT NOT NULL, created_at INTEGER NOT NULL);
  -- Every money movement is a row. Wallet balance = sum(amount) where account='wallet'.
  CREATE TABLE IF NOT EXISTS ledger(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    account TEXT NOT NULL CHECK(account IN ('wallet','credit')),
    kind TEXT NOT NULL, amount INTEGER NOT NULL, memo TEXT, created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, id);
  CREATE TABLE IF NOT EXISTS loans(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), memo TEXT,
    principal INTEGER NOT NULL, principal_left INTEGER NOT NULL,
    interest_owed INTEGER NOT NULL, interest_total INTEGER NOT NULL,
    created_at INTEGER NOT NULL, due_at INTEGER NOT NULL, accrued_until INTEGER NOT NULL,
    status TEXT NOT NULL);
  -- Click top-ups. merchant_trans_id in Click's requests is topups.id.
  CREATE TABLE IF NOT EXISTS topups(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), amount INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('created','prepared','paid','cancelled')),
    click_trans_id TEXT, created_at INTEGER NOT NULL, paid_at INTEGER);
  -- Outgoing payments to operators and utilities. They stay 'queued' until a provider adapter settles them.
  CREATE TABLE IF NOT EXISTS payouts(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    service TEXT NOT NULL, account TEXT NOT NULL, amount INTEGER NOT NULL,
    funding TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL);
  `);
  return db;
}

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { open, tx };
