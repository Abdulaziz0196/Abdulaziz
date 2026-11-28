<?php
// End-to-end functional test against a running dev server + mock provider.
//   php -S 127.0.0.1:8080 -t public tests/dev_router.php
//   php -S 127.0.0.1:8081 tests/mock_provider.php
//   php tests/e2e.php
declare(strict_types=1);

require __DIR__ . '/../app/bootstrap.php';

use App\Core\DB;

const BASE = 'http://127.0.0.1:8080';
$pass = 0;
$fail = 0;
function ok(bool $c, string $msg): void
{
    global $pass, $fail;
    if ($c) { $pass++; echo "  \033[32m✓\033[0m $msg\n"; } else { $fail++; echo "  \033[31m✗ $msg\033[0m\n"; }
}

final class Client
{
    public string $last = '';
    public int $code = 0;
    public ?string $location = null;
    private string $jar;
    public function __construct(string $name) { $this->jar = sys_get_temp_dir() . "/hunter_e2e_$name.jar"; @unlink($this->jar); }
    public function req(string $method, string $path, array $data = [], array $headers = [], ?string $raw = null, array $files = []): string
    {
        $ch = curl_init(str_starts_with($path, 'http') ? $path : BASE . $path);
        $opts = [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEJAR => $this->jar, CURLOPT_COOKIEFILE => $this->jar, CURLOPT_HEADER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_USERAGENT => 'e2e'];
        if ($method === 'POST') {
            $opts[CURLOPT_POST] = true;
            if ($raw !== null) { $opts[CURLOPT_POSTFIELDS] = $raw; }
            elseif ($files) { foreach ($files as $k => $f) { $data[$k] = new CURLFile($f); } $opts[CURLOPT_POSTFIELDS] = $data; }
            else { $opts[CURLOPT_POSTFIELDS] = http_build_query($data); }
        }
        curl_setopt_array($ch, $opts);
        $resp = (string) curl_exec($ch);
        $hs = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        $this->code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $head = substr($resp, 0, $hs);
        $this->location = preg_match('/^Location: (.+)$/mi', $head, $m) ? trim($m[1]) : null;
        curl_close($ch);
        return $this->last = substr($resp, $hs);
    }
    public function get(string $p): string { return $this->req('GET', $p); }
    public function csrf(string $page = '/'): string
    {
        $html = $this->get($page);
        preg_match('/name="csrf-token" content="([a-f0-9]{64})"/', $html, $m);
        return $m[1] ?? '';
    }
    public function post(string $p, array $data, string $tokenPage = '/', array $files = []): string
    {
        $data['_token'] = $this->csrf($tokenPage);
        return $this->req('POST', $p, $data, [], null, $files);
    }
}

$uid = function (string $email): int { return (int) DB::value('SELECT id FROM users WHERE email = ?', [$email]); };
$bal = function (int $id): float { return (float) DB::value('SELECT balance FROM users WHERE id = ?', [$id]); };

// cleanup from previous runs
@unlink(STORAGE_PATH . '/cache/mock_provider.json');
DB::query("DELETE FROM rate_limits");

echo "\n== Security basics ==\n";
$g = new Client('guest');
$g->req('POST', '/login', ['email' => 'x@y.z', 'password' => 'x']);
ok($g->code === 302 || $g->code === 419, 'POST without CSRF token is rejected (' . $g->code . ')');
$g->get('/dashboard');
ok($g->code === 302 && str_contains((string) $g->location, '/login'), 'Dashboard requires login');
$g->get('/admin/users');
ok($g->code === 302 && str_contains((string) $g->location, '/admin/login'), 'Admin requires admin login');
$g->get('/files?f=2026/01/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png');
ok($g->code === 404 || $g->code === 403, 'Private files are not public');
$g->get('/cron/run?token=wrong');
ok($g->code === 403, 'Cron endpoint requires token');

echo "\n== Registration & login ==\n";
$email = 'user' . time() . '@test.uz';
$u = new Client('user');
$u->post('/register', ['name' => 'Test User', 'email' => $email, 'phone' => '+998901234567', 'password' => 'weak', 'password_confirmation' => 'weak', 'agree' => '1'], '/register');
ok(!$uid($email), 'Weak password rejected');
$u->post('/register', ['name' => '<b>Test</b> User', 'email' => $email, 'phone' => '+998901234567', 'password' => 'GoodPass123', 'password_confirmation' => 'GoodPass123', 'agree' => '1'], '/register');
$id = $uid($email);
ok($id > 0 && $u->code === 302, 'User registered and redirected');
ok(DB::value('SELECT name FROM users WHERE id = ?', [$id]) === 'Test User', 'HTML stripped from name');
$html = $u->get('/dashboard');
ok($u->code === 200 && str_contains($html, 'Test'), 'Dashboard loads after registration');
foreach (['/order', '/orders', '/favorites', '/wallet', '/transactions', '/services', '/services?tab=domains', '/services?tab=vps', '/tickets', '/tickets/new', '/notifications', '/profile'] as $p) {
    $h = $u->get($p);
    ok($u->code === 200 && !preg_match('/(ErrorException|Fatal error|Uncaught|Stack trace)/', $h), "User page $p");
}
$u2 = new Client('user_dup');
$u2->post('/register', ['name' => 'Dup', 'email' => $email, 'password' => 'GoodPass123', 'password_confirmation' => 'GoodPass123', 'agree' => '1'], '/register');
ok((int) DB::value('SELECT COUNT(*) FROM users WHERE email = ?', [$email]) === 1, 'Duplicate e-mail rejected');
$bad = new Client('bad');
for ($i = 0; $i < 6; $i++) { $bad->post('/login', ['email' => $email, 'password' => 'wrong' . $i], '/login'); }
$bad->post('/login', ['email' => $email, 'password' => 'GoodPass123'], '/login');
$bad->get('/dashboard');
ok($bad->code === 302, 'Login throttled after repeated failures (correct password refused)');
DB::query('DELETE FROM rate_limits');

echo "\n== Admin ==\n";
$a = new Client('admin');
$a->post('/admin/login', ['email' => 'admin@hunter.test', 'password' => 'SuperSecret123'], '/admin/login');
ok($a->code === 302 && !str_contains((string) $a->location, 'login'), 'Admin login');
foreach (['/admin', '/admin/users', "/admin/users/$id", '/admin/orders', '/admin/refunds', '/admin/payments', '/admin/transactions', '/admin/hosting-accounts', '/admin/domains', '/admin/tickets', '/admin/messages',
    '/admin/notifications', '/admin/languages', '/admin/languages?lang=ru&group=nav', '/admin/settings', '/admin/settings?tab=payments', '/admin/settings?tab=mail', '/admin/logs', '/admin/menu', '/admin/profile',
    '/admin/categories', '/admin/services', '/admin/providers', '/admin/plans', '/admin/servers', '/admin/tlds', '/admin/coupons', '/admin/discounts', '/admin/admins', '/admin/roles',
    '/admin/categories/create', '/admin/services/create', '/admin/providers/create', '/admin/plans/create', '/admin/servers/create', '/admin/tlds/create', '/admin/coupons/create', '/admin/discounts/create', '/admin/admins/create', '/admin/roles/create',
    '/admin/services/1/edit', '/admin/plans/1/edit'] as $p) {
    $h = $a->get($p);
    ok($a->code === 200 && !preg_match('/(ErrorException|Fatal error|Uncaught|Stack trace)/', $h), "Admin page $p");
}

echo "\n== Payments: Uzcard manual transfer ==\n";
$u->post('/wallet/deposit', ['gateway' => 'uzcard', 'amount' => '100000'], '/wallet');
ok((int) DB::value('SELECT COUNT(*) FROM payments WHERE user_id = ?', [$id]) === 0, 'Disabled gateway cannot be used');
$a->post('/admin/settings', ['tab' => 'payments', 'gateway_uzcard_enabled' => '1', 'uzcard_card_number' => '8600 1234 5678 9012', 'uzcard_card_holder' => 'HUNTER LLC', 'gateway_payme_enabled' => '1', 'payme_merchant_id' => 'testmerchant', 'payme_key' => 'PaymeSecretKey', 'payme_test_mode' => '1', 'gateway_click_enabled' => '1', 'click_service_id' => '111', 'click_merchant_id' => '222', 'click_secret_key' => 'ClickSecret', 'usdt_rate' => '12800'], '/admin/settings?tab=payments');
ok(str_starts_with((string) DB::value("SELECT value FROM settings WHERE `key`='payme_key'"), 'enc:'), 'Secret settings stored encrypted');
$u->post('/wallet/deposit', ['gateway' => 'uzcard', 'amount' => '100000'], '/wallet');
$payId = (int) DB::value('SELECT id FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
ok($payId > 0 && str_contains((string) $u->location, '/wallet/payment/'), 'Uzcard payment created');
$h = $u->get('/wallet/payment/' . $payId);
ok(str_contains($h, '8600 1234 5678 9012'), 'Card instructions shown');
$png = sys_get_temp_dir() . '/receipt.png';
imagepng(imagecreatetruecolor(20, 20), $png);
$fake = sys_get_temp_dir() . '/evil.png';
file_put_contents($fake, '<?php echo "x";');
$u->post("/wallet/payment/$payId/proof", ['sender_card' => '1234'], '/wallet/payment/' . $payId, ['receipt' => $fake]);
ok(DB::value('SELECT status FROM payments WHERE id = ?', [$payId]) === 'pending', 'Fake image upload rejected');
$u->post("/wallet/payment/$payId/proof", ['sender_card' => '1234'], '/wallet/payment/' . $payId, ['receipt' => $png]);
$p = DB::row('SELECT * FROM payments WHERE id = ?', [$payId]);
ok($p['status'] === 'processing' && $p['receipt_file'], 'Receipt uploaded, payment processing');
ok($bal($id) == 0.0, 'Balance NOT credited before verification');
$u->get('/files?f=' . urlencode($p['receipt_file']));
ok($u->code === 200, 'Owner can view own receipt');
$a->post("/admin/payments/$payId/action", ['act' => 'approve'], "/admin/payments/$payId");
ok($bal($id) == 0.0, 'Approve without confirmation checkbox refused');
$a->post("/admin/payments/$payId/action", ['act' => 'approve', 'confirm' => '1'], "/admin/payments/$payId");
ok($bal($id) == 100000.0, 'Balance credited after admin verification');
$a->post("/admin/payments/$payId/action", ['act' => 'approve', 'confirm' => '1'], "/admin/payments/$payId");
ok($bal($id) == 100000.0 && (int) DB::value('SELECT COUNT(*) FROM deposits WHERE payment_id = ?', [$payId]) === 1, 'Double approval does not double credit');

echo "\n== Payments: Payme Merchant API ==\n";
$u->post('/wallet/deposit', ['gateway' => 'payme', 'amount' => '50000'], '/wallet');
ok(str_contains((string) $u->location, 'checkout.test.paycom.uz'), 'Redirect to Payme checkout');
$pp = DB::row("SELECT * FROM payments WHERE user_id = ? AND gateway = 'payme' ORDER BY id DESC LIMIT 1", [$id]);
$rpc = function (string $method, array $params, string $key = 'PaymeSecretKey') use ($g) {
    $body = json_encode(['jsonrpc' => '2.0', 'id' => random_int(1, 9999), 'method' => $method, 'params' => $params]);
    return json_decode($g->req('POST', '/webhook/payme', [], ['Content-Type: application/json', 'Authorization: Basic ' . base64_encode("Paycom:$key")], $body), true);
};
$r = $rpc('CheckPerformTransaction', ['amount' => 5000000, 'account' => ['order_id' => $pp['uuid']]], 'wrong');
ok(($r['error']['code'] ?? 0) === -32504, 'Payme: bad auth rejected');
$r = $rpc('CheckPerformTransaction', ['amount' => 100, 'account' => ['order_id' => $pp['uuid']]]);
ok(($r['error']['code'] ?? 0) === -31001, 'Payme: wrong amount rejected');
$r = $rpc('CheckPerformTransaction', ['amount' => 5000000, 'account' => ['order_id' => 'nope']]);
ok(($r['error']['code'] ?? 0) === -31050, 'Payme: unknown account rejected');
$r = $rpc('CheckPerformTransaction', ['amount' => 5000000, 'account' => ['order_id' => $pp['uuid']]]);
ok(($r['result']['allow'] ?? false) === true, 'Payme: CheckPerformTransaction allow');
$tx = 'payme' . bin2hex(random_bytes(8));
$r = $rpc('CreateTransaction', ['id' => $tx, 'time' => time() * 1000, 'amount' => 5000000, 'account' => ['order_id' => $pp['uuid']]]);
ok(($r['result']['state'] ?? 0) === 1, 'Payme: CreateTransaction state 1');
$r2 = $rpc('CreateTransaction', ['id' => $tx, 'time' => time() * 1000, 'amount' => 5000000, 'account' => ['order_id' => $pp['uuid']]]);
ok(($r2['result']['create_time'] ?? -1) === ($r['result']['create_time'] ?? -2), 'Payme: CreateTransaction idempotent');
$r = $rpc('CreateTransaction', ['id' => 'other' . $tx, 'time' => time() * 1000, 'amount' => 5000000, 'account' => ['order_id' => $pp['uuid']]]);
ok(isset($r['error']), 'Payme: second transaction for same order rejected');
ok($bal($id) == 100000.0, 'Payme: not credited before Perform');
$r = $rpc('PerformTransaction', ['id' => $tx]);
ok(($r['result']['state'] ?? 0) === 2 && $bal($id) == 150000.0, 'Payme: PerformTransaction credits balance');
$r = $rpc('PerformTransaction', ['id' => $tx]);
ok(($r['result']['state'] ?? 0) === 2 && $bal($id) == 150000.0, 'Payme: repeated Perform is idempotent');
$r = $rpc('CheckTransaction', ['id' => $tx]);
ok(($r['result']['state'] ?? 0) === 2 && ($r['result']['perform_time'] ?? 0) > 0, 'Payme: CheckTransaction');
$r = $rpc('GetStatement', ['from' => 0, 'to' => PHP_INT_MAX]);
ok(count($r['result']['transactions'] ?? []) >= 1, 'Payme: GetStatement');
$r = $rpc('CancelTransaction', ['id' => $tx, 'reason' => 5]);
ok(($r['result']['state'] ?? 0) === -2 && $bal($id) == 100000.0, 'Payme: Cancel after perform reverses deposit');

echo "\n== Payments: Click SHOP-API ==\n";
$u->post('/wallet/deposit', ['gateway' => 'click', 'amount' => '20000'], '/wallet');
ok(str_contains((string) $u->location, 'my.click.uz'), 'Redirect to Click');
$cp = DB::row("SELECT * FROM payments WHERE user_id = ? AND gateway = 'click' ORDER BY id DESC LIMIT 1", [$id]);
$ct = (string) random_int(100000, 999999);
$st = date('Y-m-d H:i:s');
$sign0 = md5($ct . '111' . 'ClickSecret' . $cp['uuid'] . '20000.00' . '0' . $st);
$r = json_decode($g->req('POST', '/webhook/click/prepare', ['click_trans_id' => $ct, 'service_id' => '111', 'click_paydoc_id' => '1', 'merchant_trans_id' => $cp['uuid'], 'amount' => '20000.00', 'action' => '0', 'error' => '0', 'error_note' => 'ok', 'sign_time' => $st, 'sign_string' => 'bad']), true);
ok(($r['error'] ?? 0) === -1, 'Click: bad signature rejected');
$r = json_decode($g->req('POST', '/webhook/click/prepare', ['click_trans_id' => $ct, 'service_id' => '111', 'click_paydoc_id' => '1', 'merchant_trans_id' => $cp['uuid'], 'amount' => '20000.00', 'action' => '0', 'error' => '0', 'error_note' => 'ok', 'sign_time' => $st, 'sign_string' => $sign0]), true);
ok(($r['error'] ?? -99) === 0 && (int) $r['merchant_prepare_id'] === (int) $cp['id'], 'Click: prepare OK');
ok($bal($id) == 100000.0, 'Click: not credited after prepare');
$sign1 = md5($ct . '111' . 'ClickSecret' . $cp['uuid'] . $cp['id'] . '20000.00' . '1' . $st);
$cdata = ['click_trans_id' => $ct, 'service_id' => '111', 'click_paydoc_id' => '1', 'merchant_trans_id' => $cp['uuid'], 'merchant_prepare_id' => $cp['id'], 'amount' => '20000.00', 'action' => '1', 'error' => '0', 'error_note' => 'ok', 'sign_time' => $st, 'sign_string' => $sign1];
$r = json_decode($g->req('POST', '/webhook/click/complete', $cdata), true);
ok(($r['error'] ?? -99) === 0 && $bal($id) == 120000.0, 'Click: complete credits balance');
$r = json_decode($g->req('POST', '/webhook/click/complete', $cdata), true);
ok(($r['error'] ?? 0) === -4 && $bal($id) == 120000.0, 'Click: duplicate complete → already paid, no double credit');

echo "\n== SMM: manual service, coupon, discount ==\n";
$a->post('/admin/coupons', ['code' => 'hunter10', 'type' => 'percent', 'value' => '10', 'applies_to' => 'smm', 'min_amount' => '0', 'max_uses' => '0', 'per_user_limit' => '1', 'is_active' => '1'], '/admin/coupons/create');
ok(DB::value("SELECT code FROM coupons WHERE code = 'HUNTER10'") === 'HUNTER10', 'Coupon created via CRUD (uppercased)');
$q = json_decode($u->req('GET', '/order/quote?service=3&quantity=1000&coupon=HUNTER10', [], ['Accept: application/json']), true);
ok(($q['total_raw'] ?? 0) == 8100.0, 'Quote with coupon: 9000 - 10% = 8100');
$u->post('/order', ['service_id' => '3', 'link' => 'https://youtube.com/watch?v=1', 'quantity' => '1000'], '/order');
ok((int) DB::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$id]) === 0, 'Wrong platform link rejected');
$u->post('/order', ['service_id' => '3', 'link' => 'https://instagram.com/p/abc', 'quantity' => '5'], '/order');
ok((int) DB::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$id]) === 0, 'Quantity below minimum rejected');
$u->post('/order', ['service_id' => '3', 'link' => 'https://instagram.com/p/abc', 'quantity' => '1000', 'coupon' => 'HUNTER10'], '/order');
$o1 = DB::row('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
ok($o1 && $o1['status'] === 'pending' && (float) $o1['charge'] === 8100.0, 'Manual order created as pending (no fake success)');
ok($bal($id) == 111900.0, 'Balance debited by order total');
$u->post('/order', ['service_id' => '3', 'link' => 'https://instagram.com/p/abc', 'quantity' => '1000', 'coupon' => 'HUNTER10'], '/order');
ok((int) DB::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$id]) === 1, 'Coupon per-user limit enforced');
$u->post('/order', ['service_id' => '7', 'link' => 'https://youtube.com/@chan', 'quantity' => '10000'], '/order');
ok((int) DB::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$id]) === 1 && $bal($id) == 111900.0, 'Insufficient balance blocks order');
$h = $u->get('/orders/' . $o1['id']);
ok($u->code === 200 && str_contains($h, 'instagram.com/p/abc'), 'Order detail page');
$u->post('/favorites/3', [], '/smm');
ok((int) DB::value('SELECT COUNT(*) FROM favorites WHERE user_id = ?', [$id]) === 1, 'Favorite toggled on');

echo "\n== SMM: provider integration ==\n";
$a->post('/admin/providers', ['name' => 'Mock', 'driver' => 'smm_v2', 'api_url' => 'http://127.0.0.1:8081/', 'api_key' => 'test-key', 'rate_multiplier' => '12800', 'is_active' => '1'], '/admin/providers/create');
$provId = (int) DB::value("SELECT id FROM providers WHERE name = 'Mock'");
ok(str_starts_with((string) DB::value('SELECT api_key FROM providers WHERE id = ?', [$provId]), 'enc:'), 'Provider API key encrypted at rest');
$a->post("/admin/providers/$provId/check", [], '/admin/providers');
ok((float) DB::value('SELECT balance FROM providers WHERE id = ?', [$provId]) === 123.45, 'Provider balance check');
$h = $a->get("/admin/providers/$provId/import");
ok(str_contains($h, 'Mock IG Followers'), 'Provider services listed for import');
$a->post("/admin/providers/$provId/import", ['category_id' => '1', 'markup' => '50', 'services' => ['1']], "/admin/providers/$provId/import");
$imp = DB::row('SELECT * FROM services WHERE provider_id = ? AND provider_service_id = ?', [$provId, '1']);
ok($imp && (int) $imp['is_active'] === 0 && (float) $imp['rate_per_1000'] === round(0.90 * 12800 * 1.5, 2), 'Service imported inactive with markup & currency conversion');
DB::update('services', ['is_active' => 1], 'id = :id', ['id' => $imp['id']]);
$u->post('/order', ['service_id' => (string) $imp['id'], 'link' => 'https://instagram.com/testuser', 'quantity' => '100'], '/order');
$o2 = DB::row('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
ok($o2['status'] === 'processing' && $o2['provider_order_id'] === '1000', 'Order sent to provider, confirmed with provider order id');
$u->post('/order', ['service_id' => (string) $imp['id'], 'link' => 'https://instagram.com/testuser', 'quantity' => '777'], '/order');
$o3 = DB::row('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
ok($o3['status'] === 'failed' && (float) $o3['refunded_amount'] === (float) $o3['charge'], 'Provider rejection → failed + automatic full refund');
$before = $bal($id);
$u->post('/order', ['service_id' => (string) $imp['id'], 'link' => 'https://instagram.com/testuser', 'quantity' => '888'], '/order');
$o4 = DB::row('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
ok($o4['status'] === 'awaiting_provider' && (float) $o4['refunded_amount'] === 0.0, 'Ambiguous provider error → awaiting_provider (not success, not auto-refund)');
$u->post('/order', ['service_id' => (string) $imp['id'], 'link' => 'https://instagram.com/testuser2', 'quantity' => '100'], '/order');
$o5 = DB::row('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
$n = App\Services\Smm\OrderService::syncStatuses();
ok($n === 2, "Status sync updated $n orders");
$o2 = DB::row('SELECT * FROM orders WHERE id = ?', [$o2['id']]);
$o5 = DB::row('SELECT * FROM orders WHERE id = ?', [$o5['id']]);
ok($o2['status'] === 'completed', 'Even provider id → completed');
ok($o5['status'] === 'partial' && abs((float) $o5['refunded_amount'] - round((float) $o5['charge'] * 50 / 100, 2)) < 0.01, 'Partial → proportional refund of remains');
$a->post('/admin/orders/' . $o4['id'] . '/action', ['act' => 'resend'], '/admin/orders/' . $o4['id']);
ok(DB::value('SELECT status FROM orders WHERE id = ?', [$o4['id']]) === 'awaiting_provider', 'Resend of ambiguous order requires explicit confirmation');

echo "\n== Refund request flow ==\n";
$u->post('/orders/' . $o1['id'] . '/refund', ['reason' => 'Not delivered yet'], '/orders/' . $o1['id']);
$rid = (int) DB::value('SELECT id FROM refunds WHERE order_id = ?', [$o1['id']]);
ok($rid > 0, 'Refund requested');
$b0 = $bal($id);
$a->post("/admin/refunds/$rid", ['decision' => 'approve', 'amount' => '', 'note' => 'ok'], '/admin/refunds');
ok($bal($id) == $b0 + 8100.0 && DB::value('SELECT status FROM orders WHERE id = ?', [$o1['id']]) === 'refunded', 'Refund approved → balance credited, order refunded');
$a->post('/admin/orders/' . $o1['id'] . '/action', ['act' => 'refund', 'amount' => '100'], '/admin/orders/' . $o1['id']);
ok($bal($id) == $b0 + 8100.0, 'Cannot refund more than charged');

echo "\n== Hosting ==\n";
$b0 = $bal($id);
$u->post('/hosting/order/1', ['period' => '1', 'domain' => 'bad domain'], '/hosting/order/1');
ok((int) DB::value('SELECT COUNT(*) FROM hosting_accounts WHERE user_id = ?', [$id]) === 0, 'Invalid domain rejected');
$u->post('/hosting/order/1', ['period' => '3', 'domain' => 'mysite.uz'], '/hosting/order/1');
$acc = DB::row('SELECT * FROM hosting_accounts WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$id]);
ok($acc && $acc['status'] === 'pending' && $bal($id) == $b0 - 54000.0, 'Hosting ordered: pending (not falsely active), charged 3-month price');
$sub = DB::row('SELECT * FROM subscriptions WHERE id = ?', [$acc['subscription_id']]);
ok($sub['status'] === 'pending' && $sub['expires_at'] === null, 'Subscription not started before provisioning');
$h = $u->get('/services/hosting/' . $acc['id']);
ok($u->code === 200, 'Hosting detail page');
$a->post('/admin/hosting-accounts/' . $acc['id'] . '/action', ['act' => 'activate', 'confirm' => '1', 'ip_address' => '10.0.0.5'], '/admin/hosting-accounts/' . $acc['id']);
$sub = DB::row('SELECT * FROM subscriptions WHERE id = ?', [$acc['subscription_id']]);
ok(DB::value('SELECT status FROM hosting_accounts WHERE id = ?', [$acc['id']]) === 'active' && $sub['status'] === 'active' && $sub['expires_at'], 'Admin activation starts subscription');
$b0 = $bal($id);
$u->post('/services/renew/' . $sub['id'], ['months' => '1'], '/services/hosting/' . $acc['id']);
$sub2 = DB::row('SELECT * FROM subscriptions WHERE id = ?', [$sub['id']]);
ok($bal($id) == $b0 - 19000.0 && strtotime($sub2['expires_at']) > strtotime($sub['expires_at']), 'Renewal extends expiry and charges');
$u->post('/services/auto-renew/' . $sub['id'], [], '/services');
ok((int) DB::value('SELECT auto_renew FROM subscriptions WHERE id = ?', [$sub['id']]) === 1, 'Auto-renew toggled');
DB::update('subscriptions', ['expires_at' => date('Y-m-d H:i:s', strtotime('+6 days'))], 'id = :id', ['id' => $sub['id']]);
$stats = App\Services\SubscriptionService::processExpirations();
ok($stats['notices'] >= 1, 'Expiry notice generated by cron');
$a->post("/admin/users/$id/balance", ['amount' => '100000', 'direction' => 'credit', 'note' => 'Test credit'], "/admin/users/$id");
ok((int) DB::value("SELECT COUNT(*) FROM transactions WHERE user_id = ? AND type = 'adjustment' AND admin_id IS NOT NULL", [$id]) === 1, 'Admin balance credit recorded with admin id');
$u->post('/hosting/order/4', ['period' => '1', 'os' => 'Ubuntu 24.04'], '/hosting/order/4');
$vps = DB::row("SELECT * FROM hosting_accounts WHERE user_id = ? AND type = 'vps'", [$id]);
ok($vps && $vps['status'] === 'pending', 'VPS ordered and pending provisioning');
$b0 = $bal($id);
$a->post('/admin/hosting-accounts/' . $vps['id'] . '/action', ['act' => 'fail_refund'], '/admin/hosting-accounts/' . $vps['id']);
ok($bal($id) == $b0 + 89000.0, 'Failed provisioning → refund');

echo "\n== Domains ==\n";
$b0 = $bal($id);
$name = 'huntertest' . random_int(1000, 9999) . '.uz';
$u->post('/domains/order', ['domain' => $name, 'years' => '1', 'action' => 'register'], '/domains');
$d = DB::row('SELECT * FROM domains WHERE name = ?', [$name]);
if ($d) {
    ok($d['status'] === 'pending' && $bal($id) == $b0 - 60000.0, 'Domain ordered: pending registry, charged');
    $u->post('/services/domains/' . $d['id'] . '/nameservers', ['ns1' => 'ns1.cloudflare.com', 'ns2' => 'ns2.cloudflare.com'], '/services/domains/' . $d['id']);
    ok(DB::value('SELECT nameservers FROM domains WHERE id = ?', [$d['id']]) === 'ns1.cloudflare.com,ns2.cloudflare.com', 'Nameservers updated');
    $a->post('/admin/domains/' . $d['id'] . '/action', ['act' => 'activate', 'confirm' => '1'], '/admin/domains/' . $d['id']);
    ok(DB::value('SELECT status FROM domains WHERE id = ?', [$d['id']]) === 'active', 'Domain activated by staff');
} else {
    ok(false, 'Domain order failed: ' . strip_tags((string) json_encode(\App\Core\DB::all('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 1'))));
}
$u->post('/domains/order', ['domain' => $name, 'years' => '1', 'action' => 'register'], '/domains');
ok((int) DB::value('SELECT COUNT(*) FROM domains WHERE name = ?', [$name]) === 1, 'Same domain cannot be ordered twice');

echo "\n== Tickets & notifications ==\n";
$u->post('/tickets', ['subject' => 'Help', 'department' => 'smm', 'priority' => 'high', 'message' => 'My order is slow', 'order_id' => (string) $o2['id']], '/tickets/new', ['attachment' => $png]);
$tk = DB::row('SELECT * FROM support_tickets WHERE user_id = ?', [$id]);
ok($tk && (int) $tk['order_id'] === (int) $o2['id'], 'Ticket created with attachment');
$a->post('/admin/tickets/' . $tk['id'] . '/reply', ['message' => 'We are on it', 'status' => 'answered'], '/admin/tickets/' . $tk['id']);
ok(DB::value('SELECT status FROM support_tickets WHERE id = ?', [$tk['id']]) === 'answered', 'Admin replied');
$h = $u->get('/tickets/' . $tk['id']);
ok(str_contains($h, 'We are on it'), 'User sees staff reply');
$a->post('/admin/notifications', ['target' => 'all', 'type' => 'info', 'title' => 'Broadcast <script>alert(1)</script>', 'body' => 'Hello all'], '/admin/notifications');
$h = $u->get('/notifications');
ok(str_contains($h, 'Broadcast') && !str_contains($h, '<script>alert(1)'), 'Broadcast received, XSS stripped/escaped');
ok(App\Services\Notifier::unreadCount($id) > 0, 'Unread notifications counted');
$u->post('/notifications/read-all', [], '/notifications');
ok(App\Services\Notifier::unreadCount($id) === 0, 'Mark all as read');
$other = new Client('other');
$other->post('/register', ['name' => 'Other', 'email' => 'o' . time() . '@t.uz', 'password' => 'GoodPass123', 'password_confirmation' => 'GoodPass123', 'agree' => '1'], '/register');
$other->get('/orders/' . $o2['id']);
ok($other->code === 404, 'IDOR: other user cannot view my order');
$other->get('/tickets/' . $tk['id']);
ok($other->code === 404, 'IDOR: other user cannot view my ticket');
$other->get('/files?f=' . urlencode($p['receipt_file']));
ok($other->code === 403, 'IDOR: other user cannot view my receipt file');

echo "\n== Profile & sessions ==\n";
$u3 = new Client('user_second_device');
$u3->post('/login', ['email' => $email, 'password' => 'GoodPass123'], '/login');
ok((int) DB::value('SELECT COUNT(*) FROM user_sessions WHERE user_id = ?', [$id]) >= 2, 'Two sessions tracked');
$u->post('/profile/sessions/revoke-others', [], '/profile');
$u3->get('/dashboard');
ok($u3->code === 302, 'Revoked session is logged out');
$u->post('/profile/password', ['current_password' => 'GoodPass123', 'password' => 'NewPass456', 'password_confirmation' => 'NewPass456'], '/profile');
ok(password_verify('NewPass456', (string) DB::value('SELECT password_hash FROM users WHERE id = ?', [$id])), 'Password changed');
$u->get('/receipts/' . DB::value('SELECT uuid FROM payments WHERE id = ?', [$payId]));
ok($u->code === 200, 'Receipt page');

echo "\n== RBAC ==\n";
$a->post('/admin/admins', ['name' => 'Support Agent', 'email' => 'support@hunter.test', 'role_id' => (string) DB::value("SELECT id FROM roles WHERE slug = 'support'"), 'password_hash' => 'SupportPass1', 'is_active' => '1'], '/admin/admins/create');
$s = new Client('support');
$s->post('/admin/login', ['email' => 'support@hunter.test', 'password' => 'SupportPass1'], '/admin/login');
$s->get('/admin/tickets');
ok($s->code === 200, 'Support role can open tickets');
$s->get('/admin/settings');
ok($s->code === 403, 'Support role cannot open settings');
$s->get('/admin/payments');
ok($s->code === 403, 'Support role cannot open payments');
$s->req('POST', '/admin/users/' . $id . '/balance', ['_token' => $s->csrf('/admin/tickets'), 'amount' => '999999', 'direction' => 'credit', 'note' => 'hack']);
ok($s->code === 403, 'Support role cannot change balances');

echo "\n== Cron ==\n";
$out = json_decode($g->get('/cron/run?token=' . config('app.cron_token')), true);
ok(($out['ok'] ?? false) === true, 'HTTP cron runs');

echo "\n== Ledger integrity ==\n";
$sum = (float) DB::value('SELECT COALESCE(SUM(amount),0) FROM transactions WHERE user_id = ?', [$id]);
ok(abs($sum - $bal($id)) < 0.01, 'Sum of ledger = balance (' . money($sum, false) . ')');
$broken = (int) DB::value('SELECT COUNT(*) FROM transactions WHERE ABS(balance_before + amount - balance_after) > 0.001');
ok($broken === 0, 'Every ledger row is consistent');

echo "\nPassed: $pass  Failed: $fail\n";
exit($fail ? 1 : 0);
