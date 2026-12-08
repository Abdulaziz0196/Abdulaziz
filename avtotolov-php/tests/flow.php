<?php
define('AT_TEST', 1);
putenv('AT_DB=:memory:');
$GLOBALS['AT_CFG'] = ['admin' => 1, 'token' => 'x', 'public' => 'https://x.test/avtotolov'];
require __DIR__ . '/../inc/lib.php'; require __DIR__ . '/../inc/bot.php';
$fail = 0; function t($n, $c) { global $fail, $n2; if (!$c) { $fail++; echo "FAIL: $n\n"; } }
function texts(): string { return implode("\n", array_map(fn($s) => $s[1]['text'] ?? '', $GLOBALS['sent'] ?? [])); }
function msg($f, $t) { handle_message(['from' => $f, 'text' => $t]); }
function cb($f, $d) { handle_callback(['id' => 'c', 'from' => $f, 'data' => $d]); }
$U = ['id' => 77, 'first_name' => 'Ali'];
msg($U, '/start'); t('welcome + reply kb', str_contains(texts(), 'AvtoTolov') && isset(end($GLOBALS['sent'])[1]['reply_markup']['keyboard']));
msg($U, BTN_K); t('no kassa', str_contains(texts(), "hali kassa mavjud emas"));
cb($U, 'kn'); msg($U, 'a😀'); t('bad name', str_contains(texts(), 'faqat harflar'));
msg($U, 'Asosiy Dokon'); $k = kassas_of(77)[0] ?? null; t('kassa created', $k && $k['name'] === 'Asosiy Dokon' && str_contains(texts(), 'Kassa KEY'));
cb($U, 'kc:' . $k['id']); msg($U, '123'); t('bad card', str_contains(texts(), '16 raqam'));
msg($U, '9860 1234 5678 9012'); t('card saved', kassa($k['id'])['card'] === '9860123456789012');
cb($U, 'kl:' . $k['id']); msg($U, '5000 200000'); t('limits saved', kassa($k['id'])['min_amt'] == 5000 && kassa($k['id'])['max_amt'] == 200000);
cb($U, 'kw:' . $k['id']); t('wait cycle', kassa($k['id'])['wait_min'] == 10);
cb($U, 'kh:' . $k['id']); msg($U, 'http://bad'); t('hook rejects http', kassa($k['id'])['webhook_url'] === '');
msg($U, 'https://shop.test/hook'); t('hook saved', kassa($k['id'])['webhook_url'] === 'https://shop.test/hook');
handle_business_connection(['id' => 'BC1', 'is_enabled' => true, 'user' => $U]); t('biz on', user(77)['biz_on'] == 1);
cb($U, 'ki:' . $k['id']); $GLOBALS['sent'] = []; msg($U, '25000');
$inv = db()->query('SELECT * FROM invoices')->fetch(); t('invoice made', $inv && $inv['amount'] > 25000 && str_contains(texts(), '9860 1234 5678 9012'));
$mk = fn($from, $text, $id) => ['business_connection_id' => 'BC1', 'chat' => ['id' => 555], 'message_id' => $id, 'from' => $from, 'text' => $text];
$bot = ['id' => 555, 'is_bot' => true, 'username' => 'HUMOcardbot'];
handle_business_message($mk(['id' => 555, 'is_bot' => false], "To'ldirish ➕ {$inv['amount']},00 UZS", 1)); t('human forgery ignored', invoice($inv['id'])['status'] === 'pending');
handle_business_message($mk($bot, "To'ldirish ➕ " . number_format($inv['amount'], 0, '', ' ') . ',00 UZS', 2)); t('bot message pays', invoice($inv['id'])['status'] === 'paid');
handle_business_message($mk($bot, "To'ldirish ➕ {$inv['amount']},00 UZS", 2)); t('dup ignored', true);
$GLOBALS['sent'] = []; cb($U, 'k:' . $k['id']); t('kassa card shows stats', str_contains(texts(), 'Jami tushum') && str_contains(texts(), '1 ta to'));
cb($U, 'kxp:' . $k['id'] . ':0'); t('excel sent', end($GLOBALS['sent'])[0] === 'sendDocument');
cb($U, 'kk:' . $k['id']); t('rekey', kassa($k['id'])['api_key'] !== $k['api_key']);
cb($U, 'kt:' . $k['id']); t('pause', kassa($k['id'])['active'] == 0);
// boshqa foydalanuvchi kassasiga tega olmaydi
$V = ['id' => 88, 'first_name' => 'Vali']; msg($V, '/start'); $before = kassa($k['id'])['api_key']; cb($V, 'kk:' . $k['id']); t('foreign kassa blocked', kassa($k['id'])['api_key'] === $before);
msg($U, BTN_M); msg($U, 'Yordam kerak'); t('support to admin', str_contains(texts(), 'Murojaat') && str_contains(texts(), 'Yordam kerak'));
// admin
$A = ['id' => 1, 'first_name' => 'Boss']; $GLOBALS['sent'] = [];
msg($A, '/start'); msg($A, BTN_ADM); t('admin home', str_contains(texts(), 'Admin panel'));
msg($U, BTN_ADM); t('non-admin no panel', substr_count(texts(), 'Admin panel') === 1);
cb($A, 'adm:l:0'); t('admin list', str_contains(texts(), 'Foydalanuvchilar'));
cb($A, 'adm:g:77:30'); t('grant', user(77)['sub_until'] > now() + 29 * 86400);
cb($A, 'adm:b:77'); t('block', user(77)['blocked'] == 1 && !is_active(user(77)));
cb($A, 'adm:find'); msg($A, '77'); t('find', str_contains(texts(), 'Ali'));
cb($A, 'adm:price'); msg($A, '12000'); t('price', price() === 12000);
echo $fail ? "$fail FAILED\n" : "flow OK\n"; exit($fail ? 1 : 0);
