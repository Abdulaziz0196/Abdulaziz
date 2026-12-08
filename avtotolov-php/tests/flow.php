<?php
define('AT_TEST', 1);
putenv('AT_DB=:memory:');
$GLOBALS['AT_CFG'] = ['admin' => 1, 'token' => 'x', 'public' => 'https://x.test/avtotolov'];
require __DIR__ . '/../inc/lib.php'; require __DIR__ . '/../inc/bot.php';
$fail = 0; function t($n, $c) { global $fail; if (!$c) { $fail++; echo "FAIL: $n\n"; } }
function texts(): string { return implode("\n", array_map(fn($s) => $s[1]['text'] ?? '', $GLOBALS['sent'] ?? [])); }
$U = ['id' => 77, 'first_name' => 'Ali'];
handle_message(['from' => $U, 'text' => '/start']);                       t('start menu', str_contains(texts(), 'AvtoTolov'));
handle_callback(['id' => 'c', 'from' => $U, 'data' => 'set:card']);
handle_message(['from' => $U, 'text' => '123']);                          t('bad card', str_contains(texts(), '16 raqam'));
handle_message(['from' => $U, 'text' => '9860 1234 5678 9012']);          t('card saved', merchant(77)['card'] === '9860123456789012');
handle_business_connection(['id' => 'BC1', 'is_enabled' => true, 'user' => $U]); t('biz on', merchant(77)['biz_on'] == 1);
handle_callback(['id' => 'c', 'from' => $U, 'data' => 'new']);
$GLOBALS['sent'] = [];
handle_message(['from' => $U, 'text' => '25000']);
$inv = db()->query('SELECT * FROM invoices')->fetch();                    t('invoice made', $inv && $inv['amount'] > 25000);
t('invoice shows card', str_contains(texts(), '9860 1234 5678 9012'));
$mk = fn($from, $text, $id) => ['business_connection_id' => 'BC1', 'chat' => ['id' => 555], 'message_id' => $id, 'from' => $from, 'text' => $text];
$bot = ['id' => 555, 'is_bot' => true, 'username' => 'HUMOcardbot'];
// odam soxta xabar yozsa: o'tmaydi
handle_business_message($mk(['id' => 555, 'is_bot' => false], "To'ldirish ➕ " . $inv['amount'] . ',00 UZS', 1));
t('human forgery ignored', invoice($inv['id'])['status'] === 'pending');
handle_business_message($mk($bot, "To'ldirish ➕ " . number_format($inv['amount'], 0, '', ' ') . ',00 UZS', 2));
t('bot message pays', invoice($inv['id'])['status'] === 'paid');
handle_business_message($mk($bot, "To'ldirish ➕ " . $inv['amount'] . ',00 UZS', 2));  // takror (edit)
t('no crash on dup', true);
// API: merchant kaliti orqali
$_SERVER['HTTP_X_API_KEY'] = merchant(77)['api_key'];
t('key lookup', merchant_by_key(merchant(77)['api_key'])['id'] == 77);
// admin buyruqlari faqat adminga
handle_message(['from' => ['id' => 77, 'first_name' => 'Ali'], 'text' => '/narx 1']); t('non-admin cmd ignored', price() === 10000);
handle_message(['from' => ['id' => 1, 'first_name' => 'Boss'], 'text' => '/narx 15000']); t('admin cmd', price() === 15000);
// noma'lum business ulanish: Telegramdan so'rab ro'yxatga olish (testda tg() stub)
// admin panel
$A = ['id' => 1, 'first_name' => 'Boss'];
$GLOBALS['sent'] = [];
handle_callback(['id' => 'c', 'from' => $A, 'data' => 'adm']);         t('admin home', str_contains(texts(), 'Admin panel'));
handle_callback(['id' => 'c', 'from' => $U, 'data' => 'adm']);         t('non-admin blocked', substr_count(texts(), 'Admin panel') === 1);
handle_callback(['id' => 'c', 'from' => $A, 'data' => 'adm:l:0']);     t('admin list', str_contains(texts(), 'Kassalar'));
handle_callback(['id' => 'c', 'from' => $A, 'data' => 'adm:g:77:30']); t('grant', merchant(77)['sub_until'] > now() + 29 * 86400);
handle_callback(['id' => 'c', 'from' => $A, 'data' => 'adm:b:77']);    t('block', merchant(77)['blocked'] == 1 && !is_active(merchant(77)));
handle_callback(['id' => 'c', 'from' => $A, 'data' => 'adm:find']); handle_message(['from' => $A, 'text' => '77']); t('find', str_contains(texts(), 'Ali'));
handle_callback(['id' => 'c', 'from' => $A, 'data' => 'adm:price']); handle_message(['from' => $A, 'text' => '12000']); t('price', price() === 12000);
// notify yo'li (API kodi bilan bir xil mantiq)
db()->exec("UPDATE merchants SET blocked=0 WHERE id=77"); db()->exec("UPDATE merchants SET sub_until=".(now()+86400*30)." WHERE id=77");
$n = create_invoice(77, 40000); $txt = "To'ldirish ➕ " . number_format($n['amount'], 0, '', ' ') . ",00 UZS";
$pp = parse_payment($txt); t('notify parse', $pp && $pp['income'] && on_income(77, $pp['amount']) === 'paid');
echo $fail ? "$fail FAILED\n" : "flow OK\n"; exit($fail ? 1 : 0);
