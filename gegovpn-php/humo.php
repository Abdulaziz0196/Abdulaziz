<?php
// Humo avtomatik to'lov: tekshiruvchi dastur POST {"amount": 30045} yuboradi, sarlavha x-secret: <webhook_secret>
require_once __DIR__ . '/inc/bot.php';
$sec = (string)cfg('webhook_secret');
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || $sec === '' || !hash_equals($sec, (string)($_SERVER['HTTP_X_SECRET'] ?? ''))) { json_out(403, ['error' => 'forbidden']); exit; }
$amount = (int)round((float)(json_decode(file_get_contents('php://input') ?: '', true)['amount'] ?? 0));
if ($amount <= 0) { json_out(400, ['error' => 'amount']); exit; }
$r = core()->matchHumo($amount);
if ($r) tg('sendMessage', ['chat_id' => $r['inv']['user_id'], 'parse_mode' => 'HTML', 'text' => L::t(user_lang(core()->user((int)$r['inv']['user_id']) ?: []), 'pay_ok', rub($r['kop']))]);
json_out(200, ['matched' => (bool)$r]);
