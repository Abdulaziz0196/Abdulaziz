<?php
// AvtoTolov — yadro: foydalanuvchilar, kassalar, hisob-fakturalar, to'lovni moslash, webhooklar.
// Maxfiy ma'lumot yo'q: token/secret serverdagi config.php da.
// Eslatma: invoices.merchant_id = KASSA ID.

function cfg(): array {
    if (isset($GLOBALS['AT_CFG'])) return $GLOBALS['AT_CFG'];
    static $c; if ($c === null) { $f = __DIR__ . '/../config.php'; $c = is_file($f) ? (require $f) : []; }
    return $c;
}
function now(): int { return $GLOBALS['AT_NOW'] ?? time(); }
function db(): PDO {
    static $pdo;
    if ($pdo) return $pdo;
    $path = getenv('AT_DB') ?: (cfg()['db'] ?? '/var/lib/avtotolov/app.db');
    $pdo = new PDO('sqlite:' . $path);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
    $pdo->exec("CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY, name TEXT, username TEXT, trial_until INTEGER DEFAULT 0, sub_until INTEGER DEFAULT 0,
        biz_conn TEXT DEFAULT '', biz_on INTEGER DEFAULT 0, created INTEGER, state TEXT DEFAULT '', sdata TEXT DEFAULT '', blocked INTEGER DEFAULT 0, rem INTEGER DEFAULT 0,
        plan TEXT DEFAULT 'free', plan_until INTEGER DEFAULT 0, premium INTEGER DEFAULT 0, ub_on INTEGER DEFAULT 0, ub_phone TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS kassas(
        id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER, name TEXT, card TEXT DEFAULT '', api_key TEXT UNIQUE, webhook_url TEXT DEFAULT '',
        wait_min INTEGER DEFAULT 5, min_amt INTEGER DEFAULT 1000, max_amt INTEGER DEFAULT 10000000, active INTEGER DEFAULT 1, created INTEGER);
    CREATE INDEX IF NOT EXISTS kassa_o ON kassas(owner);
    CREATE TABLE IF NOT EXISTS invoices(
        id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER, kind TEXT DEFAULT 'pay', ref TEXT DEFAULT '', base INTEGER, amount INTEGER,
        status TEXT DEFAULT 'pending', created INTEGER, expires INTEGER, paid_at INTEGER DEFAULT 0, src TEXT DEFAULT '', note TEXT DEFAULT '');
    CREATE INDEX IF NOT EXISTS inv_m ON invoices(merchant_id, status, amount);
    CREATE TABLE IF NOT EXISTS seen2(uid INTEGER, chat_id INTEGER, msg_id INTEGER, PRIMARY KEY(uid, chat_id, msg_id));
    CREATE TABLE IF NOT EXISTS ub_jobs(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, data TEXT DEFAULT '', done INTEGER DEFAULT 0, created INTEGER);
    CREATE TABLE IF NOT EXISTS ub_sessions(user_id INTEGER PRIMARY KEY, enc TEXT, phone TEXT, created INTEGER);
    CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER, invoice_id INTEGER, tries INTEGER DEFAULT 0, next_at INTEGER, done INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS incomes(id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER, amount INTEGER, card TEXT, result TEXT, created INTEGER);
    CREATE INDEX IF NOT EXISTS inc_o ON incomes(owner, created);
    CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);");
    $have = array_column($pdo->query('PRAGMA table_info(users)')->fetchAll(), 'name');          // eski bazalarni yangilash
    foreach (['plan' => "TEXT DEFAULT 'free'", 'plan_until' => 'INTEGER DEFAULT 0', 'premium' => 'INTEGER DEFAULT 0', 'ub_on' => 'INTEGER DEFAULT 0', 'ub_phone' => "TEXT DEFAULT ''"] as $c => $def)
        if (!in_array($c, $have, true)) $pdo->exec("ALTER TABLE users ADD COLUMN $c $def");
    return $pdo;
}
function setting(string $k, string $d = ''): string { $s = db()->prepare('SELECT v FROM settings WHERE k=?'); $s->execute([$k]); $v = $s->fetchColumn(); return $v === false ? $d : (string)$v; }
function set_setting(string $k, string $v): void { db()->prepare('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)')->execute([$k, $v]); }
function admin_id(): int { return (int)(cfg()['admin'] ?? 0); }
/** Tariflar: kunlik tasdiqlanadigan tushum limiti (so'm; 0 = cheksiz) va oylik narx. */
function plans(): array {
    return ['free' => ['name' => 'Tekin', 'limit' => (int)setting('limit_free', '20000'), 'price' => 0],
            'mid' => ['name' => 'Standart', 'limit' => (int)setting('limit_mid', '100000'), 'price' => (int)setting('price_mid', '10000')],
            'unl' => ['name' => 'Ultra', 'limit' => 0, 'price' => (int)setting('price_unl', '25000')]];
}
function plan_of(array $u): string {
    if ((int)$u['id'] === admin_id()) return 'unl';
    return ($u['plan'] !== 'free' && isset(plans()[$u['plan']]) && now() < (int)$u['plan_until']) ? $u['plan'] : 'free';
}
function daily_limit(array $u): int { return plans()[plan_of($u)]['limit']; }
/** Bugungi tasdiqlangan + hozir kutilayotgan summalar (limitga hisoblanadi). */
function today_used(int $owner): int {
    $s = db()->prepare("SELECT COALESCE(SUM(i.base),0) FROM invoices i JOIN kassas k ON k.id=i.merchant_id WHERE k.owner=? AND i.kind='pay' AND ((i.status='paid' AND i.paid_at>=?) OR (i.status='pending' AND i.expires>?))");
    $s->execute([$owner, strtotime('today', now()), now()]); return (int)$s->fetchColumn();
}
const MAX_KASSAS = 5;

function tg(string $m, array $p = []) {
    if (defined('AT_TEST')) { $GLOBALS['sent'][] = [$m, $p]; return ['ok' => true, 'result' => ['message_id' => 1]]; }
    if (isset($p['reply_markup']) && is_array($p['reply_markup'])) $p['reply_markup'] = json_encode($p['reply_markup'], JSON_UNESCAPED_UNICODE);
    $ch = curl_init('https://api.telegram.org/bot' . cfg()['token'] . '/' . $m);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_POSTFIELDS => $p]);
    $r = curl_exec($ch); curl_close($ch);
    return json_decode((string)$r, true);
}
function esc(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function say(int $to, string $t, array $kb = [], array $reply = []): void {
    $p = ['chat_id' => $to, 'text' => $t, 'parse_mode' => 'HTML', 'disable_web_page_preview' => 1];
    if ($kb) $p['reply_markup'] = ['inline_keyboard' => $kb];
    elseif ($reply) $p['reply_markup'] = $reply;
    tg('sendMessage', $p);
}
function send_file(int $to, string $name, string $content, string $caption = ''): void {
    if (defined('AT_TEST')) { $GLOBALS['sent'][] = ['sendDocument', ['chat_id' => $to, 'name' => $name, 'content' => $content]]; return; }
    $tmp = tempnam(sys_get_temp_dir(), 'at'); file_put_contents($tmp, $content);
    tg('sendDocument', ['chat_id' => $to, 'caption' => $caption, 'document' => new CURLFile($tmp, 'text/csv', $name)]);
    @unlink($tmp);
}
function logl(string $s): void { $f = cfg()['log'] ?? ''; if ($f && !defined('AT_TEST')) @file_put_contents($f, date('c') . ' ' . $s . "\n", FILE_APPEND); }
function uzs(int $n): string { return number_format($n, 0, '', ' '); }

// ---------- Xabarni tahlil qilish ----------
/** Humo Card / CardXabar xabaridan summani va "kirim"ligini aniqlaydi. */
function parse_payment(string $text): ?array {
    if (!preg_match('/(\d[\d\s\x{00A0}.,]*)\s*(?:UZS|so.m|сум)/iu', $text, $m)) return null;
    $n = preg_replace('/[\s\x{00A0}]/u', '', $m[1]);
    $n = preg_replace('/[.,]\d{1,2}$/', '', $n);
    $n = (int)preg_replace('/\D/', '', $n);
    if ($n <= 0) return null;
    $out = (bool)preg_match('/➖|Xarid|Yechil|Списани|Оплата/iu', $text);
    $in = !$out && preg_match('/➕|To.ldirish|Kirim|Пополнени|Поступлени|Зачислен/iu', $text);
    return ['amount' => $n, 'income' => (bool)$in];
}

// ---------- Foydalanuvchilar ----------
function user(int $id): ?array { $s = db()->prepare('SELECT * FROM users WHERE id=?'); $s->execute([$id]); return $s->fetch() ?: null; }
function ensure_user(array $from): array {
    $id = (int)$from['id'];
    if ($u = user($id)) {
        if (isset($from['is_premium']) && (int)!empty($from['is_premium']) !== (int)$u['premium']) { db()->prepare('UPDATE users SET premium=? WHERE id=?')->execute([(int)!empty($from['is_premium']), $id]); $u['premium'] = (int)!empty($from['is_premium']); }
        return $u;
    }
    $name = trim(($from['first_name'] ?? '') . ' ' . ($from['last_name'] ?? '')) ?: ($from['username'] ?? "user$id");
    db()->prepare('INSERT INTO users(id,name,username,created,premium) VALUES(?,?,?,?,?)')->execute([$id, $name, $from['username'] ?? '', now(), !empty($from['is_premium']) ? 1 : 0]);
    return user($id);
}
function is_active(array $u): bool { return !$u['blocked']; }
function save_state(int $id, string $state, array $data = []): void { db()->prepare('UPDATE users SET state=?, sdata=? WHERE id=?')->execute([$state, json_encode($data), $id]); }
function sdata(array $u): array { return json_decode((string)$u['sdata'], true) ?: []; }
function valid_card(string $c): bool { return (bool)preg_match('/^\d{16}$/', preg_replace('/\D/', '', $c)); }
function card_fmt(string $c): string { $d = preg_replace('/\D/', '', $c); return trim(chunk_split($d, 4, ' ')); }

// ---------- Kassalar ----------
function new_key(): string { return bin2hex(random_bytes(16)); }
function kassa(int $id): ?array { $s = db()->prepare('SELECT * FROM kassas WHERE id=?'); $s->execute([$id]); return $s->fetch() ?: null; }
function kassas_of(int $owner): array { $s = db()->prepare('SELECT * FROM kassas WHERE owner=? ORDER BY id'); $s->execute([$owner]); return $s->fetchAll(); }
function kassa_by_key(string $k): ?array { if ($k === '') return null; $s = db()->prepare('SELECT * FROM kassas WHERE api_key=?'); $s->execute([$k]); return $s->fetch() ?: null; }
function valid_kassa_name(string $n): bool { return (bool)preg_match('/^[\p{L}\p{N} .\-_]{2,40}$/u', $n); }
/** Yangi kassa yaratadi yoki xato matnini qaytaradi. */
function create_kassa(int $owner, string $name) {
    if (count(kassas_of($owner)) >= MAX_KASSAS) return 'Kassalar soni ' . MAX_KASSAS . ' tadan oshmasin';
    if (!valid_kassa_name($name)) return 'Nomda faqat harflar va raqamlar bo\'lishi mumkin (2-40 belgi)';
    db()->prepare('INSERT INTO kassas(owner,name,api_key,created) VALUES(?,?,?,?)')->execute([$owner, $name, new_key(), now()]);
    return kassa((int)db()->lastInsertId());
}
function own_kassa(int $kid, int $owner): ?array { $k = kassa($kid); return ($k && (int)$k['owner'] === $owner) ? $k : null; }
function kassa_usable(array $k): bool { $u = user((int)$k['owner']); return $k['active'] && $u && is_active($u); }

// ---------- Hisob-fakturalar ----------
/** Noyob summali hisob-faktura: base + 1..99 so'm (egasining ochiq hisoblari bilan takrorlanmaydi). */
function create_invoice(int $kid, int $base, ?int $ttl = null, string $kind = 'pay', string $ref = '', string $note = '') {
    $k = kassa($kid); if (!$k) return 'kassa topilmadi';
    if ($base < 1000 || $base > 100000000) return 'summa 1 000 dan 100 000 000 so\'mgacha bo\'lishi kerak';
    if ($kind === 'pay' && ($base < (int)$k['min_amt'] || $base > (int)$k['max_amt'])) return 'summa limitdan tashqarida (' . uzs((int)$k['min_amt']) . ' - ' . uzs((int)$k['max_amt']) . ' so\'m)';
    if ($kind === 'pay' && ($u = user((int)$k['owner'])) && ($lim = daily_limit($u)) > 0 && today_used((int)$k['owner']) + $base > $lim)
        return 'kunlik limit (' . uzs($lim) . ' so\'m) oshdi. Tarifni oshiring';
    $ttl = max(60, min(3600, $ttl ?? (int)$k['wait_min'] * 60));
    $pdo = db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $s = $pdo->prepare("SELECT COUNT(*) FROM invoices i JOIN kassas k ON k.id=i.merchant_id WHERE k.owner=? AND i.status='pending' AND i.expires>?"); $s->execute([$k['owner'], now()]);
        if ((int)$s->fetchColumn() >= 200) { $pdo->exec('ROLLBACK'); return 'ochiq hisoblar juda ko\'p'; }
        $s = $pdo->prepare("SELECT i.amount FROM invoices i JOIN kassas k ON k.id=i.merchant_id WHERE k.owner=? AND i.status='pending' AND i.expires>? AND i.amount BETWEEN ? AND ?");
        $s->execute([$k['owner'], now(), $base, $base + 99]);
        $used = array_flip(array_column($s->fetchAll(), 'amount'));
        $free = array_values(array_filter(range(1, 99), fn($i) => !isset($used[$base + $i])));
        if (!$free) { $pdo->exec('ROLLBACK'); return 'band, 1 daqiqadan keyin urinib ko\'ring'; }
        // aniq summa (qo'shimchasiz); band bo'lsa yoki obuna to'lovi bo'lsa +1..99 (GegoVPN aniq summalari bilan aralashmasin)
        $amount = ($kind !== 'sub' && !isset($used[$base])) ? $base : $base + $free[random_int(0, count($free) - 1)];
        $pdo->prepare('INSERT INTO invoices(merchant_id,kind,ref,base,amount,created,expires,note) VALUES(?,?,?,?,?,?,?,?)')
            ->execute([$kid, $kind, $ref, $base, $amount, now(), now() + $ttl, $note]);
        $id = (int)$pdo->lastInsertId();
        $pdo->exec('COMMIT');
    } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
    return invoice($id);
}
function invoice(int $id): ?array { $s = db()->prepare('SELECT * FROM invoices WHERE id=?'); $s->execute([$id]); return $s->fetch() ?: null; }
function invoice_owner(array $inv): int { $k = kassa((int)$inv['merchant_id']); return (int)($k['owner'] ?? 0); }
function cancel_invoice(int $id, int $owner): bool {
    $inv = invoice($id); if (!$inv || invoice_owner($inv) !== $owner) return false;
    $s = db()->prepare("UPDATE invoices SET status='cancelled' WHERE id=? AND status='pending'"); $s->execute([$id]); return $s->rowCount() > 0;
}
function mark_paid(int $id, string $src): bool {
    $s = db()->prepare("UPDATE invoices SET status='paid', paid_at=?, src=? WHERE id=? AND status IN ('pending','expired')"); $s->execute([now(), $src, $id]);
    if ($s->rowCount() < 1) return false;
    after_paid(invoice($id));
    return true;
}
function after_paid(array $inv): void {
    $k = kassa((int)$inv['merchant_id']); $owner = (int)$k['owner'];
    if ($inv['kind'] === 'sub') {                                            // obuna to'lovi: to'lagan foydalanuvchi muddatini uzaytiramiz
        [$pid, $plan] = array_pad(explode('|', (string)$inv['note']), 2, '');
        if (($p = user((int)$pid)) && isset(plans()[$plan]) && $plan !== 'free') {
            $from = ($p['plan'] === $plan && (int)$p['plan_until'] > now()) ? (int)$p['plan_until'] : now();
            db()->prepare('UPDATE users SET plan=?, plan_until=?, rem=0 WHERE id=?')->execute([$plan, $from + 30 * 86400, (int)$pid]);
            say((int)$pid, "✅ Tarif to'lovi qabul qilindi: <b>" . plans()[$plan]['name'] . "</b>, " . date('d.m.Y', $from + 30 * 86400) . " gacha.");
        }
        say($owner, "💳 Obuna to'lovi: #{$inv['id']} · " . uzs((int)$inv['amount']) . " so'm");
        return;
    }
    say($owner, "✅ <b>To'lov qabul qilindi</b> #{$inv['id']}\n🏦 Kassa: " . esc($k['name']) . "\nSumma: <b>" . uzs((int)$inv['amount']) . " so'm</b>" . ($inv['ref'] !== '' ? "\nBuyurtma: " . esc($inv['ref']) : ''));
    if ($k['webhook_url'] !== '') {
        db()->prepare('INSERT INTO outbox(merchant_id,invoice_id,next_at) VALUES(?,?,?)')->execute([$k['id'], $inv['id'], now()]);
        deliver_outbox();
    }
}

/** Egasining (admin) kartasiga tushgan, AvtoTolov hisobiga mos kelmagan tushumni GegoVPN ga uzatadi. true/false = mos keldi/kelmadi, null = yetib bormadi. */
/** GegoVPN ga uzatiladigan karta egasi: bot admini yoki gego_owner sozlamasidagi foydalanuvchi(lar). */
function is_gego_owner(int $owner): bool {
    if ($owner === admin_id()) return true;
    return in_array($owner, array_map('intval', array_filter(explode(',', setting('gego_owner')))), true);
}
/** Tarif to'lovlari tushadigan kassa: avval admin, keyin gego_owner kassalaridan kartasi bor birinchisi. */
function billing_kassa(): ?array {
    foreach (array_merge([admin_id()], array_map('intval', array_filter(explode(',', setting('gego_owner'))))) as $o)
        foreach (kassas_of($o) as $k) if ($k['card'] !== '') return $k;
    return null;
}
function forward_income(int $amount, string $card = 'humo'): ?bool {
    $url = setting('gego_url'); $sec = setting('gego_secret');
    if ($url === '' || $sec === '') return null;
    if (isset($GLOBALS['gego_stub'])) return ($GLOBALS['gego_stub'])($amount, $card);
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_POSTFIELDS => json_encode(['amount' => $amount, 'card' => $card]),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-secret: ' . $sec]]);
    $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $j = json_decode((string)$r, true);
    logl("gego forward amount=$amount http=$code matched=" . var_export($j['matched'] ?? null, true));
    return ($code === 200 && is_array($j)) ? !empty($j['matched']) : null;
}

/** Business/SMS/Userbot orqali kelgan tushumni egasining mos hisob-fakturasiga bog'laydi. $card: humo|uzcard (qaysi bot yozgan). */
/** Qaysi karta xabari: avval yuboruvchi username, keyin matn; noaniq bo'lsa Humo. */
function detect_card(string $bot, string $text): string {
    if (stripos($bot, 'humo') !== false) return 'humo';
    if (preg_match('/xabar|uzcard/i', $bot)) return 'uzcard';
    if (preg_match('/humo/i', $text)) return 'humo';
    if (preg_match('/uzcard/i', $text)) return 'uzcard';
    return 'humo';
}
function log_income(int $owner, int $amount, string $card, string $result): string {
    db()->prepare('INSERT INTO incomes(owner,amount,card,result,created) VALUES(?,?,?,?,?)')->execute([$owner, $amount, $card, $result, now()]);
    return $result;
}
function on_income(int $owner, int $amount, string $card = 'humo'): string {
    return log_income($owner, $amount, $card, on_income_raw($owner, $amount, $card));
}
function on_income_raw(int $owner, int $amount, string $card = 'humo'): string {
    $s = db()->prepare("SELECT i.* FROM invoices i JOIN kassas k ON k.id=i.merchant_id WHERE k.owner=? AND i.status='pending' AND i.expires>? AND i.amount=? ORDER BY i.id LIMIT 1");
    $s->execute([$owner, now(), $amount]);
    if ($inv = $s->fetch()) { mark_paid((int)$inv['id'], 'auto'); return 'paid'; }
    $fwdNote = '';
    if (is_gego_owner($owner)) {
        $f = forward_income($amount, $card);
        if ($f === true) return 'forwarded';                       // GegoVPN hisobiga mos keldi
        if ($f === null && setting('gego_url') !== '') $fwdNote = '; GegoVPN ga yetib bormadi';
        elseif ($f === false) $fwdNote = '; GegoVPN da ochiq hisob topilmadi';
    }
    $s = db()->prepare("SELECT i.* FROM invoices i JOIN kassas k ON k.id=i.merchant_id WHERE k.owner=? AND i.status='expired' AND i.expires>? AND i.amount=? ORDER BY i.id DESC LIMIT 1");
    $s->execute([$owner, now() - 3600, $amount]);
    if ($inv = $s->fetch()) {
        say($owner, "⚠️ Muddati o'tgan hisobga to'lov keldi: #{$inv['id']} · <b>" . uzs($amount) . " so'm</b>. Tasdiqlaysizmi?", [[['text' => '✅ Tasdiqlash', 'callback_data' => 'ok:' . $inv['id']]]]);
        return 'late';
    }
    say($owner, "💰 Karta tushumi: <b>" . uzs($amount) . " so'm</b> (hech qaysi hisobga mos kelmadi" . $fwdNote . ')');
    return 'unmatched';
}

// ---------- Kassa saytiga webhook ----------
function webhook_payload(array $inv): array {
    return ['event' => 'paid', 'id' => (int)$inv['id'], 'order_id' => $inv['ref'], 'amount' => (int)$inv['amount'], 'base' => (int)$inv['base'], 'paid_at' => (int)$inv['paid_at'], 'src' => $inv['src']];
}
function deliver_outbox(): void {
    $s = db()->prepare('SELECT * FROM outbox WHERE done=0 AND next_at<=? ORDER BY id LIMIT 20'); $s->execute([now()]);
    foreach ($s->fetchAll() as $o) {
        $k = kassa((int)$o['merchant_id']); $inv = invoice((int)$o['invoice_id']);
        $ok = false;
        if ($k && $inv && $k['webhook_url'] !== '' && !defined('AT_TEST')) {
            $body = json_encode(webhook_payload($inv), JSON_UNESCAPED_UNICODE);
            $ch = curl_init($k['webhook_url']);
            curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Signature: ' . hash_hmac('sha256', $body, $k['api_key'])]]);
            curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
            $ok = $code >= 200 && $code < 300;
        } elseif (defined('AT_TEST')) { $ok = true; }
        $tries = (int)$o['tries'] + 1;
        $delay = [60, 300, 900, 3600, 10800][min($tries - 1, 4)];
        $done = $ok || $tries >= 6 || !$k || $k['webhook_url'] === '' ? 1 : 0;
        db()->prepare('UPDATE outbox SET tries=?, done=?, next_at=? WHERE id=?')->execute([$tries, $done, now() + $delay, $o['id']]);
    }
}
function expire_invoices(): int { $s = db()->prepare("UPDATE invoices SET status='expired' WHERE status='pending' AND expires<=?"); $s->execute([now()]); return $s->rowCount(); }

// ---------- Hisobotlar ----------
function kassa_stats(int $kid): array {
    $q = function (string $extra, array $a = []) use ($kid) {
        $s = db()->prepare("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE merchant_id=? AND kind='pay' AND status='paid' $extra"); $s->execute(array_merge([$kid], $a));
        return array_map('intval', array_values($s->fetch()));
    };
    $day = strtotime('today', now()); $month = strtotime(date('Y-m-01', now()));
    $all = $q(''); $t = db()->prepare("SELECT COUNT(*) FROM invoices WHERE merchant_id=? AND kind='pay' AND status IN ('paid','expired')"); $t->execute([$kid]);
    $done = (int)$t->fetchColumn();
    $l = db()->prepare("SELECT paid_at FROM invoices WHERE merchant_id=? AND kind='pay' AND status='paid' ORDER BY paid_at DESC LIMIT 1"); $l->execute([$kid]);
    $p = db()->prepare("SELECT COUNT(*) FROM invoices WHERE merchant_id=? AND status='pending' AND expires>?"); $p->execute([$kid, now()]);
    return ['today' => $q('AND paid_at>=?', [$day]), 'week' => $q('AND paid_at>=?', [now() - 7 * 86400]), 'month' => $q('AND paid_at>=?', [$month]), 'all' => $all,
        'rate' => $done ? (int)round($all[0] * 100 / $done) : 100, 'avg' => $all[0] ? intdiv($all[1], $all[0]) : 0, 'last' => (int)$l->fetchColumn(), 'pending' => (int)$p->fetchColumn()];
}
function kassa_csv(int $kid, int $since): string {
    $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND kind='pay' AND created>=? ORDER BY id"); $s->execute([$kid, $since]);
    $o = "\xEF\xBB\xBF" . "ID;Buyurtma;Summa;Asl summa;Holat;Yaratildi;To'landi;Manba\n";
    foreach ($s->fetchAll() as $r) $o .= implode(';', [$r['id'], str_replace([';', "\n"], ' ', $r['ref']), $r['amount'], $r['base'], $r['status'], date('Y-m-d H:i:s', (int)$r['created']), $r['paid_at'] ? date('Y-m-d H:i:s', (int)$r['paid_at']) : '', $r['src']]) . "\n";
    return $o;
}
