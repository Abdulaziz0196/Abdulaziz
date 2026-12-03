'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openAsync } = require('../src/db');

test('sql.js zaxira bazasi: yozadi, tranzaksiya, diskka saqlaydi va qayta ochadi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gego-'));
  const file = path.join(dir, 'data', 'g.db');
  const db = await openAsync(file, { forceSqlJs: true });
  const r = db.prepare('INSERT INTO users(id,username,created) VALUES(?,?,?)').run(7, 'a', 1);
  assert.equal(r.changes, 1);
  const inv = db.prepare("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(7,'humo','UZS',100,'pending',1,2)").run();
  assert.equal(Number(inv.lastInsertRowid), 1);
  db.exec('BEGIN IMMEDIATE');
  db.prepare('UPDATE users SET balance=balance+? WHERE id=?').run(500, 7);
  db.exec('ROLLBACK');
  assert.equal(db.prepare('SELECT balance FROM users WHERE id=?').get(7).balance, 0);
  db.prepare('UPDATE users SET balance=? WHERE id=?').run(900, 7);
  assert.equal(db.prepare('SELECT * FROM users').all().length, 1);
  db.close();
  const db2 = await openAsync(file, { forceSqlJs: true });
  assert.equal(db2.prepare('SELECT balance FROM users WHERE id=?').get(7).balance, 900);
  assert.equal(db2.prepare('SELECT username FROM users WHERE id=?').get(999), undefined);
  db2.close();
});
