<?php
define('AT_TEST', 1);
putenv('AT_DB=:memory:');
$GLOBALS['AT_CFG'] = ['admin' => 1, 'token' => 'x'];
require __DIR__ . '/../inc/lib.php';
$fail = 0; $n = 0;
function t(string $name, $cond) { global $fail, $n; $n++; if (!$cond) { $fail++; echo "FAIL: $name\n"; } }

t('detect card', detect_card('', '💳 HUMOCARD *2014') === 'humo' && detect_card('CardXabarBot', 'x') === 'uzcard' && detect_card('HUMOcardbot', '') === 'humo' && detect_card('', '') === 'humo');
t('parse humo', parse_payment("To'ldirish ➕ 30 045,00 UZS") == ['amount' => 30045, 'income' => true]);
t('parse dot', parse_payment('➕ 1.030.045,00 UZS')['amount'] === 1030045);
t('parse en', parse_payment('Kirim 30,045.00 UZS')['amount'] === 30045);
t('parse plain', parse_payment('Popolnenie ➕ 5000 UZS')['amount'] === 5000);
t('parse expense', parse_payment('To\'lov ➖ 30 045,00 UZS')['income'] === false);
t('parse none', parse_payment('Salom') === null);

$u = ensure_user(['id' => 5, 'first_name' => 'Ali']);
t('active by default', is_active($u) && plan_of($u) === 'free');
db()->exec("UPDATE users SET plan='unl', plan_until=" . (now() + 86400 * 1000) . " WHERE id=5");
$k = create_kassa(5, 'Dokon 1'); $k2 = create_kassa(5, 'Dokon 2');
t('kassa created', is_array($k) && $k['id'] != $k2['id']);
t('bad kassa name', is_string(create_kassa(5, 'a😀')) && is_string(create_kassa(5, 'x')));
for ($i = 3; $i <= MAX_KASSAS; $i++) create_kassa(5, "K$i");
t('kassa limit', is_string(create_kassa(5, 'Ortiqcha')));
db()->exec('UPDATE users SET blocked=1 WHERE id=5'); t('blocked user unusable', !is_active(user(5)) && !kassa_usable($k)); db()->exec('UPDATE users SET blocked=0 WHERE id=5');
t('kassa pause', (db()->exec('UPDATE kassas SET active=0 WHERE id=' . $k2['id']) || true) && !kassa_usable(kassa($k2['id'])));
db()->exec('UPDATE kassas SET active=1');

$i = create_invoice($k['id'], 30000);
t('exact amount', is_array($i) && $i['amount'] === 30000);
$i2x = create_invoice($k['id'], 30000); t('collision -> tail', is_array($i2x) && $i2x['amount'] > 30000 && $i2x['amount'] <= 30099);
db()->exec("UPDATE invoices SET status='cancelled' WHERE id=" . (int)$i2x['id']);
t('ttl default', $i['expires'] - $i['created'] === 300);
// bir egasining ikki kassasi: summalar to'qnashmaydi (hammasi 99 ta joy bor)
$seen = [$i['amount'] => 1];
for ($j = 0; $j < 120; $j++) { $x = create_invoice($j % 2 ? $k['id'] : $k2['id'], 30000); if (is_array($x)) $seen[$x['amount']] = 1; }
t('owner-wide unique', count($seen) === 100 && is_string(create_invoice($k['id'], 30000)));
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
ensure_user(['id' => 6, 'first_name' => 'Vali']); db()->exec("UPDATE users SET plan='unl', plan_until=" . (now() + 86400 * 1000) . ' WHERE id=6'); $k6 = create_kassa(6, 'Vali kassa');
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

// tariflar va kunlik limit
ensure_user(['id' => 9, 'first_name' => 'Free']); $k9 = create_kassa(9, 'Free kassa');
t('free limit blocks', is_array(create_invoice($k9['id'], 15000)) && is_string(create_invoice($k9['id'], 6000)) && is_array(create_invoice($k9['id'], 5000)));
t('free limit msg', str_contains((string)create_invoice($k9['id'], 5000), 'kunlik limit'));
// obuna: admin kassasi orqali (Standart: 100 000 gacha)
ensure_user(['id' => 1, 'first_name' => 'Boss']); $ak = create_kassa(1, 'Obuna');
$s = create_invoice($ak['id'], plans()['mid']['price'], 600, 'sub', '', '9|mid'); on_income(1, (int)$s['amount']);
t('plan mid active', plan_of(user(9)) === 'mid' && user(9)['plan_until'] > now() + 29 * 86400 && daily_limit(user(9)) === 100000);
t('mid limit', is_array(create_invoice($k9['id'], 60000)) && is_string(create_invoice($k9['id'], 30000)));
// bir tarifni qayta to'lasa muddat ustiga qo'shiladi; muddat tugasa tekin tarifga tushadi
$before = user(9)['plan_until']; $s = create_invoice($ak['id'], plans()['mid']['price'], 600, 'sub', '', '9|mid'); on_income(1, (int)$s['amount']);
t('plan extends', user(9)['plan_until'] === $before + 30 * 86400);
$GLOBALS['AT_NOW'] = now() + 70 * 86400; t('plan expires to free', plan_of(user(9)) === 'free'); unset($GLOBALS['AT_NOW']);
t('admin unlimited', plan_of(user(1)) === 'unl' && daily_limit(user(1)) === 0);
$s = create_invoice($ak['id'], plans()['unl']['price'], 600, 'sub', '', '9|unl'); on_income(1, (int)$s['amount']);
t('plan unl', plan_of(user(9)) === 'unl' && is_array(create_invoice($k9['id'], 5000000)));
// dedup har foydalanuvchida alohida
$q = db()->prepare('INSERT OR IGNORE INTO seen2(uid,chat_id,msg_id) VALUES(?,?,?)'); $q->execute([5, 555, 1]); $a1 = $q->rowCount(); $q->execute([6, 555, 1]); $a2 = $q->rowCount(); $q->execute([5, 555, 1]); $a3 = $q->rowCount();
t('dedupe per user', $a1 === 1 && $a2 === 1 && $a3 === 0);
// GegoVPN ga uzatish: faqat admin tushumi, AvtoTolov hisobi bo'lmaganda
set_setting('gego_url', 'https://x/humo.php'); set_setting('gego_secret', 's');
$calls = []; $GLOBALS['gego_stub'] = function ($a, $c) use (&$calls) { $calls[] = [$a, $c]; return $a === 31045; };
t('admin income forwarded+matched', on_income(1, 31045, 'humo') === 'forwarded' && $calls === [[31045, 'humo']]);
t('admin income not matched by gego', on_income(1, 40000, 'uzcard') === 'unmatched' && end($calls) === [40000, 'uzcard']);
$n0 = count($calls); t('non-admin never forwarded', on_income(5, 31045) === 'unmatched' && count($calls) === $n0);
set_setting('gego_owner', '5'); t('gego_owner forwarded', on_income(5, 31045) === 'forwarded' && count($calls) === $n0 + 1); set_setting('gego_owner', '');
$GLOBALS['sent'] = []; on_income(1, 40001, 'humo'); t('gego not found noted', str_contains(json_encode($GLOBALS['sent'], JSON_UNESCAPED_UNICODE), 'topilmadi'));
$GLOBALS['gego_stub'] = fn($a, $c) => null; $GLOBALS['sent'] = [];
on_income(1, 777, 'humo'); t('forward failure noted', str_contains(json_encode($GLOBALS['sent'], JSON_UNESCAPED_UNICODE), 'yetib bormadi'));
// AvtoTolov hisobi birinchi: admin obuna hisobi GegoVPN ga ketmaydi
$GLOBALS['gego_stub'] = function ($a, $c) use (&$calls) { $calls[] = 'LEAK'; return true; };
$sb = create_invoice($ak['id'], 10000, 600, 'sub', '', '9|mid'); t('own invoice wins', on_income(1, (int)$sb['amount']) === 'paid' && !in_array('LEAK', $calls, true));
unset($GLOBALS['gego_stub']);
echo $fail ? "$fail/$n FAILED\n" : "OK $n tests\n"; exit($fail ? 1 : 0);
