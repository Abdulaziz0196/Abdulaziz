<?php
// Biznes mantiq: narxlar, balans, sinov, sotib olish, referal, to'lovlar, promokod.
// Telegramdan mustaqil — tests/run.php bilan tekshiriladi. PHP 7.4+.

const DAY = 86400;

final class Price {
    // Standart narxlar. Admin paneldan o'zgartirilsa — settings.prices (JSON) bo'yicha ustidan yoziladi.
    const MONTHLY = [1 => 99, 2 => 83, 3 => 75];   // 1 qurilma, oyiga (rubl)
    const EXTRA_DEVICE = 50;                        // har qo'shimcha qurilma, oyiga
    const REFERRAL_BONUS = 30;                      // do'st birinchi marta to'lasa (₽)
    const REF_JOIN_BONUS = 5;                       // do'st qo'shilsa (kanalga a'zo bo'lsa / sinov olsa) (₽)
    const TRIAL_DAYS = 1;
    const TRIAL_MB = 500;
    const MAX_DEVICES = 5;
    const PLANS = [1, 2, 3];
    public static $monthly = self::MONTHLY;
    public static $extra = self::EXTRA_DEVICE;
    public static $referral = self::REFERRAL_BONUS;
    public static $refJoin = self::REF_JOIN_BONUS;
    public static $trialDays = self::TRIAL_DAYS;
    public static $trialMb = self::TRIAL_MB;

    static function reset(): void {
        self::$monthly = self::MONTHLY; self::$extra = self::EXTRA_DEVICE; self::$referral = self::REFERRAL_BONUS; self::$refJoin = self::REF_JOIN_BONUS;
        self::$trialDays = self::TRIAL_DAYS; self::$trialMb = self::TRIAL_MB;
    }
    // Admin kiritgan qiymatlar (xato qiymat standartni buzmasligi uchun tekshiriladi)
    static function apply(array $o): void {
        self::reset();
        foreach ([1, 2, 3] as $m) { $v = $o['m' . $m] ?? null; if (is_numeric($v) && $v >= 1 && $v <= 100000) self::$monthly[$m] = (int)round($v); }
        if (isset($o['extra']) && is_numeric($o['extra']) && $o['extra'] >= 0 && $o['extra'] <= 100000) self::$extra = (int)round($o['extra']);
        if (isset($o['referral']) && is_numeric($o['referral']) && $o['referral'] >= 0 && $o['referral'] <= 100000) self::$referral = (int)round($o['referral']);
        if (isset($o['ref_join']) && is_numeric($o['ref_join']) && $o['ref_join'] >= 0 && $o['ref_join'] <= 100000) self::$refJoin = (int)round($o['ref_join']);
        if (isset($o['trial_days']) && is_numeric($o['trial_days']) && $o['trial_days'] >= 1 && $o['trial_days'] <= 30) self::$trialDays = (int)$o['trial_days'];
        if (isset($o['trial_mb']) && is_numeric($o['trial_mb']) && $o['trial_mb'] >= 0 && $o['trial_mb'] <= 100000) self::$trialMb = (int)$o['trial_mb'];
    }
    // Qiymat chegarasi (admin xato kiritsa rad etiladi)
    static function valid(string $k, $v): bool {
        if (!is_numeric($v)) return false;
        $lim = ['m1' => [1, 100000], 'm2' => [1, 100000], 'm3' => [1, 100000], 'extra' => [0, 100000], 'referral' => [0, 100000], 'ref_join' => [0, 100000], 'trial_days' => [1, 30], 'trial_mb' => [0, 100000]];
        return isset($lim[$k]) && $v >= $lim[$k][0] && $v <= $lim[$k][1];
    }
    static function monthly(int $m): int {
        if (!isset(self::$monthly[$m])) throw new InvalidArgumentException("Noto'g'ri muddat");
        return self::$monthly[$m];
    }
    static function rub(int $months, int $devices): int {
        if ($devices < 1 || $devices > self::MAX_DEVICES) throw new InvalidArgumentException("Noto'g'ri qurilma soni");
        return $months * self::monthly($months) + ($devices - 1) * self::$extra * $months;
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
      CREATE TABLE IF NOT EXISTS shorts(code TEXT PRIMARY KEY, user_id INTEGER NOT NULL, idx INTEGER NOT NULL, UNIQUE(user_id, idx));
      CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, method TEXT NOT NULL,
        currency TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, proof TEXT);
      CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL, ts INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS promos(code TEXT PRIMARY KEY, kop INTEGER NOT NULL, uses_left INTEGER NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS promo_uses(code TEXT NOT NULL, user_id INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(code, user_id));
      CREATE TABLE IF NOT EXISTS bc_clicks(bid INTEGER NOT NULL, user_id INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(bid, user_id));
      CREATE TABLE IF NOT EXISTS reminders(user_id INTEGER NOT NULL, expire INTEGER NOT NULL, PRIMARY KEY(user_id, expire));
      CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, dir TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS messages_user ON messages(user_id, id);
      CREATE TABLE IF NOT EXISTS trial_ips(ip TEXT NOT NULL, user_id INTEGER NOT NULL, ts INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS trial_ips_ip ON trial_ips(ip, ts);
      CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY AUTOINCREMENT, kop INTEGER NOT NULL, note TEXT NOT NULL, ts INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS game_peers(user_id INTEGER PRIMARY KEY, priv TEXT NOT NULL, pub TEXT NOT NULL UNIQUE, psk TEXT NOT NULL, ip INTEGER NOT NULL UNIQUE, expire INTEGER NOT NULL DEFAULT 0,
        trial INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, off INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, rem INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ij_orders(seq INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL UNIQUE, root TEXT NOT NULL, days INTEGER NOT NULL, gb INTEGER NOT NULL,
        status TEXT NOT NULL, expire INTEGER NOT NULL DEFAULT 0, code TEXT UNIQUE, sub_url TEXT, error TEXT, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ij_used(id TEXT PRIMARY KEY, amount INTEGER NOT NULL, at INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS ij_in(id INTEGER PRIMARY KEY AUTOINCREMENT, amount INTEGER NOT NULL, method TEXT NOT NULL, at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
    ");
    // eski bazaga yangi ustunlar (yangilanganda ma'lumot yo'qolmaydi)
    $cols = array_column($db->query('PRAGMA table_info(users)')->fetchAll(), 'name');
    foreach (['blocked' => 'INTEGER NOT NULL DEFAULT 0', 'bot_blocked' => 'INTEGER NOT NULL DEFAULT 0', 'last_seen' => 'INTEGER', 'first_name' => 'TEXT', 'state' => 'TEXT', 'lang' => 'TEXT', 'cur' => 'TEXT', 'ref_join_paid' => 'INTEGER NOT NULL DEFAULT 0'] as $col => $def)
        if (!in_array($col, $cols, true)) $db->exec("ALTER TABLE users ADD COLUMN $col $def");
    return $db;
}

final class Core {
    public $db; public $mz; public $shortFn = null; public $ijOn = false; private $clock; private $defaultRate;

    function __construct(PDO $db, $marzban, $defaultRate = 150, ?callable $clock = null) {
        $this->db = $db; $this->mz = $marzban; $this->defaultRate = $defaultRate;
        $this->clock = $clock ?: function () { return time(); };
        $this->loadPrices();
    }
    // Narxlar bazadan (admin paneldan) yuklanadi
    function loadPrices(): void {
        $o = json_decode((string)$this->get('prices', ''), true);
        Price::apply(is_array($o) ? $o : []);
    }
    function pricesRaw(): array {
        return ['m1' => Price::$monthly[1], 'm2' => Price::$monthly[2], 'm3' => Price::$monthly[3], 'extra' => Price::$extra,
            'referral' => Price::$referral, 'ref_join' => Price::$refJoin, 'trial_days' => Price::$trialDays, 'trial_mb' => Price::$trialMb];
    }
    function setPrices(array $o): void {
        $cur = $this->pricesRaw();
        foreach ($cur as $k => $v) if (isset($o[$k]) && Price::valid($k, $o[$k])) $cur[$k] = $o[$k];
        $this->set('prices', json_encode($cur));
        $this->loadPrices();
    }
    // Boshqa valyutalar kursi: 1 ₽ = ? (UZS kursi eski 'rate' kaliti bilan saqlanadi)
    const CURRENCIES = ['RUB', 'UZS', 'KZT', 'TJS', 'KGS', 'TMT', 'AZN', 'USD'];
    function rateOf(string $cur): float {
        if ($cur === 'RUB') return 1.0;
        if ($cur === 'UZS') return $this->rate();
        $d = ['KZT' => 5.5, 'TJS' => 0.11, 'KGS' => 1.1, 'TMT' => 0.04, 'AZN' => 0.02, 'USD' => 0.0115];
        $v = (float)$this->get('rate_' . $cur, $d[$cur] ?? 0);
        return $v > 0 ? $v : ($d[$cur] ?? 1.0);
    }
    function setRateOf(string $cur, $v): void { if ($cur === 'UZS') $this->setRate($v); elseif (in_array($cur, self::CURRENCIES, true) && (float)$v > 0) $this->set('rate_' . $cur, (float)$v); }
    // Telegram Stars: 1 ⭐ necha rubl balansga tushadi
    function starsRub(): float { $v = (float)$this->get('stars_rub', 1.0); return $v > 0 ? $v : 1.0; }
    function setStarsRub($v): void { if ((float)$v > 0 && (float)$v < 1000) $this->set('stars_rub', (float)$v); }
    function setLang(int $id, string $lang): void { $this->q('UPDATE users SET lang=? WHERE id=?', [$lang, $id]); }
    function setCur(int $id, string $cur): void { if (in_array($cur, self::CURRENCIES, true)) $this->q('UPDATE users SET cur=? WHERE id=?', [$cur, $id]); }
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
    // Obuna havolasi: hosting/telefon 8000-portga chiqa olmasligi mumkin — Marzban manzili (80-port) orqali beramiz
    // Qisqa havola: <sayt>/s.php?<kod> — sayt Marzban obuna havolasini o'zi uzatadi (kalit ~35 belgi bo'ladi)
    function shortCode(int $id, int $idx): string {
        $c = $this->one('SELECT code FROM shorts WHERE user_id=? AND idx=?', [$id, $idx]);
        if ($c) return $c['code'];
        $al = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        for ($try = 0; $try < 5; $try++) {
            $code = ''; for ($i = 0; $i < 7; $i++) $code .= $al[random_int(0, strlen($al) - 1)];
            try { $this->q('INSERT INTO shorts(code,user_id,idx) VALUES(?,?,?)', [$code, $id, $idx]); return $code; }
            catch (PDOException $e) { $c = $this->one('SELECT code FROM shorts WHERE user_id=? AND idx=?', [$id, $idx]); if ($c) return $c['code']; }
        }
        throw new RuntimeException('qisqa kod yaratilmadi');
    }
    function keyByCode(string $code) {
        $r = $this->one('SELECT k.* FROM shorts s JOIN keys k ON k.user_id=s.user_id AND k.idx=s.idx WHERE s.code=?', [$code]);
        if (!$r) $r = $this->one("SELECT sub_url FROM ij_orders WHERE code=? AND status='done'", [$code]);   // IjaragaOl orqali sotilgan VPN
        return $r ? $this->realUrl((string)$r['sub_url']) : null;
    }
    private function realUrl(string $u): string { return method_exists($this->mz, 'pub') ? $this->mz->pub($u) : $u; }
    function keys(int $id): array {
        $rows = $this->q('SELECT * FROM keys WHERE user_id=? ORDER BY idx', [$id])->fetchAll();
        $base = $this->shortFn ? rtrim((string)($this->shortFn)(), '/') : '';
        foreach ($rows as &$r) {
            $r['real_url'] = $this->realUrl((string)$r['sub_url']);
            $r['sub_url'] = $base !== '' ? $base . '/s.php?' . $this->shortCode($id, (int)$r['idx']) : $r['real_url'];
        }
        unset($r);
        return $rows;
    }
    function isActive(int $id): bool { $s = $this->sub($id); return $s && $s['expire'] > $this->now(); }
    private function ledger(int $id, int $delta, string $reason): void {
        $this->q('UPDATE users SET balance=balance+? WHERE id=?', [$delta, $id]);
        $this->q('INSERT INTO ledger(user_id,delta,reason,ts) VALUES(?,?,?,?)', [$id, $delta, $reason, $this->now()]);
    }
    /** Balansdan yechish — chaqiruvchining tranzaksiyasi ichida */
    function charge(int $id, int $kop, string $reason): void { if ($this->user($id)['balance'] < $kop) throw new RuntimeException('balance'); $this->ledger($id, -$kop, $reason); }
    function credit(int $id, int $kop, string $reason): void { $this->tx(function () use ($id, $kop, $reason) { $this->ledger($id, $kop, $reason); }); }

    // ---- Marzban: har qurilma = alohida kalit
    function provision(int $id, int $expire, int $devices, int $limitBytes = 0): void {
        $existing = $this->keys($id);
        for ($i = 1; $i <= $devices; $i++) {
            $name = "g{$id}_{$i}";
            $url = $this->mz->upsert($name, $expire, $limitBytes);
            $this->q('INSERT INTO keys(user_id,idx,marzban_user,sub_url) VALUES(?,?,?,?) ON CONFLICT(user_id,idx) DO UPDATE SET sub_url=excluded.sub_url', [$id, $i, $name, $url]);
        }
        foreach ($existing as $k) if ($k['idx'] > $devices) {
            $this->mz->remove($k['marzban_user']);
            $this->q('DELETE FROM keys WHERE user_id=? AND idx=?', [$id, $k['idx']]);
        }
        $this->q('INSERT INTO subs(user_id,expire,devices) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET expire=excluded.expire, devices=excluded.devices', [$id, $expire, $devices]);
    }
    // Sinov: Price::$trialDays kun va Price::$trialMb MB. $ip berilsa (Mini App) — bitta IP'dan 30 kunda 2 tadan ko'p sinov berilmaydi.
    function startTrial(int $id, ?string $ip = null): array {
        $u = $this->user($id);
        if (!$u) throw new RuntimeException('Foydalanuvchi topilmadi');
        if ($u['trial_used'] || $u['paid_once']) return ['ok' => false, 'reason' => 'used'];
        $h = $ip ? hash('sha256', 'ip:' . $ip) : null;
        if ($h && (int)$this->one('SELECT COUNT(*) c FROM trial_ips WHERE ip=? AND ts>?', [$h, $this->now() - 30 * DAY])['c'] >= 2) return ['ok' => false, 'reason' => 'device'];
        $this->q('UPDATE users SET trial_used=1 WHERE id=?', [$id]);
        try { $this->provision($id, $this->now() + Price::$trialDays * DAY, 1, Price::$trialMb * 1048576); }
        catch (Throwable $e) { $this->q('UPDATE users SET trial_used=0 WHERE id=?', [$id]); throw $e; }
        if ($h) $this->q('INSERT INTO trial_ips(ip,user_id,ts) VALUES(?,?,?)', [$h, $id, $this->now()]);
        return ['ok' => true, 'keys' => $this->keys($id), 'sub' => $this->sub($id)];
    }
    // Obuna tugagach: har kuni FREE_MB MB bepul (mijoz botda tugmani bosadi; esdan chiqsa — keyingi kuni yana ochadi)
    const FREE_MB = 200;
    function freeAvailable(int $id): bool {
        $u = $this->user($id);
        return $u && ($u['trial_used'] || $u['paid_once']) && !$this->isActive($id);
    }
    function claimFree(int $id): array {
        if (!$this->freeAvailable($id)) return ['ok' => false, 'reason' => 'active'];
        $exp = $this->now() + DAY;
        $this->provision($id, $exp, 1, self::FREE_MB * 1048576);
        foreach ($this->keys($id) as $k) if (method_exists($this->mz, 'resetUsage')) $this->mz->resetUsage($k['marzban_user']);
        $this->q('INSERT INTO ledger(user_id,delta,reason,ts) VALUES(?,?,?,?)', [$id, 0, 'free daily', $this->now()]);
        return ['ok' => true, 'keys' => $this->keys($id), 'sub' => $this->sub($id)];
    }
    // Oylik hisobot: oxirgi $n oy (daromad, xarajat, yangi mijoz, sotuv, bepul kunlik)
    function monthly(int $n = 6): array {
        $out = []; $now = $this->now();
        for ($i = 0; $i < $n; $i++) {
            $a = strtotime(date('Y-m-01', strtotime("-$i month", $now))); $b = strtotime('+1 month', $a);
            $c = function ($sql) use ($a, $b) { return (int)$this->one($sql, [$a, $b])['c']; };
            $out[] = ['month' => date('Y-m', $a),
                'income' => $c("SELECT COALESCE(SUM(delta),0) c FROM ledger WHERE delta>0 AND ts>=? AND ts<? AND (reason LIKE 'manual%' OR reason LIKE 'humo%' OR reason LIKE 'topup%' OR reason LIKE 'stars%')") / 100,
                'expense' => $c('SELECT COALESCE(SUM(kop),0) c FROM expenses WHERE ts>=? AND ts<?') / 100,
                'new_users' => $c('SELECT COUNT(*) c FROM users WHERE created>=? AND created<?'),
                'sales' => $c("SELECT COUNT(*) c FROM ledger WHERE reason LIKE 'buy %' AND ts>=? AND ts<?"),
                'free' => $c("SELECT COUNT(*) c FROM ledger WHERE reason='free daily' AND ts>=? AND ts<?")];
        }
        return $out;
    }
    // Do'st qo'shilganda (sinov oldi / to'lov qildi, kanal ulangan bo'lsa a'zo bo'ldi) taklif qilganga bir martalik bonus.
    // Qaytaradi: bonus olgan odamning ID'si yoki null. Bitta odam ko'pi bilan 50 ta shunday bonus oladi (soxta akkauntlardan himoya).
    const REF_JOIN_MAX = 50;
    function refJoinPay(int $id): ?int {
        $u = $this->user($id);
        if (!$u || !$u['ref_by'] || $u['ref_join_paid'] || Price::$refJoin <= 0) return null;
        $ref = (int)$u['ref_by']; $paid = false;
        if ((int)$this->one('SELECT COUNT(*) c FROM users WHERE ref_by=? AND ref_join_paid=1', [$ref])['c'] >= self::REF_JOIN_MAX) return null;
        $this->tx(function () use ($id, $ref, &$paid) {
            if ($this->q('UPDATE users SET ref_join_paid=1 WHERE id=? AND ref_join_paid=0', [$id])->rowCount() !== 1) return;
            $this->ledger($ref, Price::kop(Price::$refJoin), "referral join $id"); $paid = true;
        });
        return $paid ? $ref : null;
    }
    // Admin: istalgan mijozga kalit/obuna berish (limitsiz). Mavjud muddatga qo'shiladi.
    // $days — kun; $minutes > 0 bo'lsa — daqiqa (test uchun: 5 daqiqa, 1 soat va h.k.)
    function grant(int $id, int $days, int $devices = 1, int $minutes = 0): array {
        if (!$this->user($id)) throw new RuntimeException('Foydalanuvchi topilmadi');
        $sec = $minutes > 0 ? $minutes * 60 : $days * DAY;
        if ($sec < 60 || $sec > 3650 * DAY || $devices < 1 || $devices > Price::MAX_DEVICES) throw new InvalidArgumentException('bad');
        $s = $this->sub($id); $t = $this->now();
        $expire = (($s && $s['expire'] > $t) ? (int)$s['expire'] : $t) + $sec;
        $this->provision($id, $expire, $devices, 0);
        $this->q('INSERT INTO ledger(user_id,delta,reason,ts) VALUES(?,?,?,?)', [$id, 0, $minutes > 0 ? "grant {$minutes}min x{$devices}" : "grant {$days}d x{$devices}", $t]);
        return ['expire' => $expire, 'devices' => $devices, 'keys' => $this->keys($id)];
    }
    /** Admin: mijozning oddiy VPN obunasini hozir tugatish. Kalit havolasi o'zgarmaydi — keyin muddat berilsa yana ishlaydi. */
    function endSub(int $id): bool {
        $s = $this->sub($id); $t = $this->now();
        if (!$s || $s['expire'] <= $t) return false;
        $this->provision($id, $t, (int)$s['devices'], 0);
        $this->q('INSERT INTO ledger(user_id,delta,reason,ts) VALUES(?,?,?,?)', [$id, 0, 'grant off', $t]);
        return true;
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
        if ($firstPaid && $u['ref_by']) { $this->credit((int)$u['ref_by'], Price::kop(Price::$referral), "referral $id"); $bonusTo = (int)$u['ref_by']; }
        return ['ok' => true, 'cost' => $cost, 'expire' => $expire, 'devices' => $devices, 'keys' => $this->keys($id), 'bonusTo' => $bonusTo];
    }

    // ---- to'lovlar
    // Avtomatik to'lov (Humo / Uzcard): har mijozga bir vaqtda bitta ochiq hisob; summa aniq (boshqa ochiq hisob bilan to'qnashsagina +1..99 so'm), 5 daqiqa amal qiladi
    const AUTO_METHODS = ['humo', 'uzauto'];
    function pendingAuto(int $userId) {
        return $this->one("SELECT * FROM invoices WHERE user_id=? AND method IN ('humo','uzauto') AND status='pending' AND proof IS NULL AND expires>? ORDER BY id DESC LIMIT 1", [$userId, $this->now()]);
    }
    function createAutoInvoice(int $userId, string $method, int $baseUzs, int $ttlMin = 5): array {
        if (!in_array($method, self::AUTO_METHODS, true)) throw new InvalidArgumentException('method');
        $ex = $this->pendingAuto($userId);
        if ($ex) { $ex['reused'] = true; return $ex; }   // tugallanmagan to'lov bor: yangisi ochilmaydi, avval bekor qilinadi
        $t = $this->now();
        $this->q("UPDATE invoices SET status='expired' WHERE method IN ('humo','uzauto') AND status='pending' AND proof IS NULL AND expires<=?", [$t]);
        $used = array_column($this->q("SELECT amount FROM invoices WHERE method=? AND status='pending' AND expires>?", [$method, $t])->fetchAll(), 'amount');
        for ($i = 0; $i < 200; $i++) {
            // avval aniq summa (qo'shimchasiz); band bo'lsa gina +1..99 so'm
            $amount = $i === 0 ? $baseUzs : $baseUzs + random_int(1, 99);
            if (!in_array($amount, $used)) {
                $this->q("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(?,?,?,?,?,?,?)", [$userId, $method, 'UZS', $amount, 'pending', $t, $t + $ttlMin * 60]);
                return $this->invoice((int)$this->db->lastInsertId());
            }
        }
        throw new RuntimeException("Hozir band, keyinroq urinib ko'ring");
    }
    function createHumoInvoice(int $userId, int $baseUzs, int $ttlMin = 5): array { return $this->createAutoInvoice($userId, 'humo', $baseUzs, $ttlMin); }
    function cancelInvoice(int $id, int $userId): bool {
        return $this->q("UPDATE invoices SET status='cancelled' WHERE id=? AND user_id=? AND status='pending' AND proof IS NULL", [$id, $userId])->rowCount() > 0;
    }
    function createManualInvoice(int $userId, string $currency, int $amount): array {
        $t = $this->now();
        $this->q("INSERT INTO invoices(user_id,method,currency,amount,status,created,expires) VALUES(?,?,?,?,?,?,?)", [$userId, 'manual', $currency, $amount, 'pending', $t, $t + DAY]);
        return $this->invoice((int)$this->db->lastInsertId());
    }
    function awaitingProof(int $userId) {
        // avto-to'lov (Humo/Uzcard) summasi farq qilgan yoki kechikkan bo'lsa ham chek qabul qilinadi: oxirgi 24 soatdagi to'lanmagan hisob
        return $this->one("SELECT * FROM invoices WHERE user_id=? AND proof IS NULL AND ((method='manual' AND status='pending' AND expires>?)
            OR (method IN ('humo','uzauto') AND status IN ('pending','expired','cancelled') AND created>?)) ORDER BY status='cancelled', id DESC LIMIT 1", [$userId, $this->now(), $this->now() - DAY]);
    }
    function invoice(int $id) { return $this->one('SELECT * FROM invoices WHERE id=?', [$id]); }
    function attachProof(int $id, string $proof): void { $this->q("UPDATE invoices SET proof=?, status='pending' WHERE id=? AND proof IS NULL AND status IN ('pending','expired','cancelled')", [$proof, $id]); }
    /** Avto-to'lov cheki uchun: o'sha kartaga hisob ochilgandan keyin tushgan, hech kimga yozilmagan yaqin (10% gacha) summalar */
    function nearIncomes(array $inv): array {
        if (!in_array($inv['method'], self::AUTO_METHODS, true)) return [];
        return $this->q('SELECT * FROM ij_in WHERE method=? AND used=0 AND at>=? AND amount<>? AND ABS(amount-?)*10<=? ORDER BY ABS(amount-?), id LIMIT 3',
            [$inv['method'], (int)$inv['created'], (int)$inv['amount'], (int)$inv['amount'], (int)$inv['amount'], (int)$inv['amount']])->fetchAll();
    }
    private function kopFor(array $inv): int { return $inv['currency'] === 'RUB' ? Price::kop($inv['amount']) : Price::uzsToKop($inv['amount'], $this->rate()); }
    /** $incomeId — chek bo'yicha: kartaga aslida tushgan summa (ij_in) hisoblanadi, hisobdagi emas */
    function settle(int $id, string $note = 'topup', int $incomeId = 0) {
        return $this->tx(function () use ($id, $note, $incomeId) {
            $inv = $this->invoice($id);
            if (!$inv || $inv['status'] !== 'pending') return null;
            $in = null;
            if ($incomeId) {
                $in = $this->one('SELECT * FROM ij_in WHERE id=? AND used=0 AND method=? AND at>=?', [$incomeId, $inv['method'], $inv['created']]);
                if (!$in) return null;
                $inv['amount'] = (int)$in['amount']; $this->q('UPDATE invoices SET amount=? WHERE id=?', [$inv['amount'], $id]);
            } elseif ($note === 'manual' && $inv['currency'] === 'UZS')
                $in = $this->one('SELECT * FROM ij_in WHERE amount=? AND used=0 AND at>=? ORDER BY id LIMIT 1', [$inv['amount'], $inv['created']]);
            if ($in) $this->q('UPDATE ij_in SET used=1 WHERE id=?', [$in['id']]);
            $k = $this->kopFor($inv);
            $this->q("UPDATE invoices SET status='paid' WHERE id=?", [$id]);
            if ($this->ijOn) $this->queueCardUsed($inv, $in, $note === 'manual');
            $this->ledger((int)$inv['user_id'], $k, "$note #$id {$inv['amount']} {$inv['currency']}");
            $bonus = (int)floor($k * $this->topupBonus() / 100);
            if ($bonus > 0) $this->ledger((int)$inv['user_id'], $bonus, "bonus topup #$id");
            return ['inv' => $inv, 'kop' => $k, 'bonus' => $bonus];
        });
    }
    // Humo karta IjaragaOl boti bilan umumiy: shu bot qabul qilgan to'lov navbatga yoziladi (bitta chek ikki botda ishlatilmasin).
    // Uzcard, rubl va Stars umumiy kartaga tushmaydi — yuborilmaydi.
    private function queueCardUsed(array $inv, ?array $in, bool $byAdmin): void {
        if ($inv['currency'] !== 'UZS' || $inv['method'] === 'uzauto') return;
        if ($in && $in['method'] !== 'humo') return;
        // chek qo'lda tasdiqlansa: pul tushgan haqiqiy vaqt (karta xabari kelgan bo'lsa)
        $at = $byAdmin ? (int)($in ? $in['at'] : $inv['created']) : $this->now();
        // hisob raqami bazani tozalagandan keyin qaytadan boshlanadi, shuning uchun yaratilgan vaqti ham qo'shiladi
        $this->q('INSERT OR IGNORE INTO ij_used(id,amount,at) VALUES(?,?,?)', ["gego-{$inv['id']}-{$inv['created']}", $inv['amount'], $at]);
    }
    /** Hech qaysi hisobga mos kelmagan tushum (keyin chek qo'lda tasdiqlansa, vaqti kerak bo'ladi) */
    function noteIncome(int $amount, string $method): void {
        $this->q('DELETE FROM ij_in WHERE at<?', [$this->now() - 7 * DAY]);
        $this->q('INSERT INTO ij_in(amount,method,at) VALUES(?,?,?)', [$amount, $method, $this->now()]);
    }
    // Telegram Stars to'lovi: charge_id bo'yicha bir marta hisoblanadi
    function creditStars(int $userId, int $stars, string $chargeId): ?array {
        return $this->tx(function () use ($userId, $stars, $chargeId) {
            if (!$this->user($userId) || $stars < 1) return null;
            if ($this->one('SELECT 1 x FROM ledger WHERE reason=?', ["stars $chargeId"])) return null;
            $k = (int)floor($stars * $this->starsRub() * 100);
            $this->ledger($userId, $k, "stars $chargeId");
            $bonus = (int)floor($k * $this->topupBonus() / 100);
            if ($bonus > 0) $this->ledger($userId, $bonus, "bonus stars $chargeId");
            return ['kop' => $k, 'bonus' => $bonus];
        });
    }
    function reject(int $id): bool { return $this->q("UPDATE invoices SET status='rejected' WHERE id=? AND status='pending'", [$id])->rowCount() > 0; }
    function matchHumo(int $amount, string $method = 'humo') {
        $method = $method === 'uzauto' ? 'uzauto' : 'humo';
        $note = $method === 'uzauto' ? 'uzcard' : 'humo';
        $inv = $this->one("SELECT * FROM invoices WHERE method=? AND status='pending' AND amount=? AND expires>? ORDER BY id DESC LIMIT 1", [$method, $amount, $this->now()]);
        if ($inv) return $this->settle((int)$inv['id'], $note);
        return null;   // faqat aniq summa: karta IjaragaOl bilan umumiy. Farq qilgani chek orqali admin tasdiqlaydi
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
    // ---- To'liq tozalash (admin): ikki bosqichli, Telegramga kelgan kod bilan tasdiqlanadi ----
    const WIPE_TABLES = ['users', 'subs', 'keys', 'shorts', 'invoices', 'ledger', 'promo_uses', 'reminders', 'messages', 'trial_ips', 'expenses', 'game_peers'];
    function resetRequest(): string {
        $code = sprintf('%06d', random_int(0, 999999));
        $this->set('reset_hash', hash('sha256', $code)); $this->set('reset_exp', $this->now() + 300); $this->set('reset_tries', 0);
        return $code;
    }
    function resetConfirm(string $code, bool $vpn): array {
        $h = (string)$this->get('reset_hash', ''); $tries = (int)$this->get('reset_tries', 0);
        if ($h === '' || $this->now() > (int)$this->get('reset_exp', 0) || $tries >= 5) return ['ok' => false, 'reason' => 'expired'];
        if (!hash_equals($h, hash('sha256', trim($code)))) {
            $this->set('reset_tries', $tries + 1);
            if ($tries + 1 >= 5) $this->set('reset_hash', '');
            return ['ok' => false, 'reason' => 'code'];
        }
        $this->set('reset_hash', ''); $this->set('reset_exp', 0); $this->set('reset_tries', 0);
        $removed = 0; $failed = 0;
        if ($vpn) foreach ($this->db->query('SELECT marzban_user FROM keys')->fetchAll() as $k) {
            try { $this->mz->remove($k['marzban_user']); $removed++; } catch (Throwable $e) { $failed++; }
        }
        $this->db->beginTransaction();
        foreach (self::WIPE_TABLES as $tb) $this->db->exec("DELETE FROM $tb");
        try { $this->db->exec("DELETE FROM sqlite_sequence WHERE name IN ('invoices','ledger','messages','expenses')"); } catch (Throwable $e) {}
        $this->db->commit();
        return ['ok' => true, 'vpn_removed' => $removed, 'vpn_failed' => $failed];
    }
    function deleteExpense(int $id): bool { return $this->q('DELETE FROM expenses WHERE id=?', [$id])->rowCount() > 0; }
    // Kirim = mijozlar to'lagan pul (to'ldirishlar). Bonus/promokod/referal kirim emas.
    function finance(int $days = 30): array {
        $t = $this->now(); $since = $t - $days * DAY;
        $inc = "delta>0 AND (reason LIKE 'manual%' OR reason LIKE 'humo%' OR reason LIKE 'topup%' OR reason LIKE 'stars%')";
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
        $rows = $this->q("SELECT s.user_id, s.expire FROM subs s WHERE s.expire>? AND s.expire<=? AND NOT EXISTS (SELECT 1 FROM reminders r WHERE r.user_id=s.user_id AND r.expire=s.expire) AND NOT EXISTS (SELECT 1 FROM ledger l WHERE l.user_id=s.user_id AND l.reason='free daily' AND l.ts=s.expire-86400)", [$t, $t + $within])->fetchAll();
        foreach ($rows as $r) $this->q('INSERT OR IGNORE INTO reminders(user_id,expire) VALUES(?,?)', [$r['user_id'], $r['expire']]);
        return $rows;
    }
    // Bepul kun hozirgina tugagan mijozlar (cron har 30 daqiqada): qayta yoqish haqida eslatma
    function freeEnded(): array {
        $t = $this->now();
        $rows = $this->q("SELECT s.user_id, s.expire FROM subs s WHERE s.expire<=? AND s.expire>? AND EXISTS (SELECT 1 FROM ledger l WHERE l.user_id=s.user_id AND l.reason='free daily' AND l.ts=s.expire-86400) AND NOT EXISTS (SELECT 1 FROM reminders r WHERE r.user_id=s.user_id AND r.expire=s.expire)", [$t, $t - 2 * DAY])->fetchAll();
        foreach ($rows as $r) $this->q('INSERT OR IGNORE INTO reminders(user_id,expire) VALUES(?,?)', [$r['user_id'], $r['expire']]);
        return $rows;
    }
    function bcClick(int $bid, int $uid): void { $this->q('INSERT OR IGNORE INTO bc_clicks(bid,user_id,ts) VALUES(?,?,?)', [$bid, $uid, $this->now()]); }
    function bcClicks(int $bid): int { return (int)$this->one('SELECT COUNT(*) c FROM bc_clicks WHERE bid=?', [$bid])['c']; }
    function stats(): array {
        $c = function ($sql, $a = []) { return (int)$this->one($sql, $a)['c']; };
        $t = $this->now();
        $inc = function ($since) use ($c) { return $c("SELECT COALESCE(SUM(delta),0) c FROM ledger WHERE delta>0 AND ts>? AND (reason LIKE 'manual%' OR reason LIKE 'humo%' OR reason LIKE 'topup%' OR reason LIKE 'stars%')", [$since]); };
        return ['users' => $c('SELECT COUNT(*) c FROM users'), 'active' => $c('SELECT COUNT(*) c FROM subs WHERE expire>?', [$t]),
            'paid' => $c('SELECT COUNT(*) c FROM users WHERE paid_once=1'), 'balance' => $c('SELECT COALESCE(SUM(balance),0) c FROM users'),
            'today' => $c('SELECT COUNT(*) c FROM users WHERE created>?', [$t - DAY]), 'trials' => $c('SELECT COUNT(*) c FROM users WHERE trial_used=1'),
            'pending' => $c("SELECT COUNT(*) c FROM invoices WHERE status='pending' AND proof IS NOT NULL"),
            'income7' => $inc($t - 7 * DAY), 'income30' => $inc($t - 30 * DAY), 'rate' => $this->rate(),
            'online' => $c('SELECT COUNT(*) c FROM users WHERE last_seen>?', [$t - DAY]),
            'blocked' => $c('SELECT COUNT(*) c FROM users WHERE blocked=1'), 'bot_blocked' => $c('SELECT COUNT(*) c FROM users WHERE bot_blocked=1'),
            'refs' => $c('SELECT COUNT(*) c FROM users WHERE ref_by IS NOT NULL'), 'refs_paid' => $c('SELECT COUNT(*) c FROM users WHERE ref_by IS NOT NULL AND paid_once=1'),
            'unread' => $this->unread()];
    }
    function pendingInvoices(): array {
        return $this->q("SELECT i.*, u.username FROM invoices i LEFT JOIN users u ON u.id=i.user_id WHERE i.status='pending' AND i.proof IS NOT NULL ORDER BY i.id DESC LIMIT 50")->fetchAll();
    }
    // Cheklovsiz ro'yxat: sahifalab (limit/offset) o'qiladi, admin "yana yuklash" bosadi
    function findUsers($q, int $limit = 100, int $offset = 0): array {
        $q = ltrim(trim((string)$q), '@'); $limit = max(1, min(1000, $limit)); $offset = max(0, $offset);
        $sel = 'SELECT u.*, s.expire, s.devices FROM users u LEFT JOIN subs s ON s.user_id=u.id';
        if ($q === '') return $this->q("$sel ORDER BY u.created DESC LIMIT $limit OFFSET $offset")->fetchAll();
        if (ctype_digit($q)) return $this->q("$sel WHERE u.id=?", [(int)$q])->fetchAll();
        return $this->q("$sel WHERE u.username LIKE ? OR u.first_name LIKE ? ORDER BY u.created DESC LIMIT $limit OFFSET $offset", ["%$q%", "%$q%"])->fetchAll();
    }
    function userIds(): array { return array_map('intval', array_column($this->q('SELECT id FROM users WHERE blocked=0 AND bot_blocked=0')->fetchAll(), 'id')); }
}

// ---- Marzban REST API (token settings jadvalida saqlanadi — PHP har so'rovda qaytadan ishga tushadi)
final class Marzban {
    public $deadline = null;   // shu vaqtdan (microtime) keyin kutilmaydi
    private $url, $user, $pass, $inbounds, $flow, $core;
    function __construct(array $cfg) {
        $this->url = rtrim($cfg['marzban_url'] ?? '', '/'); $this->user = $cfg['marzban_user'] ?? ''; $this->pass = $cfg['marzban_pass'] ?? '';
        $this->inbounds = $cfg['marzban_inbounds'] ?? []; $this->flow = $cfg['marzban_flow'] ?? 'xtls-rprx-vision';
    }
    function bind(Core $core): void { $this->core = $core; }
    private function http(string $method, string $path, $body = null, array $headers = []): array {
        $ms = 20000;
        if ($this->deadline !== null && ($ms = (int)min($ms, ($this->deadline - microtime(true)) * 1000)) < 200) throw new RuntimeException('Marzban: vaqt tugadi');
        $ch = curl_init($this->url . $path);
        curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT_MS => $ms, CURLOPT_HTTPHEADER => $headers]);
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
    function upsert(string $username, int $expire, int $limitBytes = 0): string {
        [$code, $res] = $this->req('PUT', '/api/user/' . rawurlencode($username), ['expire' => $expire, 'status' => 'active', 'data_limit' => $limitBytes, 'data_limit_reset_strategy' => 'no_reset']);
        if ($code === 404) {
            $create = ['username' => $username, 'expire' => $expire, 'status' => 'active', 'data_limit' => $limitBytes,
                'proxies' => ['vless' => $this->flow ? ['flow' => $this->flow] : new stdClass()]];
            if ($this->inbounds) $create['inbounds'] = ['vless' => $this->inbounds];
            [$code, $res] = $this->req('POST', '/api/user', $create);
        }
        if ($code < 200 || $code >= 300) throw new RuntimeException("Marzban upsert $username: $code $res");
        $u = json_decode($res, true)['subscription_url'] ?? '';
        return $this->pub($u);
    }
    /** Marzban GET so'rovi (admin panel statistikasi uchun): JSON massiv yoki null */
    function fetch(string $path): ?array {
        try { [$code, $res] = $this->req('GET', $path); } catch (Throwable $e) { return null; }
        $j = json_decode($res, true);
        return $code === 200 && is_array($j) ? $j : null;
    }
    function pub(string $u): string {
        if (preg_match('#^https?://[^/]+(/sub/.*)$#', $u, $m)) return $this->url . $m[1];
        return preg_match('#^https?:#', $u) ? $u : $this->url . $u;
    }
    function resetUsage(string $username): void { try { $this->req('POST', '/api/user/' . rawurlencode($username) . '/reset'); } catch (Throwable $e) { error_log('reset: ' . $e->getMessage()); } }
    function remove(string $username): void {
        [$code] = $this->req('DELETE', '/api/user/' . rawurlencode($username));
        // Marzban ba'zan o'chirgandan keyin hisobot bosqichida 500 beradi: foydalanuvchi haqiqatan yo'qmi, tekshiramiz
        if ($code >= 500) [$code] = $this->req('GET', '/api/user/' . rawurlencode($username));
        if (($code < 200 || $code >= 300) && $code !== 404) throw new RuntimeException("Marzban delete $username: $code");
    }
}
