<?php
// Bir marta brauzerda oching: https://SAYTINGIZ/setup.php
// Sayt manzilini o'zi aniqlaydi, Telegram webhook, menyu tugmasi va buyruqlarni o'rnatadi.
require_once __DIR__ . '/inc/app.php';
header('Content-Type: text/html; charset=utf-8');
$rows = [];
$ok = function ($b) { return $b ? '✅' : '❌'; };
$rows[] = [$ok(version_compare(PHP_VERSION, '7.4', '>=')), 'PHP ' . PHP_VERSION . (version_compare(PHP_VERSION, '7.4', '>=') ? '' : ' — hosting panelida PHP 7.4 yoki yangisini tanlang')];
$rows[] = [$ok(extension_loaded('pdo_sqlite')), 'pdo_sqlite' . (extension_loaded('pdo_sqlite') ? '' : ' — panelda "Select PHP Version → Extensions" dan pdo_sqlite ni yoqing')];
$rows[] = [$ok(extension_loaded('curl')), 'curl'];
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' || ($_SERVER['SERVER_PORT'] ?? '') == 443;
$dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
$url = 'https://' . preg_replace('/[^A-Za-z0-9.\-:]/', '', $_SERVER['HTTP_HOST'] ?? '') . $dir;
try {
    core()->stats();
    $rows[] = ['✅', 'Baza tayyor'];
    if ((string)cfg('public_url') === '' && !core()->get('public_url')) core()->set('public_url', $url); // faqat birinchi marta
} catch (Throwable $e) { $rows[] = ['❌', 'Baza: ' . esc($e->getMessage()) . ' — data/ papkasiga yozish ruxsati (755) bormi?']; }
$rows[] = [$https ? '✅' : '⚠️', 'Sayt manzili: ' . esc(public_url()) . ($https ? '' : ' — SSL (https) yoqilganiga ishonch hosil qiling')];
$me = tg('getMe');
$rows[] = [$ok(!empty($me['ok'])), 'Bot' . (!empty($me['ok']) ? ': @' . esc($me['result']['username']) : " — token noto'g'ri (inc/config.php)")];
if (!empty($me['ok'])) {
    $r = tg('setWebhook', ['url' => rtrim((string)(cfg('webhook_url') ?: public_url()), '/') . '/webhook.php', 'secret_token' => tg_secret(), 'allowed_updates' => ['message', 'callback_query', 'pre_checkout_query'], 'max_connections' => 20]);
    $rows[] = [$ok(!empty($r['ok'])), 'Webhook ulandi' . (empty($r['ok']) ? ': ' . esc($r['description'] ?? '') : '')];
    tg('setMyCommands', ['commands' => [['command' => 'start', 'description' => '🏠 Bosh menyu'], ['command' => 'promo', 'description' => '🎟 Promokod'], ['command' => 'help', 'description' => '💬 Adminga yozish']]]);
    foreach (cfg('admin_ids') as $aid) tg('setMyCommands', ['scope' => ['type' => 'chat', 'chat_id' => $aid], 'commands' => [['command' => 'start', 'description' => '🏠 Bosh menyu'], ['command' => 'admin', 'description' => '🛠 Admin panel'], ['command' => 'promo', 'description' => '🎟 Promokod'], ['command' => 'help', 'description' => '💬 Adminga yozish']]]);
    $r = tg('setChatMenuButton', ['menu_button' => ['type' => 'web_app', 'text' => 'GegoVPN', 'web_app' => ['url' => webapp_url()]]]);
    $rows[] = [$ok(!empty($r['ok'])), 'Chat pastidagi «GegoVPN» tugmasi'];
    tg('setMyShortDescription', ['short_description' => 'Tez, xavfsiz va reklamasiz VPN. bepul sinov 🎁']);
    tg('setMyDescription', ['description' => "GegoVPN — tez, xavfsiz va reklamasiz VPN.\n\n🎁 Bepul sinov\n💎 75 ₽/oy dan\n🌍 Bir nechta davlat bitta kalitda\n\nBoshlash uchun «Start» ni bosing 👇"]);
    sleep(1);
    $info = tg('getWebhookInfo');
    if (!empty($info['result']['last_error_message'])) $rows[] = ['⚠️', 'Telegram xabari: ' . esc($info['result']['last_error_message']) . ' (yangi bo\'lsa — /start yozib, sahifani yangilang)'];
}
if (cfg('marzban_url')) {
    $ch = curl_init(rtrim(cfg('marzban_url'), '/') . '/api/admin/token');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_POSTFIELDS => http_build_query(['username' => cfg('marzban_user'), 'password' => cfg('marzban_pass')])]);
    $mzr = curl_exec($ch); $mzc = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $mze = curl_error($ch); curl_close($ch);
    if ($mzc === 200) $rows[] = ['✅', 'VPN serveri ulangan va parol to\'g\'ri'];
    elseif ($mzc === 0) $rows[] = ['❌', 'VPN serveriga ulanib bo\'lmadi: ' . esc($mze) . ' — hosting 8000-portga chiqishni yopgan bo\'lishi mumkin. Hosting supportiga: «62.144.33.89:8000 ga chiquvchi ulanishni oching» deng'];
    else $rows[] = ['❌', "VPN serveri javobi: HTTP $mzc (login/parol noto'g'ri?)"];
} else $rows[] = ['⚠️', "VPN serveri (Marzban) hali ulanmagan — kalit berilmaydi, qolgan hammasi ishlaydi"];
$all = !array_filter($rows, function ($r) { return $r[0] === '❌'; });
?><!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><title>GegoVPN o'rnatish</title>
<body style="font:16px/1.5 system-ui;background:#07050E;color:#eee;padding:20px;max-width:640px;margin:auto">
<h2>GegoVPN o'rnatish</h2>
<table cellpadding="7" style="border-collapse:collapse"><?php foreach ($rows as $r) echo "<tr style='border-bottom:1px solid #222'><td>{$r[0]}</td><td>{$r[1]}</td></tr>"; ?></table>
<p style="margin-top:18px;padding:14px;border-radius:12px;background:<?= $all ? '#0f2e22' : '#3a1420' ?>">
<?= $all ? "Tayyor! Telegramda botga <b>/start</b> yozing. Admin panel: botda <b>/admin</b>." : "❌ qatorlarni tuzating va sahifani yangilang." ?></p>
</body>
