<?php
// AvtoTolov — yadro: baza, Telegram, hisob-fakturalar, to'lovni moslash, webhooklar.
// Maxfiy ma'lumot yo'q: token/secret serverdagi config.php da.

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
    $pdo->exec("CREATE TABLE IF NOT EXISTS merchants(
        id INTEGER PRIMARY KEY, name TEXT, username TEXT, card TEXT DEFAULT '', api_key TEXT UNIQUE, webhook_url TEXT DEFAULT '',
        trial_until INTEGER DEFAULT 0, sub_until INTEGER DEFAULT 0, biz_conn TEXT DEFAULT '', biz_on INTEGER DEFAULT 0,
        created INTEGER, state TEXT DEFAULT '', sdata TEXT DEFAULT '', blocked INTEGER DEFAULT 0, rem INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS invoices(
        id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER, kind TEXT DEFAULT 'pay', ref TEXT DEFAULT '', base INTEGER, amount INTEGER,
        status TEXT DEFAULT 'pending', created INTEGER, expires INTEGER, paid_at INTEGER DEFAULT 0, src TEXT DEFAULT '', note TEXT DEFAULT '');
    CREATE INDEX IF NOT EXISTS inv_m ON invoices(merchant_id, status, amount);
    CREATE TABLE IF NOT EXISTS seen(chat_id INTEGER, msg_id INTEGER, PRIMARY KEY(chat_id, msg_id));
    CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER, invoice_id INTEGER, tries INTEGER DEFAULT 0, next_at INTEGER, done INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);");
    return $pdo;
}
function setting(string $k, string $d = ''): string { $s = db()->prepare('SELECT v FROM settings WHERE k=?'); $s->execute([$k]); $v = $s->fetchColumn(); return $v === false ? $d : (string)$v; }
function set_setting(string $k, string $v): void { db()->prepare('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)')->execute([$k, $v]); }
function admin_id(): int { return (int)(cfg()['admin'] ?? 0); }
function price(): int { return (int)setting('price', '10000'); }          // oylik obuna narxi, so'm
function trial_days(): int { return 7; }

function tg(string $m, array $p = []) {
    if (defined('AT_TEST')) { $GLOBALS['sent'][] = [$m, $p]; return ['ok' => true, 'result' => ['message_id' => 1]]; }
    if (isset($p['reply_markup']) && is_array($p['reply_markup'])) $p['reply_markup'] = json_encode($p['reply_markup'], JSON_UNESCAPED_UNICODE);
    $ch = curl_init('https://api.telegram.org/bot' . cfg()['token'] . '/' . $m);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_POSTFIELDS => http_build_query($p)]);
    $r = curl_exec($ch); curl_close($ch);
    return json_decode((string)$r, true);
}
function esc(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function say(int $to, string $t, array $kb = []): void {
    $p = ['chat_id' => $to, 'text' => $t, 'parse_mode' => 'HTML', 'disable_web_page_preview' => 1];
    if ($kb) $p['reply_markup'] = ['inline_keyboard' => $kb];
    tg('sendMessage', $p);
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

// ---------- Kassalar ----------
function merchant(int $id): ?array { $s = db()->prepare('SELECT * FROM merchants WHERE id=?'); $s->execute([$id]); return $s->fetch() ?: null; }
function new_key(): string { return 'at_' . bin2hex(random_bytes(16)); }
function merchant_by_key(string $k): ?array { if ($k === '') return null; $s = db()->prepare('SELECT * FROM merchants WHERE api_key=?'); $s->execute([$k]); return $s->fetch() ?: null; }
function ensure_merchant(array $from): array {
    $id = (int)$from['id'];
    if ($m = merchant($id)) return $m;
    $name = trim(($from['first_name'] ?? '') . ' ' . ($from['last_name'] ?? '')) ?: ($from['username'] ?? "kassa$id");
    db()->prepare('INSERT INTO merchants(id,name,username,api_key,trial_until,created) VALUES(?,?,?,?,?,?)')
        ->execute([$id, $name, $from['username'] ?? '', new_key(), now() + trial_days() * 86400, now()]);
    return merchant($id);
}
function active_until(array $m): int { return max((int)$m['trial_until'], (int)$m['sub_until']); }
function is_active(array $m): bool { return !$m['blocked'] && ((int)$m['id'] === admin_id() || now() < active_until($m)); }
function save_state(int $id, string $state, array $data = []): void { db()->prepare('UPDATE merchants SET state=?, sdata=? WHERE id=?')->execute([$state, json_encode($data), $id]); }
function valid_card(string $c): bool { return (bool)preg_match('/^\d{16}$/', preg_replace('/\D/', '', $c)); }
function card_fmt(string $c): string { $d = preg_replace('/\D/', '', $c); return trim(chunk_split($d, 4, ' ')); }

// ---------- Hisob-fakturalar ----------
/** Noyob summali hisob-faktura yaratadi: base + 1..99 so'm (shu kassaning ochiq hisoblari bilan takrorlanmaydi). */
function create_invoice(int $mid, int $base, int $ttl = 300, string $kind = 'pay', string $ref = '', string $note = '') {
    if ($base < 1000 || $base > 100000000) return 'summa 1 000 dan 100 000 000 so\'mgacha bo\'lishi kerak';
    $ttl = max(60, min(3600, $ttl));
    $pdo = db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $s = $pdo->prepare("SELECT COUNT(*) FROM invoices WHERE merchant_id=? AND status='pending' AND expires>?"); $s->execute([$mid, now()]);
        if ((int)$s->fetchColumn() >= 200) { $pdo->exec('ROLLBACK'); return 'ochiq hisoblar juda ko\'p'; }
        $s = $pdo->prepare("SELECT amount FROM invoices WHERE merchant_id=? AND status='pending' AND expires>? AND amount BETWEEN ? AND ?");
        $s->execute([$mid, now(), $base + 1, $base + 99]);
        $used = array_flip(array_column($s->fetchAll(), 'amount'));
        $free = array_values(array_filter(range(1, 99), fn($i) => !isset($used[$base + $i])));
        if (!$free) { $pdo->exec('ROLLBACK'); return 'band, 1 daqiqadan keyin urinib ko\'ring'; }
        $amount = $base + $free[random_int(0, count($free) - 1)];
        $pdo->prepare('INSERT INTO invoices(merchant_id,kind,ref,base,amount,created,expires,note) VALUES(?,?,?,?,?,?,?,?)')
            ->execute([$mid, $kind, $ref, $base, $amount, now(), now() + $ttl, $note]);
        $id = (int)$pdo->lastInsertId();
        $pdo->exec('COMMIT');
    } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
    return invoice($id);
}
function invoice(int $id): ?array { $s = db()->prepare('SELECT * FROM invoices WHERE id=?'); $s->execute([$id]); return $s->fetch() ?: null; }
function cancel_invoice(int $id, int $mid): bool {
    $s = db()->prepare("UPDATE invoices SET status='cancelled' WHERE id=? AND merchant_id=? AND status='pending'"); $s->execute([$id, $mid]); return $s->rowCount() > 0;
}
function mark_paid(int $id, string $src): bool {
    $s = db()->prepare("UPDATE invoices SET status='paid', paid_at=?, src=? WHERE id=? AND status IN ('pending','expired')"); $s->execute([now(), $src, $id]);
    if ($s->rowCount() < 1) return false;
    $inv = invoice($id);
    after_paid($inv);
    return true;
}
function after_paid(array $inv): void {
    $mid = (int)$inv['merchant_id'];
    if ($inv['kind'] === 'sub') {                                            // obuna to'lovi: to'lagan kassa muddatini uzaytiramiz
        $pid = (int)$inv['note'];
        if ($p = merchant($pid)) {
            $from = max(now(), active_until($p));
            db()->prepare('UPDATE merchants SET sub_until=?, rem=0 WHERE id=?')->execute([$from + 30 * 86400, $pid]);
            say($pid, "✅ Obuna to'lovi qabul qilindi. Faol: <b>" . date('d.m.Y', $from + 30 * 86400) . "</b> gacha.");
        }
        say($mid, "💳 Obuna to'lovi: #{$inv['id']} · " . uzs((int)$inv['amount']) . " so'm");
        return;
    }
    say($mid, "✅ <b>To'lov qabul qilindi</b> #{$inv['id']}\nSumma: <b>" . uzs((int)$inv['amount']) . " so'm</b>" . ($inv['ref'] !== '' ? "\nBuyurtma: " . esc($inv['ref']) : ''));
    $m = merchant($mid);
    if ($m && $m['webhook_url'] !== '') {
        db()->prepare('INSERT INTO outbox(merchant_id,invoice_id,next_at) VALUES(?,?,?)')->execute([$mid, $inv['id'], now()]);
        deliver_outbox();
    }
}

/** Telegram Business xabaridan kelgan tushumni mos hisob-fakturaga bog'laydi. */
function on_income(int $mid, int $amount): string {
    $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND status='pending' AND expires>? AND amount=? ORDER BY id LIMIT 1");
    $s->execute([$mid, now(), $amount]);
    if ($inv = $s->fetch()) { mark_paid((int)$inv['id'], 'auto'); return 'paid'; }
    // muddati o'tib ketgan, lekin 1 soat ichida kelgan to'lov: qo'lda tasdiq so'raymiz
    $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND status='expired' AND expires>? AND amount=? ORDER BY id DESC LIMIT 1");
    $s->execute([$mid, now() - 3600, $amount]);
    if ($inv = $s->fetch()) {
        say($mid, "⚠️ Muddati o'tgan hisobga to'lov keldi: #{$inv['id']} · <b>" . uzs($amount) . " so'm</b>. Tasdiqlaysizmi?", [[['text' => '✅ Tasdiqlash', 'callback_data' => 'ok:' . $inv['id']]]]);
        return 'late';
    }
    say($mid, "💰 Karta tushumi: <b>" . uzs($amount) . " so'm</b> (hech qaysi hisobga mos kelmadi)");
    return 'unmatched';
}

// ---------- Mijoz saytiga webhook ----------
function webhook_payload(array $inv, array $m): array {
    return ['event' => 'paid', 'id' => (int)$inv['id'], 'order_id' => $inv['ref'], 'amount' => (int)$inv['amount'], 'base' => (int)$inv['base'], 'paid_at' => (int)$inv['paid_at'], 'src' => $inv['src']];
}
function deliver_outbox(): void {
    $s = db()->prepare('SELECT * FROM outbox WHERE done=0 AND next_at<=? ORDER BY id LIMIT 20'); $s->execute([now()]);
    foreach ($s->fetchAll() as $o) {
        $m = merchant((int)$o['merchant_id']); $inv = invoice((int)$o['invoice_id']);
        $ok = false;
        if ($m && $inv && $m['webhook_url'] !== '' && !defined('AT_TEST')) {
            $body = json_encode(webhook_payload($inv, $m), JSON_UNESCAPED_UNICODE);
            $ch = curl_init($m['webhook_url']);
            curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Signature: ' . hash_hmac('sha256', $body, $m['api_key'])]]);
            curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
            $ok = $code >= 200 && $code < 300;
        } elseif (defined('AT_TEST')) { $ok = true; }
        $tries = (int)$o['tries'] + 1;
        $delay = [60, 300, 900, 3600, 10800][min($tries - 1, 4)];
        $done = $ok || $tries >= 6 || !$m || $m['webhook_url'] === '' ? 1 : 0;
        db()->prepare('UPDATE outbox SET tries=?, done=?, next_at=? WHERE id=?')->execute([$tries, $done, now() + $delay, $o['id']]);
    }
}
function expire_invoices(): int { $s = db()->prepare("UPDATE invoices SET status='expired' WHERE status='pending' AND expires<=?"); $s->execute([now()]); return $s->rowCount(); }
