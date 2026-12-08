<?php
define('AT_TEST', 1);
putenv('AT_DB=:memory:');
$GLOBALS['AT_CFG'] = ['admin' => 1, 'token' => 'x'];
require __DIR__ . '/../inc/lib.php';
$fail = 0; $n = 0;
function t(string $name, $cond) { global $fail, $n; $n++; if (!$cond) { $fail++; echo "FAIL: $name\n"; } }

// parse
t('parse humo', parse_payment("To'ldirish ➕ 30 045,00 UZS") == ['amount' => 30045, 'income' => true]);
t('parse dot', parse_payment('➕ 1.030.045,00 UZS')['amount'] === 1030045);
t('parse en', parse_payment('Kirim 30,045.00 UZS')['amount'] === 30045);
t('parse plain', parse_payment('Popolnenie ➕ 5000 UZS')['amount'] === 5000);
t('parse expense', parse_payment('To\'lov ➖ 30 045,00 UZS')['income'] === false);
t('parse none', parse_payment('Salom') === null);

// merchants + trial
$m = ensure_merchant(['id' => 5, 'first_name' => 'Ali']);
t('trial active', is_active($m));
$GLOBALS['AT_NOW'] = now() + 8 * 86400;
t('trial expired', !is_active(merchant(5)));
unset($GLOBALS['AT_NOW']);

// invoices
$i = create_invoice(5, 30000);
t('unique amount', is_array($i) && $i['amount'] > 30000 && $i['amount'] <= 30099);
$seen = [];
for ($k = 0; $k < 99; $k++) { $x = create_invoice(5, 30000); if (is_array($x)) $seen[$x['amount']] = 1; }
t('all unique, max 99 total', count($seen) === 98 && is_string(create_invoice(5, 30000)));
t('bad amount', is_string(create_invoice(5, 10)));

// match
db()->exec("UPDATE invoices SET status='cancelled'"); // tozalash
$a = create_invoice(5, 50000, 300, 'pay', 'ORD1'); $b = create_invoice(5, 50000);
t('match paid', on_income(5, (int)$a['amount']) === 'paid' && invoice($a['id'])['status'] === 'paid');
t('other pending', invoice($b['id'])['status'] === 'pending');
t('no double pay', on_income(5, (int)$a['amount']) === 'unmatched');
t('wrong amount', on_income(5, 12345) === 'unmatched');
// boshqa kassa chalkashmaydi
ensure_merchant(['id' => 6, 'first_name' => 'Vali']);
$c = create_invoice(6, 50000);
t('isolation', on_income(5, (int)$c['amount']) === 'unmatched' && invoice($c['id'])['status'] === 'pending');
// expiry + late
$d = create_invoice(5, 70000, 60);
$GLOBALS['AT_NOW'] = now() + 120; expire_invoices();
t('expired', invoice($d['id'])['status'] === 'expired');
t('late confirm', on_income(5, (int)$d['amount']) === 'late');
t('manual ok', mark_paid((int)$d['id'], 'manual') && invoice($d['id'])['status'] === 'paid');
unset($GLOBALS['AT_NOW']);
// cancel
$e = create_invoice(5, 20000);
t('cancel', cancel_invoice((int)$e['id'], 5) && !cancel_invoice((int)$e['id'], 5));
t('cancel foreign', !cancel_invoice((int)$c['id'], 5));
// subscription
$GLOBALS['AT_NOW'] = now() + 8 * 86400;
$s = create_invoice(1, price(), 300, 'sub', '', '5');
on_income(1, (int)$s['amount']);
t('sub extends', is_active(merchant(5)) && merchant(5)['sub_until'] > now());
echo $fail ? "$fail/$n FAILED\n" : "OK $n tests\n";
exit($fail ? 1 : 0);
