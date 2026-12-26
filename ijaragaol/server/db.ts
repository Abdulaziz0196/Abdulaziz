import { DatabaseSync } from 'node:sqlite';
import { ensureDbDir } from './config.ts';

export type DB = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL DEFAULT '',
  username TEXT,
  photo_url TEXT,
  balance INTEGER NOT NULL DEFAULT 0,
  referrer_id INTEGER,
  referral_paid INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS listings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('gift','username','number','other')),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  price_per_day INTEGER NOT NULL CHECK(price_per_day > 0),
  min_days INTEGER NOT NULL DEFAULT 1,
  max_days INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','rented','hidden')),
  meta TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listings_kind ON listings(kind, status);
CREATE TABLE IF NOT EXISTS rentals(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL,
  renter_id INTEGER NOT NULL,
  owner_id INTEGER NOT NULL,
  days INTEGER NOT NULL,
  rent INTEGER NOT NULL,
  fee INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','ended','returned','cancelled')),
  created_at INTEGER NOT NULL,
  starts_at INTEGER,
  ends_at INTEGER,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_rentals_renter ON rentals(renter_id);
CREATE INDEX IF NOT EXISTS idx_rentals_owner ON rentals(owner_id);
CREATE TABLE IF NOT EXISTS ledger(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id);
CREATE TABLE IF NOT EXISTS ton_box(
  n INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL,
  nft TEXT NOT NULL,
  address TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'moving',
  used_by INTEGER,
  moved_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ad_groups(
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  ads INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  err TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS ai_mem(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_hist(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  t INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ton_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rental_id INTEGER,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS loans(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'gift',
  item TEXT NOT NULL DEFAULT '',
  appraisal INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0,
  fee INTEGER NOT NULL DEFAULT 0,
  days INTEGER NOT NULL DEFAULT 14,
  status TEXT NOT NULL DEFAULT 'requested',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  decided_at INTEGER,
  due_at INTEGER,
  closed_at INTEGER
);
CREATE TABLE IF NOT EXISTS withdrawals(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  card TEXT NOT NULL,
  holder TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','rejected')),
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE TABLE IF NOT EXISTS promo_codes(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL CHECK(amount > 0),
  max_uses INTEGER NOT NULL DEFAULT 0,
  per_user INTEGER NOT NULL DEFAULT 1,
  user_id INTEGER,
  expires_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  used INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS promo_uses(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS promo_uses_ix ON promo_uses(code_id, user_id);
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'stars',
  title TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price > 0),
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  price INTEGER NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE TABLE IF NOT EXISTS topups(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  provider TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  from_admin INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'text' CHECK(kind IN ('text','image','voice','video')),
  body TEXT NOT NULL DEFAULT '',
  media_url TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_user ON messages(user_id, id);
CREATE TABLE IF NOT EXISTS banners(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  color TEXT NOT NULL DEFAULT 'blue',
  link_kind TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
`;

export function openDb(file: string): DB {
  ensureDbDir(file);
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(SCHEMA);
  db.exec('CREATE TABLE IF NOT EXISTS donat_packs(id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, title TEXT NOT NULL, price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0)');
  for (const [c, d] of [['offer_id', 'INTEGER'], ['cost', 'REAL NOT NULL DEFAULT 0'], ['cur', "TEXT NOT NULL DEFAULT ''"], ['stock', 'INTEGER NOT NULL DEFAULT 1'], ['needs_server', 'INTEGER NOT NULL DEFAULT 0'], ['needs_user', 'INTEGER NOT NULL DEFAULT 1'], ['price_pro', 'INTEGER NOT NULL DEFAULT 0']]) { try { db.exec(`ALTER TABLE donat_packs ADD COLUMN ${c} ${d}`); } catch { /* bor */ } }
  try { db.exec("ALTER TABLE orders ADD COLUMN meta TEXT NOT NULL DEFAULT ''"); } catch { /* bor */ }
  db.exec('CREATE TABLE IF NOT EXISTS pro_miss(ref TEXT PRIMARY KEY, user_id INTEGER NOT NULL, save INTEGER NOT NULL, t INTEGER NOT NULL, ok INTEGER NOT NULL DEFAULT 0)');
  try { db.exec('ALTER TABLE pro_miss ADD COLUMN won INTEGER NOT NULL DEFAULT 0'); } catch { /* bor */ } // 1 = Pro bor edi, haqiqatan tejaldi
  if (!(db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).some(x => x.name === 'lang')) db.exec("ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT ''");
  db.exec('CREATE TABLE IF NOT EXISTS ad_channels(src TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT \'\', cost INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT 0)');
  for (const [c, d] of [['pct', 'INTEGER NOT NULL DEFAULT 5'], ['paid', 'INTEGER NOT NULL DEFAULT 0'], ['hidden', 'INTEGER NOT NULL DEFAULT 0']]) { try { db.exec(`ALTER TABLE ad_channels ADD COLUMN ${c} ${d}`); } catch { /* bor */ } }
  if (!(db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).some(x => x.name === 'src')) db.exec("ALTER TABLE users ADD COLUMN src TEXT NOT NULL DEFAULT ''");
  for (const [c, d] of [['accepted_at', 'INTEGER'], ['terms', "TEXT NOT NULL DEFAULT ''"]]) if (!(db.prepare('PRAGMA table_info(loans)').all() as { name: string }[]).some(x => x.name === c)) db.exec(`ALTER TABLE loans ADD COLUMN ${c} ${d}`);
  if (!(db.prepare('PRAGMA table_info(ad_groups)').all() as { name: string }[]).some(x => x.name === 'username')) db.exec("ALTER TABLE ad_groups ADD COLUMN username TEXT NOT NULL DEFAULT ''");
  if (!(db.prepare('PRAGMA table_info(messages)').all() as { name: string }[]).some(c => c.name === 'ai')) db.exec('ALTER TABLE messages ADD COLUMN ai INTEGER NOT NULL DEFAULT 0');
  if (!(db.prepare('PRAGMA table_info(rentals)').all() as { name: string }[]).some(c => c.name === 'minutes')) db.exec('ALTER TABLE rentals ADD COLUMN minutes INTEGER NOT NULL DEFAULT 0');
  if (!(db.prepare('PRAGMA table_info(rentals)').all() as { name: string }[]).some(c => c.name === 'deposit')) db.exec('ALTER TABLE rentals ADD COLUMN deposit INTEGER NOT NULL DEFAULT 0');
  for (const [c, d] of [['auto_renew', 'INTEGER NOT NULL DEFAULT 0'], ['ext_days', 'INTEGER NOT NULL DEFAULT 0']] as const)
    if (!(db.prepare('PRAGMA table_info(rentals)').all() as { name: string }[]).some(x => x.name === c)) db.exec(`ALTER TABLE rentals ADD COLUMN ${c} ${d}`);
  // Ilovani haqiqatan ochgan vaqti (/start bosgani emas). Birinchi marta: balansida harakat bo'lganlar haqiqiy odam deb olinadi
  if (!(db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).some(x => x.name === 'app_seen')) { db.exec('ALTER TABLE users ADD COLUMN app_seen INTEGER NOT NULL DEFAULT 0'); db.exec('UPDATE users SET app_seen=COALESCE((SELECT MAX(created_at) FROM ledger WHERE user_id=users.id),0)'); }
  for (const [c, d] of [['last_seen', 'INTEGER NOT NULL DEFAULT 0'], ['member', 'INTEGER NOT NULL DEFAULT 0'], ['member_at', 'INTEGER NOT NULL DEFAULT 0'], ['member_left', 'INTEGER NOT NULL DEFAULT 0'], ['sub_until', 'INTEGER NOT NULL DEFAULT 0'], ['sub_auto', 'INTEGER NOT NULL DEFAULT 0'], ['coins', 'INTEGER NOT NULL DEFAULT 0'], ['streak', 'INTEGER NOT NULL DEFAULT 0'], ['last_checkin', "TEXT NOT NULL DEFAULT ''"]] as const)
    if (!(db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).some(x => x.name === c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} ${d}`);
  return db;
}

/** Runs fn inside a transaction; rolls back if it throws. */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export const now = () => Math.floor(Date.now() / 1000);
