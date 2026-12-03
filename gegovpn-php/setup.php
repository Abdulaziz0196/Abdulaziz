<?php
// Bir marta oching: https://SAYT/setup.php?key=BOT_TOKEN_OXIRGI_8_BELGISI
// Telegram webhook, menyu tugmasi va buyruqlarni o'rnatadi, sozlamalarni tekshiradi.
require_once __DIR__ . '/inc/app.php';
header('Content-Type: text/html; charset=utf-8');
$tok = (string)cfg('bot_token');
if (strlen($tok) < 20 || !hash_equals(substr($tok, -8), (string)($_GET['key'] ?? ''))) {
    http_response_code(403);
    exit('<h3>Kalit noto\'g\'ri.</h3><p>Manzil oxiriga <code>?key=</code> va bot tokenining <b>oxirgi 8 belgisini</b> yozing.</p>');
}
$ok = function ($b) { return $b ? '✅' : '❌'; };
$rows = [];
$rows[] = [$ok(version_compare(PHP_VERSION, '7.4', '>=')), 'PHP ' . PHP_VERSION];
$rows[] = [$ok(extension_loaded('pdo_sqlite')), 'pdo_sqlite'];
$rows[] = [$ok(extension_loaded('curl')), 'curl'];
try { core()->stats(); $rows[] = ['✅', 'Baza: data/' . basename(cfg('db_path'))]; } catch (Throwable $e) { $rows[] = ['❌', 'Baza: ' . esc($e->getMessage())]; }
$me = tg('getMe');
$rows[] = [$ok(!empty($me['ok'])), 'Bot token' . (!empty($me['ok']) ? ': @' . esc($me['result']['username']) : ' noto\'g\'ri')];
if (!empty($me['ok'])) {
    $u = cfg('public_url');
    $r = tg('setWebhook', ['url' => "$u/webhook.php", 'secret_token' => tg_secret(), 'allowed_updates' => ['message', 'callback_query'], 'drop_pending_updates' => false]);
    $rows[] = [$ok(!empty($r['ok'])), 'Webhook: ' . esc("$u/webhook.php") . (empty($r['ok']) ? ' — ' . esc($r['description'] ?? '') : '')];
    tg('setMyCommands', ['commands' => [['command' => 'start', 'description' => '🏠 Bosh menyu'], ['command' => 'promo', 'description' => '🎟 Promokod kiritish']]]);
    $r = tg('setChatMenuButton', ['menu_button' => ['type' => 'web_app', 'text' => 'GegoVPN', 'web_app' => ['url' => webapp_url()]]]);
    $rows[] = [$ok(!empty($r['ok'])), 'Chat pastidagi «GegoVPN» tugmasi'];
    tg('setMyShortDescription', ['short_description' => 'Tez, xavfsiz va reklamasiz VPN. 3 kun bepul 🎁']);
    tg('setMyDescription', ['description' => "GegoVPN — tez, xavfsiz va reklamasiz VPN.\n\n🎁 3 kun bepul\n💎 75 ₽/oy dan\n🌍 Bir nechta davlat bitta kalitda\n\nBoshlash uchun «Start» ni bosing 👇"]);
    $info = tg('getWebhookInfo');
    if (!empty($info['result']['last_error_message'])) $rows[] = ['⚠️', 'Oxirgi xato: ' . esc($info['result']['last_error_message'])];
}
$rows[] = [$ok(cfg('admin_ids') && cfg('admin_ids')[0] !== 123456789), 'Admin ID: ' . esc(implode(', ', cfg('admin_ids')))];
$rows[] = [cfg('marzban_url') ? '✅' : '⚠️', cfg('marzban_url') ? 'Marzban: ' . esc(cfg('marzban_url')) : 'Marzban hali ulanmagan — kalit berilmaydi (beta)'];
echo '<meta name="viewport" content="width=device-width"><body style="font:16px system-ui;background:#06030D;color:#eee;padding:20px"><h2>GegoVPN o\'rnatish</h2><table cellpadding="6">';
foreach ($rows as $r) echo "<tr><td>{$r[0]}</td><td>{$r[1]}</td></tr>";
echo '</table><p>Hammasi ✅ bo\'lsa — Telegramda botga <b>/start</b> yozing.</p>';
