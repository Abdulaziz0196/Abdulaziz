<?php
// Biznes mantiq: narxlar, balans, sinov, sotib olish, referal, to'lovlar, promokod.
// Telegramdan mustaqil — tests/run.php bilan tekshiriladi. PHP 7.4+.

const DAY = 86400;

final class Price {
    const MONTHLY = [1 => 99, 2 => 83, 3 => 75];   // 1 qurilma, oyiga (rubl)
    const EXTRA_DEVICE = 50;                        // har qo'shimcha qurilma, oyiga
    const REFERRAL_BONUS = 10;
    const TRIAL_DAYS = 3;
    const MAX_DEVICES = 5;
    const PLANS = [1, 2, 3];

    static function monthly(int $m): int {
        if (!isset(self::MONTHLY[$m])) throw new InvalidArgumentException("Noto'g'ri muddat");
        return self::MONTHLY[$m];
    }
    static function rub(int $months, int $devices): int {
        if ($devices < 1 || $devices > self::MAX_DEVICES) throw new InvalidArgumentException("Noto'g'ri qurilma soni");
        return $months * self::monthly($months) + ($devices - 1) * self::EXTRA_DEVICE * $months;
    }
    static function kop($rub): int { return (int)round($rub * 100); }
    static function uzsToKop($uzs, $rate): int { return (int)floor($uzs * 100 / $rate); }
}

function gego_db(string $path): PDO {
    if ($path !== ':memory:' && !is_dir(dirname($path))) mkdir(dirname($path), 0755, true);
    $db = new PDO('sqlite:' . $path, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
    $db->exec("
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT, first_name TEXT, balance INTEGER NOT NULL DEFAULT 0,
        ref_by INTEGER, trial_used INTEGER NOT NULL DEFAULT 0, paid_once INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, state TEXT);
      CREATE TABLE IF NOT EXISTS subs(user_id INTEGER PRIMARY KEY, expire INTEGER NOT NULL, devices INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS keys(user_id INTEGER NOT NULL, idx INTEGER NOT NULL, marzban_user TEXT NOT NULL, sub_url TEXT, PRIMARY KEY(user_id, idx));
      CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, method TEXT NOT NULL,
        currency TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, proof TEXT);
      CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL, ts INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS promos(code TEXT PRIMARY KEY, kop INTEGER NOT NULL, uses_left INTEGER NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS promo_uses(code TEXT NOT NULL, user_id INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(code, user_id));
      CREATE TABLE IF NOT EXISTS reminders(user_id INTEGER NOT NULL, expire INTEGER NOT NULL, PRIMARY KEY(user_id, expire));
      CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, dir TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS messages_user ON messages(user_id, id);
      CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY AUTOINCREMENT, kop INTEGER NOT NULL, note TEXT NOT NULL, ts INTEGER NOT NULL);
    ");
    // eski bazaga yangi ustunlar (yangilanganda ma'lumot yo'qolmaydi)
    $cols = array_column($db->query('PRAGMA table_info(users)')->fetchAll(), 'name');
    foreach (['blocked' => 'INTEGER NOT NULL DEFAULT 0', 'bot_blocked' => 'INTEGER NOT NULL DEFAULT 0', 'last_seen' => 'INTEGER', 'first_name' => 'TEXT', 'state' => 'TEXT'] as $col => $def)
        if (!in_array($col, $cols, true)) $db->exec("ALTER TABLE users ADD COLUMN $col $def");
    return $db;
}

final class Core {
    public $db; public $mz; private $clock; private $defaultRate;

    function __construct(PDO $db, $marzban, $defaultRate = 150, ?callable $clock = null) {
        $this->db = $db; $this->mz = $marzban; $this->defaultRate = $defaultRate;
        $this->clock = $clock ?: function () { return time(); };
    }
    function now(): int { return (int)($this->clock)(); }
    private function q(string $sql, array $a = []): PDOStatement { $s = $this->db->prepare($sql); $s->execute($a); return $s; }
    private function one(string $sql, array $a = []) { $r = $this->q($sql, $a)->fetch(); return $r === false ? null : $r; }
    function tx(callable $fn) {
        $this->db->exec('BEGIN IMMEDIATE');
        try { $r = $fn(); $this->db->exec('COMMIT'); return $r; }
        catch (Throwable $e) { $this->db->exec('ROLLBACK'); throw $e; }
    }

    // ---- sozlamalar
    function get(string $k, $def = null) { $r = $this->one('SELECT v FROM settings WHERE k=?', [$k]); return $r ? $r['v'] : $def; }
    function set(string $k, $v): void { $this->q('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [$k, (string)$v]); }
    function rate(): float { return (float)$this->get('rate', $this->defaultRate); }
    function setRate($v): void { $this->set('rate', $v); }

    // ---- foydalanuvchi
    function user(int $id) { return $this->one('SELECT * FROM users WHERE id=?', [$id]); }
    function ensureUser(int $id, $username = null, $refBy = null, $firstName = null) {
        $u = $this->user($id);
        if ($u) {
            $this->q('UPDATE users SET username=COALESCE(?,username), first_name=COALESCE(?,first_name), last_seen=?, bot_blocked=0 WHERE id=?', [$username, $firstName, $this->now(), $id]);
            return $this->user($id);
        }
        if ($refBy && ($refBy == $id || !$this->user((int)$refBy))) $refBy = null;
        $this->q('INSERT INTO users(id,username,first_name,ref_by,created,last_seen) VALUES(?,?,?,?,?,?)', [$id, $username, $firstName, $refBy, $this->now(), $this->now()]);
        return $this->user($id);
    }
    function setState(int $id, $state): void { $this->q('UPDATE users SET state=? WHERE id=?', [$state, $id]); }
    function sub(int $id) { return $this->one('SELECT * FROM subs WHERE user_id=?', [$id]); }
    function keys(int $id): array { return $this->q('SELECT * FROM keys WHERE user_id=? ORDER BY idx', [$id])->fetchAll(); }
    function isActive(int $id): bool { $s = $this->sub($id); return $s && $s['expire'] > $this->now(); }
    private function ledger(int $id, int $delta, string $reason): void {
        $this->q('UPDATE users SET balance=balance+? WHERE id=?', [$delta, $id]);
        $this->q('INSERT INTO ledger(user_id,delta,reason,ts) VALUES(?,?,?,?)', [$id, $delta, $reason, $this->now()]);
    }
    function credit(int $id, int $kop, string $reason): void { $this->tx(function () use ($id, $kop, $reason) { $this->ledger($id, $kop, $reason); }); }

    // ---- Marzban: har qurilma = alohida kalit
    function provision(int $id, int $expire, int $devices): void {
        $existing = $this->keys($id);
        for ($i = 1; $i <= $devices; $i++) {
            $name = "g{$id}_{$i}";
            $url = $this->mz->upsert($name, $expire);
            $this->q('INSERT INTO keys(user_id,idx,marzban_user,sub_url) VALUES(?,?,?,?) ON CONFLICT(user_id,idx) DO UPDATE SET sub_url=excluded.sub_url', [$id, $i, $name, $url]);
        }
        foreach ($existing as $k) if ($k['idx'] > $devices) {
            $this->mz->remove($k['marzban_user']);
            $this->q('DELETE FROM keys WHERE user_id=? AND idx=?', [$id, $k['idx']]);
        }
        $this->q('INSERT INTO subs(user_id,expire,devices) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET expire=excluded.expire, devices=excluded.devices', [$id, $expire, $devices]);
    }
    function startTrial(int $id): array {
        $u = $this->user($id);
        if (!$u) throw new RuntimeException('Foydalanuvchi topilmadi');
        if ($u['trial_used'] || $u['paid_once']) return ['ok' => false, 'reason' => 'used'];
        $this->q('UPDATE users SET trial_used=1 WHERE id=?', [$id]);
        try { $this->provision($id, $this->now() + Price::TRIAL_DAYS * DAY, 1); }
        catch (Throwable $e) { $this->q('UPDATE users SET trial_used=0 WHERE id=?', [$id]); throw $e; }
        return ['ok' => true, 'keys' => $this->keys($id), 'sub' => $this->sub($id)];
    }
    function purchase(int $id, int $months, int $devices): array {
        $cost = Price::kop($this->price($months, $devices));
        $u = $this->user($id);
        if (!$u) throw new RuntimeException('Foydalanuvchi topilmadi');
        if ($u['balance'] < $cost) return ['ok' => false, 'reason' => 'balance', 'need' => $cost - $u['balance'], 'cost' => $cost];
        $before = $this->sub($id); $t = $this->now();
        $base = ($before && $before['expire'] > $t) ? (int)$before['expire'] : $t;
        $expire = $base + $months * 30 * DAY;
        $firstPaid = !$u['paid_once'];
        $this->tx(function () use ($id, $cost, $months, $devices) {
            if ($this->user($id)['balance'] < $cost) throw new RuntimeException('balance');
            $this->ledger($id, -$cost, "buy {$months}m x{$devices}");
            $this->q('UPDATE users SET paid_once=1 WHERE id=?', [$id]);
        });
        try { $this->provision($id, $expire, $devices); }
        catch (Throwable $e) {
            $this->tx(function () use ($id, $cost, $firstPaid) {
                $this->ledger($id, $cost, 'refund: provisioning failed');
                if ($firstPaid) $this->q('UPDATE users SET paid_once=0 WHERE id=?', [$id]);
            });
            throw $e;
        }
        $bonusTo = null;
        if ($firstPaid && $u['ref_by']) { $this->credit((int)$u['ref_by'], Price::kop(Price::REFERRAL_BONUS), "referral $id"); $bonusTo = (int)$u['ref_by']; }
        return ['ok' => true, 'cost' => $cost, 'expire' => $expire, 'devices' => $devices, 'keys' => $this->keys($id), 'bonusTo' => $bonusTo];
    }

    // ---- to'lovlar
    function createHumoInvoice(int $userId, int $baseUzs, int $ttlMin = 30): array {
        $used = array_column($this->q("SELECT amount FROM invoices WHERE method='humo' AND status='pending' AND expires>?", [$this->now()])->fetchAll(), 'amount');
        for ($i = 0; $i < 200; $i++) {
            $amount = $baseUzs + random_int(1, 99);
            if (!in_array($amount, $used)) {
                $t = $this->now();
                $this->q("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(?,?,?,?,?,?,?)", [$userId, 'humo', 'UZS', $amount, 'pending', $t, $t + $ttlMin * 60]);
                return $this->invoice((int)$this->db->lastInsertId());
            }
        }
        throw new RuntimeException("Hozir band, keyinroq urinib ko'ring");
    }
    function createManualInvoice(int $userId, string $currency, int $amount): array {
        $t = $this->now();
        $this->q("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(?,?,?,?,?,?,?)", [$userId, 'manual', $currency, $amount, 'pending', $t, $t + DAY]);
        return $this->invoice((int)$this->db->lastInsertId());
    }
    function awaitingProof(int $userId) {
        return $this->one("SELECT * FROM invoices WHERE user_id=? AND method='manual' AND status='pending' AND proof IS NULL AND expires>? ORDER BY id DESC LIMIT 1", [$userId, $this->now()]);
    }
    function invoice(int $id) { return $this->one('SELECT * FROM invoices WHERE id=?', [$id]); }
    function attachProof(int $id, string $proof): void { $this->q("UPDATE invoices SET proof=? WHERE id=? AND status='pending'", [$proof, $id]); }
    private function kopFor(array $inv): int { return $inv['currency'] === 'RUB' ? Price::kop($inv['amount']) : Price::uzsToKop($inv['amount'], $this->rate()); }
    function settle(int $id, string $note = 'topup') {
        return $this->tx(function () use ($id, $note) {
            $inv = $this->invoice($id);
            if (!$inv || $inv['status'] !== 'pending') return null;
            $k = $this->kopFor($inv);
            $this->q("UPDATE invoices SET status='paid' WHERE id=?", [$id]);
            $this->ledger((int)$inv['user_id'], $k, "$note #$id {$inv['amount']} {$inv['currency']}");
            $bonus = (int)floor($k * $this->topupBonus() / 100);
            if ($bonus > 0) $this->ledger((int)$inv['user_id'], $bonus, "bonus topup #$id");
            return ['inv' => $inv, 'kop' => $k, 'bonus' => $bonus];
        });
    }
    function reject(int $id): bool { return $this->q("UPDATE invoices SET status='rejected' WHERE id=? AND status='pending'", [$id])->rowCount() > 0; }
    function matchHumo(int $amount) {
        $inv = $this->one("SELECT * FROM invoices WHERE method='humo' AND status='pending' AND amount=? AND expires>? ORDER BY id DESC LIMIT 1", [$amount, $this->now()]);
        return $inv ? $this->settle((int)$inv['id'], 'humo') : null;
    }

    // ---- promokod
    function createPromo($code, $rub, $uses): array {
        $code = strtoupper(trim((string)$code));
        if (!preg_match('/^[A-Z0-9_-]{3,24}$/', $code) || !($rub > 0 && $rub <= 10000) || !($uses >= 1 && $uses <= 100000)) throw new InvalidArgumentException('bad');
        $this->q('INSERT INTO promos(code,kop,uses_left,created) VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET kop=excluded.kop, uses_left=excluded.uses_left', [$code, Price::kop($rub), (int)$uses, $this->now()]);
        return $this->one('SELECT * FROM promos WHERE code=?', [$code]);
    }
    function promos(): array { return $this->q('SELECT p.*, (SELECT COUNT(*) FROM promo_uses u WHERE u.code=p.code) used FROM promos p ORDER BY created DESC LIMIT 50')->fetchAll(); }
    function deletePromo($code): bool { return $this->q('DELETE FROM promos WHERE code=?', [strtoupper((string)$code)])->rowCount() > 0; }
    function redeemPromo(int $userId, $code): array {
        $code = strtoupper(trim((string)$code));
        return $this->tx(function () use ($userId, $code) {
            $p = $this->one('SELECT * FROM promos WHERE code=?', [$code]);
            if (!$p) return ['ok' => false, 'reason' => 'none'];
            if ($p['uses_left'] <= 0) return ['ok' => false, 'reason' => 'empty'];
            if ($this->one('SELECT 1 x FROM promo_uses WHERE code=? AND user_id=?', [$code, $userId])) return ['ok' => false, 'reason' => 'used'];
            $this->q('INSERT INTO promo_uses(code,user_id,ts) VALUES(?,?,?)', [$code, $userId, $this->now()]);
            $this->q('UPDATE promos SET uses_left=uses_left-1 WHERE code=?', [$code]);
            $this->ledger($userId, (int)$p['kop'], "promo $code");
            return ['ok' => true, 'kop' => (int)$p['kop']];
        });
    }

    // ---- chegirma va bonus (admin paneldan)
    function sale(): array {
        $pct = (int)$this->get('sale_pct', 0); $until = (int)$this->get('sale_until', 0);
        if ($pct <= 0 || ($until && $until < $this->now())) return ['pct' => 0, 'until' => 0];
        return ['pct' => $pct, 'until' => $until];
    }
    function setSale(int $pct, int $days): void { $this->set('sale_pct', max(0, min(90, $pct))); $this->set('sale_until', $days > 0 ? $this->now() + $days * DAY : 0); }
    function topupBonus(): int { return max(0, min(100, (int)$this->get('topup_bonus', 0))); }
    function setTopupBonus(int $pct): void { $this->set('topup_bonus', max(0, min(100, $pct))); }
    // Chegirma qo'llangan narx (rubl, butun)
    function price(int $months, int $devices): int {
        $base = Price::rub($months, $devices); $p = $this->sale()['pct'];
        return $p ? (int)round($base * (100 - $p) / 100) : $base;
    }

    // ---- bloklash
    function block(int $id, bool $on): bool { return $this->q('UPDATE users SET blocked=? WHERE id=?', [$on ? 1 : 0, $id])->rowCount() > 0; }
    function markBotBlocked(int $id): void { $this->q('UPDATE users SET bot_blocked=1 WHERE id=?', [$id]); }

    // ---- xabarlar (mijoz <-> admin, bot orqali)
    function addMessage(int $userId, string $dir, string $text): void {
        $this->q('INSERT INTO messages(user_id,dir,text,ts,seen) VALUES(?,?,?,?,?)', [$userId, $dir, mb_substr($text, 0, 3500), $this->now(), $dir === 'out' ? 1 : 0]);
    }
    function inbox(): array {
        return $this->q("SELECT m.user_id, u.username, u.first_name, m.text, m.dir, m.ts,
            (SELECT COUNT(*) FROM messages x WHERE x.user_id=m.user_id AND x.dir='in' AND x.seen=0) unread
            FROM messages m JOIN (SELECT user_id, MAX(id) mid FROM messages GROUP BY user_id) l ON l.mid=m.id
            LEFT JOIN users u ON u.id=m.user_id ORDER BY m.id DESC LIMIT 100")->fetchAll();
    }
    function thread(int $userId): array {
        $this->q("UPDATE messages SET seen=1 WHERE user_id=? AND dir='in'", [$userId]);
        return array_reverse($this->q('SELECT dir, text, ts FROM messages WHERE user_id=? ORDER BY id DESC LIMIT 100', [$userId])->fetchAll());
    }
    function unread(): int { return (int)$this->one("SELECT COUNT(*) c FROM messages WHERE dir='in' AND seen=0")['c']; }

    // ---- kirim-chiqim
    function addExpense($rub, string $note): void {
        if (!($rub > 0 && $rub < 10000000)) throw new InvalidArgumentException('bad');
        $this->q('INSERT INTO expenses(kop,note,ts) VALUES(?,?,?)', [Price::kop($rub), mb_substr(trim($note) ?: 'Xarajat', 0, 120), $this->now()]);
    }
    function expenses(): array { return $this->q('SELECT * FROM expenses ORDER BY id DESC LIMIT 50')->fetchAll(); }
    function deleteExpense(int $id): bool { return $this->q('DELETE FROM expenses WHERE id=?', [$id])->rowCount() > 0; }
    // Kirim = mijozlar to'lagan pul (to'ldirishlar). Bonus/promokod/referal kirim emas.
    function finance(int $days = 30): array {
        $t = $this->now(); $since = $t - $days * DAY;
        $inc = "delta>0 AND (reason LIKE 'manual%' OR reason LIKE 'humo%' OR reason LIKE 'topup%')";
        $sum = function ($sql, $a) { return (int)$this->one($sql, $a)['c']; };
        $byDay = [];
        for ($i = $days - 1; $i >= 0; $i--) $byDay[date('Y-m-d', $t - $i * DAY)] = ['in' => 0, 'out' => 0];
        foreach ($this->q("SELECT delta, ts FROM ledger WHERE $inc AND ts>?", [$since])->fetchAll() as $r) { $d = date('Y-m-d', (int)$r['ts']); if (isset($byDay[$d])) $byDay[$d]['in'] += $r['delta']; }
        foreach ($this->q('SELECT kop, ts FROM expenses WHERE ts>?', [$since])->fetchAll() as $r) { $d = date('Y-m-d', (int)$r['ts']); if (isset($byDay[$d])) $byDay[$d]['out'] += $r['kop']; }
        $month = strtotime(date('Y-m-01 00:00:00', $t));
        $in = function ($from) use ($sum, $inc) { return $sum("SELECT COALESCE(SUM(delta),0) c FROM ledger WHERE $inc AND ts>=?", [$from]); };
        $out = function ($from) use ($sum) { return $sum('SELECT COALESCE(SUM(kop),0) c FROM expenses WHERE ts>=?', [$from]); };
        $spent = function ($from) use ($sum) { return -$sum("SELECT COALESCE(SUM(delta),0) c FROM ledger WHERE delta<0 AND reason LIKE 'buy%' AND ts>=?", [$from]); };
        return ['days' => $byDay,
            'month' => ['in' => $in($month), 'out' => $out($month), 'sales' => $spent($month)],
            'all' => ['in' => $in(0), 'out' => $out(0), 'sales' => $spent(0)]];
    }

    // ---- tarix, eslatma, statistika
    function history(int $id, int $limit = 15): array { return $this->q('SELECT delta, reason, ts FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT ' . (int)$limit, [$id])->fetchAll(); }
    function dueReminders(int $within = DAY): array {
        $t = $this->now();
        $rows = $this->q('SELECT s.user_id, s.expire FROM subs s WHERE s.expire>? AND s.expire<=? AND NOT EXISTS (SELECT 1 FROM reminders r WHERE r.user_id=s.user_id AND r.expire=s.expire)', [$t, $t + $within])->fetchAll();
        foreach ($rows as $r) $this->q('INSERT OR IGNORE INTO reminders(user_id,expire) VALUES(?,?)', [$r['user_id'], $r['expire']]);
        return $rows;
    }
    function stats(): array {
        $c = function ($sql, $a = []) { return (int)$this->one($sql, $a)['c']; };
        $t = $this->now();
        $inc = function ($since) use ($c) { return $c("SELECT COALESCE(SUM(delta),0) c FROM ledger WHERE delta>0 AND ts>? AND (reason LIKE 'manual%' OR reason LIKE 'humo%' OR reason LIKE 'topup%')", [$since]); };
        return ['users' => $c('SELECT COUNT(*) c FROM users'), 'active' => $c('SELECT COUNT(*) c FROM subs WHERE expire>?', [$t]),
            'paid' => $c('SELECT COUNT(*) c FROM users WHERE paid_once=1'), 'balance' => $c('SELECT COALESCE(SUM(balance),0) c FROM users'),
            'today' => $c('SELECT COUNT(*) c FROM users WHERE created>?', [$t - DAY]), 'trials' => $c('SELECT COUNT(*) c FROM users WHERE trial_used=1'),
            'pending' => $c("SELECT COUNT(*) c FROM invoices WHERE method='manual' AND status='pending' AND proof IS NOT NULL"),
            'income7' => $inc($t - 7 * DAY), 'income30' => $inc($t - 30 * DAY), 'rate' => $this->rate(),
            'online' => $c('SELECT COUNT(*) c FROM users WHERE last_seen>?', [$t - DAY]),
            'blocked' => $c('SELECT COUNT(*) c FROM users WHERE blocked=1'), 'bot_blocked' => $c('SELECT COUNT(*) c FROM users WHERE bot_blocked=1'),
            'unread' => $this->unread()];
    }
    function pendingInvoices(): array {
        return $this->q("SELECT i.*, u.username FROM invoices i LEFT JOIN users u ON u.id=i.user_id WHERE i.method='manual' AND i.status='pending' AND i.proof IS NOT NULL ORDER BY i.id DESC LIMIT 50")->fetchAll();
    }
    function findUsers($q): array {
        $q = ltrim(trim((string)$q), '@');
        $sel = 'SELECT u.*, s.expire, s.devices FROM users u LEFT JOIN subs s ON s.user_id=u.id';
        if ($q === '') return $this->q("$sel ORDER BY u.created DESC LIMIT 30")->fetchAll();
        if (ctype_digit($q)) return $this->q("$sel WHERE u.id=?", [(int)$q])->fetchAll();
        return $this->q("$sel WHERE u.username LIKE ? OR u.first_name LIKE ? ORDER BY u.created DESC LIMIT 30", ["%$q%", "%$q%"])->fetchAll();
    }
    function userIds(): array { return array_map('intval', array_column($this->q('SELECT id FROM users WHERE blocked=0 AND bot_blocked=0')->fetchAll(), 'id')); }
}

// ---- Marzban REST API (token settings jadvalida saqlanadi — PHP har so'rovda qaytadan ishga tushadi)
final class Marzban {
    private $url, $user, $pass, $inbounds, $flow, $core;
    function __construct(array $cfg) {
        $this->url = rtrim($cfg['marzban_url'] ?? '', '/'); $this->user = $cfg['marzban_user'] ?? ''; $this->pass = $cfg['marzban_pass'] ?? '';
        $this->inbounds = $cfg['marzban_inbounds'] ?? []; $this->flow = $cfg['marzban_flow'] ?? 'xtls-rprx-vision';
    }
    function bind(Core $core): void { $this->core = $core; }
    private function http(string $method, string $path, $body = null, array $headers = []): array {
        $ch = curl_init($this->url . $path);
        curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_HTTPHEADER => $headers]);
        if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
        if ($res === false) throw new RuntimeException("Marzban ulanmadi: $err");
        return [$code, $res];
    }
    private function token(bool $force = false): string {
        if ($this->url === '') throw new RuntimeException("Marzban ulanmagan (marzban_url bo'sh): VPN serveri hali yo'q");
        $c = $this->core;
        if (!$force && $c && ($t = $c->get('mz_token')) && $c->now() - (int)$c->get('mz_token_at', 0) < 1800) return $t;
        [$code, $res] = $this->http('POST', '/api/admin/token', http_build_query(['username' => $this->user, 'password' => $this->pass]), ['Content-Type: application/x-www-form-urlencoded']);
        if ($code !== 200) throw new RuntimeException("Marzban login $code");
        $t = json_decode($res, true)['access_token'];
        if ($c) { $c->set('mz_token', $t); $c->set('mz_token_at', $c->now()); }
        return $t;
    }
    private function req(string $method, string $path, $body = null, bool $retry = true): array {
        $r = $this->http($method, $path, $body === null ? null : json_encode($body), ['Authorization: Bearer ' . $this->token(), 'Content-Type: application/json']);
        if ($r[0] === 401 && $retry) { $this->token(true); return $this->req($method, $path, $body, false); }
        return $r;
    }
    function upsert(string $username, int $expire): string {
        [$code, $res] = $this->req('PUT', '/api/user/' . rawurlencode($username), ['expire' => $expire, 'status' => 'active', 'data_limit' => 0]);
        if ($code === 404) {
            $create = ['username' => $username, 'expire' => $expire, 'status' => 'active', 'data_limit' => 0,
                'proxies' => ['vless' => $this->flow ? ['flow' => $this->flow] : new stdClass()]];
            if ($this->inbounds) $create['inbounds'] = ['vless' => $this->inbounds];
            [$code, $res] = $this->req('POST', '/api/user', $create);
        }
        if ($code < 200 || $code >= 300) throw new RuntimeException("Marzban upsert $username: $code $res");
        $u = json_decode($res, true)['subscription_url'] ?? '';
        return preg_match('#^https?:#', $u) ? $u : $this->url . $u;
    }
    function remove(string $username): void {
        [$code] = $this->req('DELETE', '/api/user/' . rawurlencode($username));
        if (($code < 200 || $code >= 300) && $code !== 404) throw new RuntimeException("Marzban delete $username: $code");
    }
}
