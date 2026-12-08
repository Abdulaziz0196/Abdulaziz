<?php
define('AT_TEST', 1);
putenv('AT_DB=:memory:');
$GLOBALS['AT_CFG'] = ['admin' => 1, 'token' => 'x'];
require __DIR__ . '/../inc/lib.php';
$fail = 0; $n = 0;
function t(string $name, $cond) { global $fail, $n; $n++; if (!$cond) { $fail++; echo "FAIL: $name\n"; } }

t('parse humo', parse_payment("To'ldirish ➕ 30 045,00 UZS") == ['amount' => 30045, 'income' => true]);
t('parse dot', parse_payment('➕ 1.030.045,00 UZS')['amount'] === 1030045);
t('parse en', parse_payment('Kirim 30,045.00 UZS')['amount'] === 30045);
t('parse plain', parse_payment('Popolnenie ➕ 5000 UZS')['amount'] === 5000);
t('parse expense', parse_payment('To\'lov ➖ 30 045,00 UZS')['income'] === false);
t('parse none', parse_payment('Salom') === null);

$u = ensure_user(['id' => 5, 'first_name' => 'Ali']);
t('trial active', is_active($u));
$k = create_kassa(5, 'Dokon 1'); $k2 = create_kassa(5, 'Dokon 2');
t('kassa created', is_array($k) && $k['id'] != $k2['id']);
t('bad kassa name', is_string(create_kassa(5, 'a😀')) && is_string(create_kassa(5, 'x')));
for ($i = 3; $i <= MAX_KASSAS; $i++) create_kassa(5, "K$i");
t('kassa limit', is_string(create_kassa(5, 'Ortiqcha')));
$GLOBALS['AT_NOW'] = now() + 8 * 86400; t('trial expired', !is_active(user(5)) && !kassa_usable($k)); unset($GLOBALS['AT_NOW']);
t('kassa pause', (db()->exec('UPDATE kassas SET active=0 WHERE id=' . $k2['id']) || true) && !kassa_usable(kassa($k2['id'])));
db()->exec('UPDATE kassas SET active=1');

$i = create_invoice($k['id'], 30000);
t('unique amount', is_array($i) && $i['amount'] > 30000 && $i['amount'] <= 30099);
t('ttl default', $i['expires'] - $i['created'] === 300);
// bir egasining ikki kassasi: summalar to'qnashmaydi (hammasi 99 ta joy bor)
$seen = [$i['amount'] => 1];
for ($j = 0; $j < 120; $j++) { $x = create_invoice($j % 2 ? $k['id'] : $k2['id'], 30000); if (is_array($x)) $seen[$x['amount']] = 1; }
t('owner-wide unique', count($seen) === 99 && is_string(create_invoice($k['id'], 30000)));
t('bad amount', is_string(create_invoice($k['id'], 10)));
db()->exec("UPDATE invoices SET status='cancelled'");
db()->exec('UPDATE kassas SET min_amt=5000, max_amt=100000 WHERE id=' . $k['id']);
t('limits', is_string(create_invoice($k['id'], 2000)) && is_string(create_invoice($k['id'], 200000)) && is_array(create_invoice($k['id'], 6000)));
db()->exec("UPDATE invoices SET status='cancelled'");

$a = create_invoice($k['id'], 50000, null, 'pay', 'ORD1'); $b = create_invoice($k2['id'], 50000);
t('match paid', on_income(5, (int)$a['amount']) === 'paid' && invoice($a['id'])['status'] === 'paid');
t('other pending', invoice($b['id'])['status'] === 'pending');
t('match 2nd kassa', on_income(5, (int)$b['amount']) === 'paid');
t('no double pay', on_income(5, (int)$a['amount']) === 'unmatched');
ensure_user(['id' => 6, 'first_name' => 'Vali']); $k6 = create_kassa(6, 'Vali kassa');
$c = create_invoice($k6['id'], 50000);
t('owner isolation', on_income(5, (int)$c['amount']) === 'unmatched' && invoice($c['id'])['status'] === 'pending');
t('cancel foreign', !cancel_invoice((int)$c['id'], 5) && cancel_invoice((int)$c['id'], 6));

$d = create_invoice($k['id'], 70000, 60);
$GLOBALS['AT_NOW'] = now() + 120; expire_invoices();
t('expired', invoice($d['id'])['status'] === 'expired');
t('late confirm', on_income(5, (int)$d['amount']) === 'late');
t('manual ok', mark_paid((int)$d['id'], 'manual') && invoice($d['id'])['status'] === 'paid');
unset($GLOBALS['AT_NOW']);

$st = kassa_stats((int)$k['id']);
t('stats', $st['all'][0] === 2 && $st['today'][0] === 2 && $st['avg'] > 0);
t('csv', substr_count(kassa_csv((int)$k['id'], 0), "\n") >= 3 && str_contains(kassa_csv((int)$k['id'], 0), 'ORD1'));

// obuna: admin kassasi orqali
ensure_user(['id' => 1, 'first_name' => 'Boss']); $ak = create_kassa(1, 'Obuna');
$GLOBALS['AT_NOW'] = now() + 8 * 86400;
$s = create_invoice($ak['id'], price(), 600, 'sub', '', '5');
on_income(1, (int)$s['amount']);
t('sub extends', is_active(user(5)) && user(5)['sub_until'] > now());
echo $fail ? "$fail/$n FAILED\n" : "OK $n tests\n"; exit($fail ? 1 : 0);
