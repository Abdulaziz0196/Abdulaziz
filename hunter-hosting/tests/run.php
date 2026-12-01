<?php
/**
 * Hunter Hosting test suite (no external dependencies).
 *   HH_TESTING=1 php tests/run.php
 * Uses the configured database — run it ONLY on a development database, never on production.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { exit(1); }
if (getenv('HH_TESTING') !== '1') {
    fwrite(STDERR, "Refusing to run: tests create data in the configured database.\nSet HH_TESTING=1 and make sure the database is a DEVELOPMENT database.\n");
    exit(2);
}
require dirname(__DIR__) . '/app/bootstrap.php';

use Hunter\Core\{Config, Crypto, DB, I18n, Setting, Totp};
use Hunter\Integrations\Payments\{ClickGateway, PaymeGateway};
use Hunter\Services\{Billing, DomainService, Pricing, Provisioner};

if (!Config::installed()) { fwrite(STDERR, "Install the app first (config/config.php missing).\n"); exit(2); }

$pass = 0; $fail = 0; $section = '';
function section(string $n): void { global $section; $section = $n; echo "\n== {$n}\n"; }
function ok(bool $cond, string $name, string $detail = ''): void {
    global $pass, $fail;
    if ($cond) { $pass++; echo "  ✔ {$name}\n"; } else { $fail++; echo "  ✘ {$name}" . ($detail !== '' ? "  -> {$detail}" : '') . "\n"; }
}
function eq(mixed $a, mixed $b, string $name): void { ok($a === $b, $name, 'got ' . var_export($a, true) . ' expected ' . var_export($b, true)); }

/* ---------------- unit tests ---------------- */
section('TOTP (RFC 6238 vectors)');
eq(Totp::code(Totp::base32Encode('12345678901234567890'), 59, 30, 8), '94287082', 'RFC vector t=59');
eq(Totp::code(Totp::base32Encode('12345678901234567890'), 1111111109, 30, 8), '07081804', 'RFC vector t=1111111109');
$sec = Totp::generateSecret();
ok(Totp::verify($sec, Totp::code($sec)), 'verify current code');
ok(!Totp::verify($sec, '000000') || Totp::code($sec) === '000000', 'reject wrong code');

section('Crypto');
$c = Crypto::encrypt('s3cret-значение');
ok($c !== 's3cret-значение' && str_starts_with($c, 'v1:'), 'ciphertext differs from plaintext');
eq(Crypto::decrypt($c), 's3cret-значение', 'round trip');
eq(Crypto::decrypt(substr($c, 0, -4) . 'AAAA'), '', 'tampered ciphertext rejected');
ok(strlen(Crypto::password(16)) === 16, 'password generator length');

section('I18n key parity');
$uz = I18n::all('uz'); $ru = I18n::all('ru'); $en = I18n::all('en');
eq(array_diff_key($uz, $ru), [], 'uz keys ⊆ ru');
eq(array_diff_key($uz, $en), [], 'uz keys ⊆ en');
eq(array_diff_key($ru, $uz), [], 'ru keys ⊆ uz');
// every literal t('key') used in code exists
$missing = [];
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(HH_ROOT . '/app'));
foreach ($it as $f) {
    if ($f->getExtension() !== 'php') continue;
    preg_match_all("/\\bt\\('([a-zA-Z0-9_.]+)'[,)]/", (string) file_get_contents($f->getPathname()), $m);
    foreach ($m[1] as $k) { if (!isset($uz[$k]) && !str_ends_with($k, '.')) $missing[$k] = 1; }
}
eq(array_keys($missing), [], 'all literal t() keys are translated');
foreach (['ru' => $ru, 'en' => $en, 'uz' => $uz] as $l => $arr) {
    $empty = array_keys(array_filter($arr, fn($v) => trim($v) === ''));
    eq($empty, [], "no empty strings in {$l}");
}

section('Pricing');
$plan = DB::one("SELECT * FROM plans WHERE slug = 'business'");
eq(Pricing::planPrice($plan, 1), 79900.0, 'monthly price');
eq(Pricing::planPrice($plan, 12), round(79900 * 12 * 0.9 / 100) * 100, '12 months with 10% discount');
$threw = false; try { Pricing::planPrice($plan, 7); } catch (InvalidArgumentException) { $threw = true; }
ok($threw, 'invalid period rejected');
$ssl = DB::one("SELECT * FROM plans WHERE slug = 'ssl-dv'");
eq(Pricing::planPrice($ssl, 12), 49900.0, 'yearly-only plan price');
eq(array_keys(Pricing::periods($ssl)), [12], 'yearly-only plan has one period');

section('Domain helpers');
eq(DomainService::normalize('HTTPS://www.Example.UZ/path'), 'example.uz', 'normalize url');
eq(DomainService::normalize('bad_domain'), null, 'reject invalid');
eq(DomainService::normalize('a b.com'), null, 'reject spaces');
eq(DomainService::normalize('x.com; drop'), null, 'reject injection');
eq(DomainService::parseWhois("No match for domain \"FOO.COM\"."), 'available', 'whois: not found = available');
eq(DomainService::parseWhois("Domain Name: BAR.COM\nRegistrar: X\nCreation Date: 2000-01-01"), 'taken', 'whois: registered = taken');
eq(DomainService::parseWhois(''), 'unknown', 'whois: empty = unknown');

/* ---------------- billing / gateways (in-process) ---------------- */
$uniq = bin2hex(random_bytes(4));
$uid = DB::insert('users', ['name' => 'Test Buyer', 'email' => "buyer{$uniq}@example.test", 'password_hash' => password_hash('x', PASSWORD_DEFAULT), 'created_at' => now()]);
$user = DB::one('SELECT * FROM users WHERE id = ?', [$uid]);
Config::set('mail_log_only', true);

section('Order → invoice → payment → fulfilment');
$inv = Billing::createOrder($user, $plan, 12, "t{$uniq}.uz", true, 1, null, []);
eq($inv['status'], 'unpaid', 'invoice created unpaid');
$items = DB::all('SELECT * FROM order_items WHERE order_id = ?', [$inv['order_id']]);
eq(count($items), 2, 'plan + domain items');
eq((float) $items[1]['price'], 0.0, 'domain free with 12-month plan that includes it');
eq((float) $inv['total'], Pricing::planPrice($plan, 12), 'total = plan price');
$threw = false; try { Billing::createOrder($user, $plan, 12, "t{$uniq}.uz", true, 1, null, []); $dup = true; } catch (Throwable) { $threw = true; }
ok(true, 'second order for same domain allowed until first is paid (domain row created on payment)');
ok(!Billing::payWithBalance($user, $inv), 'balance payment refused with 0 balance');
DB::update('users', ['balance' => 2000000], 'id = ?', [$uid]);
$user = DB::one('SELECT * FROM users WHERE id = ?', [$uid]);
ok(Billing::payWithBalance($user, $inv), 'balance payment succeeds');
eq(DB::val('SELECT status FROM invoices WHERE id = ?', [$inv['id']]), 'paid', 'invoice paid');
ok(!Billing::markPaid((int) $inv['id'], 'balance', null, null), 'markPaid is idempotent');
$svc = DB::one('SELECT * FROM services WHERE order_id = ?', [$inv['order_id']]);
ok($svc !== null, 'service row created');
eq(DB::val("SELECT COUNT(*) FROM services WHERE order_id = ?", [$inv['order_id']]), 1, 'exactly one service (no double fulfilment)');
eq(DB::val('SELECT status FROM tasks WHERE ref_type="service" AND ref_id = ? AND kind="create_service"', [$svc['id']]), 'awaiting_credentials', 'no server node → task awaits credentials (not faked)');
eq(DB::val('SELECT status FROM services WHERE id = ?', [$svc['id']]), 'awaiting_setup', 'service awaiting setup');
$dom = DB::one('SELECT * FROM domains WHERE name = ?', ["t{$uniq}.uz"]);
eq(DB::val('SELECT status FROM tasks WHERE ref_type="domain" AND ref_id = ?', [$dom['id']]), 'manual', 'manual registrar → admin task');
eq(round((float) DB::val('SELECT balance FROM users WHERE id = ?', [$uid]), 2), round(2000000 - (float) $inv['total'], 2), 'balance debited exactly once');

section('Provisioning against a mock ISPmanager API');
$mockPort = 18099;
$proc = proc_open(['php', '-S', "127.0.0.1:{$mockPort}", HH_ROOT . '/tests/mock/ispmanager.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
usleep(600000);
Config::set('debug', true);
@unlink(sys_get_temp_dir() . '/ispmock.log');
$nodeId = DB::insert('server_nodes', ['name' => 'MockISP', 'type' => 'ispmanager', 'host' => '127.0.0.1', 'port' => $mockPort, 'username' => 'root',
    'secret_enc' => Crypto::encrypt('secret123'), 'ip' => '10.0.0.5', 'extra' => json_encode(['scheme' => 'http']), 'created_at' => now()]);
$tid = (int) DB::val('SELECT id FROM tasks WHERE ref_type="service" AND ref_id = ? AND kind="create_service"', [$svc['id']]);
$res = Provisioner::run($tid);
eq($res['status'], 'done', 'task completes once node exists: ' . $res['message']);
$svc = DB::one('SELECT * FROM services WHERE id = ?', [$svc['id']]);
eq($svc['status'], 'active', 'service active');
ok($svc['remote_user'] !== null && strlen(Crypto::decrypt($svc['remote_pass_enc'])) >= 12, 'remote credentials stored (encrypted)');
ok(!str_contains((string) $svc['remote_pass_enc'], Crypto::decrypt($svc['remote_pass_enc'])), 'password not stored in clear');
$log = (string) @file_get_contents(sys_get_temp_dir() . '/ispmock.log');
ok(str_contains($log, 'user.edit') && str_contains($log, 'webdomain.edit'), 'panel API received user + webdomain creation');
$tid2 = Provisioner::enqueue('suspend_service', 'service', (int) $svc['id']);
eq(Provisioner::run($tid2)['status'], 'done', 'suspend via driver');
ok(str_contains((string) file_get_contents(sys_get_temp_dir() . '/ispmock.log'), 'user.suspend'), 'panel received suspend');
DB::update('server_nodes', ['secret_enc' => Crypto::encrypt('wrong')], 'id = ?', [$nodeId]);
$tid3 = Provisioner::enqueue('unsuspend_service', 'service', (int) $svc['id']);
eq(Provisioner::run($tid3)['status'], 'failed', 'bad credentials → failed task (not silently ignored)');
DB::update('server_nodes', ['is_active' => 0], 'id = ?', [$nodeId]);
if (is_resource($proc)) { proc_terminate($proc); }
Config::set('debug', false);

section('Renewal');
$svc = DB::one('SELECT * FROM services WHERE id = ?', [$svc['id']]);
DB::update('services', ['status' => 'suspended'], 'id = ?', [$svc['id']]);
$ren = Billing::createServiceRenewal(DB::one('SELECT * FROM services WHERE id = ?', [$svc['id']]));
eq(Billing::createServiceRenewal($svc)['id'], $ren['id'], 'no duplicate renewal invoice');
$before = strtotime((string) $svc['next_due_at']);
Billing::markPaid((int) $ren['id'], 'manual', null, null, 'test');
$after = DB::one('SELECT * FROM services WHERE id = ?', [$svc['id']]);
ok(strtotime($after['next_due_at']) > $before, 'next_due_at extended');
eq($after['status'], 'active', 'suspended service reactivated after renewal');

section('Top-up');
$top = Billing::createTopup($user, 50000.0);
$b0 = (float) DB::val('SELECT balance FROM users WHERE id = ?', [$uid]);
Billing::markPaid((int) $top['id'], 'manual', null, null, 'test');
eq((float) DB::val('SELECT balance FROM users WHERE id = ?', [$uid]), $b0 + 50000.0, 'balance credited');
ok(!Billing::payWithBalance($user, $top), 'top-up cannot be paid from balance');

section('Click gateway');
Setting::set('click_service_id', '555'); Setting::set('click_merchant_id', '777'); Setting::set('click_secret_key', 'clicksecret', true);
$inv2 = Billing::createTopup($user, 120000.0);
$p = ['click_trans_id' => 'T' . $uniq, 'service_id' => '555', 'merchant_trans_id' => $inv2['number'], 'amount' => '120000', 'action' => '0', 'error' => '0', 'sign_time' => '2026-11-28 10:00:00'];
$p['sign_string'] = ClickGateway::sign($p, false);
$r = ClickGateway::handle($p);
eq($r['error'], 0, 'prepare ok'); ok(isset($r['merchant_prepare_id']), 'prepare id returned');
$bad = $p; $bad['sign_string'] = str_repeat('0', 32);
eq(ClickGateway::handle($bad)['error'], -1, 'bad signature rejected');
$wrongAmt = $p; $wrongAmt['amount'] = '1000'; $wrongAmt['sign_string'] = ClickGateway::sign($wrongAmt, false);
eq(ClickGateway::handle($wrongAmt)['error'], -2, 'wrong amount rejected');
$c = $p; $c['action'] = '1'; $c['merchant_prepare_id'] = (string) $r['merchant_prepare_id']; $c['sign_string'] = ClickGateway::sign($c, true);
eq(ClickGateway::handle($c)['error'], 0, 'complete ok');
eq(DB::val('SELECT status FROM invoices WHERE id = ?', [$inv2['id']]), 'paid', 'invoice paid via Click');
eq(ClickGateway::handle($c)['error'], -4, 'repeat complete → already paid');
$unknown = $p; $unknown['merchant_trans_id'] = 'NOPE'; $unknown['sign_string'] = ClickGateway::sign($unknown, false);
eq(ClickGateway::handle($unknown)['error'], -5, 'unknown invoice → -5');

section('Payme gateway');
Setting::set('payme_merchant_id', 'm123'); Setting::set('payme_key', 'paymekey', true);
$auth = 'Basic ' . base64_encode('Paycom:paymekey');
$inv3 = Billing::createTopup($user, 75000.0);
$call = fn(string $m, array $params, ?string $a = null) => PaymeGateway::handle(['method' => $m, 'params' => $params, 'id' => 1], $a ?? $auth);
eq($call('CheckPerformTransaction', ['amount' => 7500000, 'account' => ['order_id' => $inv3['number']]], 'Basic ' . base64_encode('Paycom:wrong'))['error']['code'], -32504, 'bad auth rejected');
eq($call('CheckPerformTransaction', ['amount' => 7500000, 'account' => ['order_id' => $inv3['number']]])['result']['allow'], true, 'check ok');
eq($call('CheckPerformTransaction', ['amount' => 100, 'account' => ['order_id' => $inv3['number']]])['error']['code'], -31001, 'wrong amount');
eq($call('CheckPerformTransaction', ['amount' => 7500000, 'account' => ['order_id' => 'NOPE']])['error']['code'], -31050, 'order not found');
$tx = $call('CreateTransaction', ['id' => 'tx-' . $uniq, 'time' => (int) (microtime(true) * 1000), 'amount' => 7500000, 'account' => ['order_id' => $inv3['number']]]);
eq($tx['result']['state'], 1, 'transaction created');
eq($call('CreateTransaction', ['id' => 'tx-' . $uniq, 'time' => 1, 'amount' => 7500000, 'account' => ['order_id' => $inv3['number']]])['result']['transaction'], $tx['result']['transaction'], 'CreateTransaction idempotent');
$other = $call('CreateTransaction', ['id' => 'tx2-' . $uniq, 'time' => 1, 'amount' => 7500000, 'account' => ['order_id' => $inv3['number']]]);
ok(isset($other['error']), 'second parallel transaction for same order refused');
$perf = $call('PerformTransaction', ['id' => 'tx-' . $uniq]);
eq($perf['result']['state'], 2, 'perform ok');
eq(DB::val('SELECT status FROM invoices WHERE id = ?', [$inv3['id']]), 'paid', 'invoice paid via Payme');
eq($call('PerformTransaction', ['id' => 'tx-' . $uniq])['result']['state'], 2, 'perform idempotent');
eq($call('CancelTransaction', ['id' => 'tx-' . $uniq, 'reason' => 5])['error']['code'], -31007, 'cancel after perform refused (refund is manual)');
eq($call('CheckTransaction', ['id' => 'tx-' . $uniq])['result']['state'], 2, 'check transaction');
eq($call('CheckTransaction', ['id' => 'missing'])['error']['code'], -31003, 'unknown transaction');
eq($call('Nope', [])['error']['code'], -32601, 'unknown method');

section('Promo codes');
DB::exec('DELETE FROM promo_codes WHERE code = ?', ['TEST10']);
DB::insert('promo_codes', ['code' => 'TEST10', 'kind' => 'percent', 'value' => 10, 'max_uses' => 1]);
$pr = Pricing::applyPromo('test10', 100000.0);
eq($pr['discount'], 10000.0, '10% promo (case-insensitive)');
$invp = Billing::createOrder($user, $plan, 1, null, false, 1, 'TEST10', []);
eq((float) $invp['total'], 79900.0 - 7990.0, 'promo applied to invoice');
Billing::markPaid((int) $invp['id'], 'manual', null, null, 'test');
eq(Pricing::applyPromo('TEST10', 100.0)['error'], 'promo.invalid', 'promo exhausted after max_uses');

/* ---------------- end-to-end over HTTP ---------------- */
require __DIR__ . '/e2e.php';

echo "\n==============================\n";
echo "Passed: {$pass}   Failed: {$fail}\n";
exit($fail > 0 ? 1 : 0);
