<?php
// AvtoTolov: ichki chaqiruv (faqat CLI). Userbot xizmati to'lov xabarini shu yerga beradi: php internal.php USER_ID CHAT_ID MSG_ID < matn
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/inc/lib.php';
[, $uid, $chat, $mid, $bot] = array_pad($argv, 5, '');
$text = (string)stream_get_contents(STDIN);
$u = user((int)$uid);
if (!$u || !is_active($u) || !$u['ub_on']) exit(0);
$ins = db()->prepare('INSERT OR IGNORE INTO seen2(uid,chat_id,msg_id) VALUES(?,?,?)'); $ins->execute([(int)$uid, (int)$chat, (int)$mid]);
if ($ins->rowCount() < 1) exit(0);
$p = parse_payment($text);
logl("ub user=$uid amount=" . ($p['amount'] ?? '-') . ' income=' . (int)($p['income'] ?? 0));
if ($p && $p['income']) on_income((int)$uid, $p['amount'], stripos((string)$bot, 'humo') !== false ? 'humo' : 'uzcard');
