<?php
// Umumiy ishga tushirish: sozlamalar, baza, Telegram API yordamchisi.
error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', __DIR__ . '/../data/error.log');
date_default_timezone_set('Asia/Tashkent');
require_once __DIR__ . '/core.php';

function cfg(?string $k = null) {
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/config.php';
        if (is_file(__DIR__ . '/config.local.php')) $c = array_merge($c, require __DIR__ . '/config.local.php'); // testlar uchun
        $c['public_url'] = rtrim($c['public_url'] ?? '', '/');
        $c['admin_ids'] = array_map('intval', $c['admin_ids'] ?? []);
        if (empty($c['db_path'])) $c['db_path'] = __DIR__ . '/../data/db_' . substr(hash('sha256', 'db:' . ($c['bot_token'] ?? '')), 0, 16) . '.sqlite';
    }
    return $k === null ? $c : ($c[$k] ?? null);
}
/** To'lov kartalari: admin paneldan saqlangan qiymat (settings.cards) config.php dan ustun */
function pay_cfg(string $k): string {
    $o = json_decode((string)core()->get('cards', '{}'), true);
    return (string)(is_array($o) && isset($o[$k]) && $o[$k] !== '' ? $o[$k] : cfg($k));
}
function core(): Core {
    if (isset($GLOBALS['CORE'])) return $GLOBALS['CORE']; // testlar uchun
    static $core = null;
    if ($core === null) {
        $mz = new Marzban(cfg());
        $core = new Core(gego_db(cfg('db_path')), $mz, cfg('default_rate') ?: 150);
        $mz->bind($core);
        $core->shortFn = 'public_url';
        $core->ijOn = ijaragaol_key() !== '';
    }
    return $core;
}
// IjaragaOl kaliti: muhit o'zgaruvchisi yoki /etc/gegovpn.env (IJARAGAOL_KEY=...). Kodda va config.php da saqlanmaydi.
function ijaragaol_key(): string {
    static $k = null;
    if ($k !== null) return $k;
    $k = trim((string)getenv('IJARAGAOL_KEY'));
    if ($k === '' && is_readable('/etc/gegovpn.env') && preg_match('/^IJARAGAOL_KEY=(.*)$/m', (string)file_get_contents('/etc/gegovpn.env'), $m)) $k = trim($m[1], " \t\r\"'");
    return $k;
}
function is_admin($id): bool { return in_array((int)$id, cfg('admin_ids'), true); }
// Sayt manzili: config.php da bo'sh bo'lsa, setup.php ochilganda o'zi aniqlab saqlaydi
function public_url(): string {
    $u = (string)($GLOBALS['PUBLIC_URL'] ?? cfg('public_url')); // PUBLIC_URL — testlar uchun
    if ($u === '' || strpos($u, 'sizningdomen') !== false) $u = (string)core()->get('public_url', '');
    return rtrim($u, '/');
}
function webapp_url(): string {
    if (!public_url()) return '';
    $v = substr(md5_file(__DIR__ . '/../index.html') ?: '0', 0, 8);
    // boot_url: kichik go.html sahifasi — Rossiya yoki zaxira (Cloudflare) manzilidan qaysi biri ochilsa, o'shani tanlaydi
    $boot = rtrim((string)cfg('boot_url'), '/');
    if ($boot !== '' && alt_url()) return $boot . '/go.html?v=' . $v . '&a=' . rawurlencode(public_url()) . '&b=' . rawurlencode(alt_url());
    return public_url() . '/?v=' . $v;
}
function admin_url(?string $base = null): string { $b = $base ?? public_url(); return $b ? $b . '/admin.html' : ''; }
// Zaxira manzil (Cloudflare): boshqa VPN yoqilganda Rossiya manzili ochilmasa, shu orqali ochiladi
function alt_url(): string {
    $a = rtrim((string)(cfg('alt_url') ?: cfg('webhook_url')), '/');
    return ($a !== '' && $a !== public_url()) ? $a : '';
}
function xabarchi_url(): string { $u = cfg('xabarchi_url'); return $u === null ? 'https://tashlanov.uz/xabarchi/' : (string)$u; } // '' = tugmani o'chirish
function apk_url(): string { return (string)(cfg('apk_url') ?: 'https://github.com/Abdulaziz0196/Abdulaziz/releases/download/gegovpn-latest/GegoVPN-arm64.apk'); }
function apk_mirror_url(): string { return public_url() ? public_url() . '/dl/GegoVPN.apk' : apk_url(); }
function alt_webapp_url(): string { return alt_url() ? alt_url() . '/?v=' . substr(md5_file(__DIR__ . '/../index.html') ?: '0', 0, 8) : ''; }
// Telegram webhook siri: tokendan olinadi (tashqaridan topib bo'lmaydi)
function tg_secret(): string { return substr(hash('sha256', 'secret:' . cfg('bot_token')), 0, 48); }

// ---- Telegram Bot API
$GLOBALS['TG_HOOK'] = null; // testlarda so'rovlarni ushlab qolish uchun
function tg(string $method, array $p = []) {
    if (is_callable($GLOBALS['TG_HOOK'] ?? null)) { $res = null; $j = ($GLOBALS['TG_HOOK'])($method, $p); }   // testlar uchun
    else {
    $multipart = false;
    foreach ($p as $k => $v) {
        if ($v instanceof CURLFile) $multipart = true;
        elseif (is_array($v) || is_object($v)) $p[$k] = json_encode($v, JSON_UNESCAPED_UNICODE);
    }
    $ch = curl_init((cfg('tg_api') ?: 'https://api.telegram.org') . '/bot' . cfg('bot_token') . '/' . $method);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25,
        CURLOPT_POSTFIELDS => $multipart ? $p : http_build_query($p)]);
    $res = curl_exec($ch); curl_close($ch);
    $j = $res ? json_decode($res, true) : null;
    }
    if (!$j || empty($j['ok'])) {
        $desc = $j['description'] ?? '';
        // mijoz botni bloklagan bo'lsa — belgilab qo'yamiz (statistika va xabar tarqatish uchun)
        if (isset($p['chat_id']) && preg_match('/blocked by the user|user is deactivated|chat not found/i', $desc)) { try { core()->markBotBlocked((int)$p['chat_id']); } catch (Throwable $e) {} }
        else error_log("tg $method: " . ($res ?: 'tarmoq xatosi'));
        return ['ok' => false, 'description' => $desc, 'error_code' => $j['error_code'] ?? 0];
    }
    return $j;
}

// Inline klaviatura quruvchi: kb()->btn('Matn','data')->url('..','https://')->row()->get()
final class KB {
    private $rows = [[]];
    private function add(array $b): self { $this->rows[count($this->rows) - 1][] = $b; return $this; }
    function btn(string $t, string $data): self { return $this->add(['text' => $t, 'callback_data' => $data]); }
    function url(string $t, string $url): self { return $this->add(['text' => $t, 'url' => $url]); }
    function app(string $t, string $url): self { return $this->add(['text' => $t, 'web_app' => ['url' => $url]]); }
    function row(): self { if ($this->rows[count($this->rows) - 1]) $this->rows[] = []; return $this; }
    function get(): array { return ['inline_keyboard' => array_values(array_filter($this->rows))]; }
}
function kb(): KB { return new KB(); }

// Mini App initData tekshiruvi (Telegram imzosi)
function verify_init_data(string $initData, string $botToken, int $maxAge = 86400, ?int $now = null) {
    if ($initData === '' || $botToken === '') return null;
    parse_str($initData, $p);
    if (empty($p['hash'])) return null;
    $hash = $p['hash']; unset($p['hash']);
    ksort($p, SORT_STRING);
    $check = implode("\n", array_map(function ($k, $v) { return "$k=$v"; }, array_keys($p), $p));
    $secret = hash_hmac('sha256', $botToken, 'WebAppData', true);
    if (!hash_equals(hash_hmac('sha256', $check, $secret), (string)$hash)) return null;
    if (($now ?? time()) - (int)($p['auth_date'] ?? 0) > $maxAge) return null;
    $u = json_decode($p['user'] ?? '', true);
    return ($u && !empty($u['id'])) ? ['id' => (int)$u['id'], 'username' => $u['username'] ?? null, 'first_name' => $u['first_name'] ?? null, 'start' => $p['start_param'] ?? ''] : null;
}

function json_out(int $code, $data): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
}
// Javobni brauzerga yuborib, ishni fonda davom ettirish (xabar tarqatish uchun)
function finish_request(): void {
    ignore_user_abort(true); @set_time_limit(0);
    if (function_exists('fastcgi_finish_request')) { fastcgi_finish_request(); return; }
    if (function_exists('litespeed_finish_request')) { litespeed_finish_request(); return; }
    @ob_end_flush(); flush();
}

// ---- formatlash
function esc($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_HTML5, 'UTF-8'); }
function rub(int $kop): string { return ($kop % 100 ? number_format($kop / 100, 2, '.', '') : (string)intdiv($kop, 100)) . ' ₽'; }
function uzs($n): string { return number_format((float)round($n), 0, '', ' ') . " so'm"; }
function dmy(int $ts): string { return date('d.m.Y', $ts); }
function dmyhm(int $ts): string { return date('d.m.Y H:i', $ts); }

/** Do'st sinov olgan/to'lagan va (kanal ulangan bo'lsa) kanalga a'zo bo'lgan bo'lsa — taklif qilganga bir martalik bonus. */
function ref_join_check(int $id): void {
    $c = core(); $u = $c->user($id);
    if (!$u || !$u['ref_by'] || $u['ref_join_paid'] || !($u['trial_used'] || $u['paid_once'])) return;
    $ch = trim((string)cfg('channel'));
    if ($ch !== '') {
        $r = tg('getChatMember', ['chat_id' => $ch, 'user_id' => $id]);
        if (!in_array($r['result']['status'] ?? '', ['member', 'administrator', 'creator'], true)) return;
    }
    $to = $c->refJoinPay($id);
    if ($to) { $ru = $c->user($to); tg('sendMessage', ['chat_id' => $to, 'parse_mode' => 'HTML', 'text' => L::t(user_lang($ru ?: []), 'ref_join', L::money(Price::kop(Price::$refJoin)))]); }
}
