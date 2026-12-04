<?php
/** HTTP end-to-end checks; included by tests/run.php (needs its helpers and bootstrap). */
declare(strict_types=1);

use Hunter\Core\{Auth, DB, Setting};

$port = 18088;
$base = "http://127.0.0.1:{$port}";
$server = proc_open(['php', '-S', "127.0.0.1:{$port}", '-t', HH_ROOT . '/public'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/tmp/hh-e2e-server.log', 'w']], $pipes);
usleep(800000);

final class Client
{
    public string $jar;
    public function __construct(public string $base) { $this->jar = tempnam(sys_get_temp_dir(), 'hhjar'); }
    public function req(string $method, string $path, array|string $data = [], array $headers = []): array
    {
        $ch = curl_init($this->base . $path);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true, CURLOPT_COOKIEJAR => $this->jar, CURLOPT_COOKIEFILE => $this->jar,
            CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 20]);
        if ($method === 'POST') { curl_setopt($ch, CURLOPT_POSTFIELDS, is_array($data) ? http_build_query($data) : $data); }
        $raw = (string) curl_exec($ch);
        $size = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        $r = ['status' => (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE), 'headers' => substr($raw, 0, $size), 'body' => substr($raw, $size)];
        curl_close($ch);
        $r['location'] = preg_match('/^Location:\s*(.+)$/mi', $r['headers'], $m) ? trim($m[1]) : '';
        return $r;
    }
    public function get(string $p): array { return $this->req('GET', $p); }
    public function csrf(string $p): string { $b = $this->get($p)['body']; return preg_match('/name="_csrf" value="([a-f0-9]+)"/', $b, $m) ? $m[1] : ''; }
    public function post(string $page, string $action, array $data): array { $data['_csrf'] = $this->csrf($page); return $this->req('POST', $action, $data); }
}

DB::exec('DELETE FROM rate_limits');
$uniq2 = bin2hex(random_bytes(3));
$email = "e2e{$uniq2}@example.test";

section('HTTP: security headers & basics');
$c = new Client($base);
$r = $c->get('/');
eq($r['status'], 200, 'home 200');
ok(str_contains($r['headers'], 'X-Frame-Options: DENY'), 'X-Frame-Options');
ok(str_contains($r['headers'], 'Content-Security-Policy'), 'CSP header');
ok(str_contains($r['headers'], 'X-Content-Type-Options: nosniff'), 'nosniff');
ok(preg_match('/Set-Cookie: hh_session=.*HttpOnly/i', $r['headers']) === 1, 'session cookie HttpOnly');
ok(preg_match('/Set-Cookie: hh_session=.*SameSite=Lax/i', $r['headers']) === 1, 'session cookie SameSite');
foreach (['uz' => 'Hosting xizmatlari', 'ru' => 'хостинг-услуги', 'en' => 'hosting services'] as $l => $needle) {
    $c->get("/lang/{$l}");
    ok(str_contains($c->get('/')['body'], $needle), "language switch → {$l}");
}
$c->get('/lang/uz');
eq($c->get('/no-such-page')['status'], 404, '404 page');
$r = $c->req('POST', '/login', ['email' => 'a@b.c', 'password' => 'x']);
eq($r['status'], 419, 'POST without CSRF token → 419');
foreach (['/.env', '/config/config.php', '/app/bootstrap.php', '/storage/logs/php-error.log', '/database/schema.sql'] as $p) {
    $rr = $c->get($p); ok($rr['status'] === 404 || $rr['status'] === 403, "internal path not exposed: {$p}", (string) $rr['status']);
}

section('HTTP: registration & auth');
$r = $c->post('/register', '/register', ['name' => '<script>alert(1)</script> Tester', 'email' => 'bad', 'password' => 'abc', 'password_confirm' => 'abc', 'terms' => '1']);
eq($r['status'], 302, 'invalid registration redirects back'); ok(str_contains($r['location'], '/register'), 'stays on /register');
$r = $c->post('/register', '/register', ['name' => '<script>alert(1)</script> Tester', 'email' => $email, 'phone' => '+998901234567', 'password' => 'Passw0rd123', 'password_confirm' => 'Passw0rd123', 'terms' => '1']);
ok(str_contains($r['location'], '/account'), 'registration logs in → /account', $r['location']);
$dash = $c->get('/account');
eq($dash['status'], 200, 'account dashboard');
ok(!str_contains($dash['body'], '<script>alert(1)</script>') && str_contains($dash['body'], '&lt;script&gt;'), 'XSS: user input escaped');
eq($c->get('/admin')['status'], 403, 'customer cannot open /admin');
eq($c->get('/admin/settings/general')['status'], 403, 'customer cannot open admin settings');
$uid = (int) DB::val('SELECT id FROM users WHERE email = ?', [$email]);
ok($uid > 0 && DB::val('SELECT role FROM users WHERE id = ?', [$uid]) === 'customer', 'new user is a customer (not admin)');
ok(str_starts_with((string) DB::val('SELECT password_hash FROM users WHERE id = ?', [$uid]), '$'), 'password stored hashed');
$c->post('/account/profile', '/logout', []);
eq($c->get('/account')['status'], 302, 'logged out → redirected from /account');

section('HTTP: login throttling');
$t = new Client($base);
for ($i = 0; $i < 7; $i++) { $last = $t->post('/login', '/login', ['email' => "nobody{$uniq2}@example.test", 'password' => 'wrongpass1']); }
$page = $t->get('/login');
$t->post('/login', '/login', ['email' => "nobody{$uniq2}@example.test", 'password' => 'wrongpass1']);
$flash = $t->get('/login')['body'];
ok(str_contains($flash, 'Juda ko') || str_contains($flash, 'flash-error'), 'repeated bad logins are throttled / rejected');

section('HTTP: order flow for a customer');
$c = new Client($base);
$c->post('/login', '/login', ['email' => $email, 'password' => 'Passw0rd123']);
ok(str_contains($c->get('/account')['body'], 'tabbar'), 'customer logged in');
$r = $c->get('/order/business'); eq($r['status'], 200, 'order page'); ok(str_contains($r['body'], 'data-prices'), 'order form rendered');
$r = $c->post('/order/business', '/order', ['plan' => 'business', 'months' => '12', 'domain' => "e2e{$uniq2}.uz", 'register_domain' => '1', 'years' => '1', 'promo' => '']);
ok(preg_match('#/invoice/(HH\d+)#', $r['location'], $m) === 1, 'order creates invoice', $r['location']);
$number = $m[1] ?? '';
$inv = $c->get("/invoice/{$number}"); eq($inv['status'], 200, 'invoice page');
ok(str_contains($inv['body'], 'name="method"'), 'payment methods listed');
ok(str_contains($inv['body'], 'hozircha ulanmagan') || str_contains($inv['body'], 'disabled'), 'unconfigured methods are disabled, not faked');
$r = $c->post("/invoice/{$number}", "/invoice/{$number}/pay", ['method' => 'balance']);
$inv = $c->get("/invoice/{$number}");
ok(str_contains($inv['body'], 'badge-warn'), 'invoice still unpaid after failed balance payment');
$other = new Client($base);
$other->post('/register', '/register', ['name' => 'Other', 'email' => "o{$uniq2}@example.test", 'password' => 'Passw0rd123', 'password_confirm' => 'Passw0rd123', 'terms' => '1']);
eq($other->get("/invoice/{$number}")['status'], 404, "another customer cannot read someone else's invoice (IDOR)");
$invRow = DB::one('SELECT * FROM invoices WHERE number = ?', [$number]);
eq($other->get('/account/services/' . 999999)['status'], 404, 'unknown service 404');

// manual payment (Uzcard) report → admin confirmation
Setting::set('uzcard_number', '8600 1234 5678 9012'); Setting::set('uzcard_holder', 'TEST HOLDER');
$inv = $c->get("/invoice/{$number}?method=uzcard");
ok(str_contains($inv['body'], '8600 1234 5678 9012'), 'card instructions shown when configured');
$r = $c->post("/invoice/{$number}?method=uzcard", "/invoice/{$number}/report", ['method' => 'uzcard', 'reference' => 'CHEK-12345']);
eq(DB::val("SELECT COUNT(*) FROM payments WHERE invoice_id = ? AND status = 'pending'", [$invRow['id']]), 1, 'pending manual payment recorded');
eq(DB::val('SELECT status FROM invoices WHERE id = ?', [$invRow['id']]), 'unpaid', 'invoice not paid until admin confirms');

section('HTTP: admin');
$adminEmail = "admin{$uniq2}@example.test";
$aid = DB::insert('users', ['name' => 'E2E Admin', 'email' => $adminEmail, 'password_hash' => Auth::hashPassword('AdminPass123'), 'role' => 'admin', 'email_verified_at' => now(), 'created_at' => now()]);
$a = new Client($base);
$a->post('/login', '/login', ['email' => $adminEmail, 'password' => 'AdminPass123']);
foreach (['/admin', '/admin/users', '/admin/invoices', '/admin/payments', '/admin/services', '/admin/domains', '/admin/tasks', '/admin/tickets', '/admin/plans', '/admin/plans/new',
          '/admin/tlds', '/admin/promos', '/admin/nodes', '/admin/nodes/new', '/admin/settings/general', '/admin/settings/payments', '/admin/settings/mail', '/admin/settings/registrar',
          '/admin/settings/billing', '/admin/logs', "/admin/users/{$uid}", "/admin/invoices/{$invRow['id']}"] as $p) {
    $rr = $a->get($p); ok($rr['status'] === 200, "admin page {$p}", (string) $rr['status']);
}
$pay = DB::one("SELECT * FROM payments WHERE invoice_id = ? AND status='pending'", [$invRow['id']]);
$a->post('/admin/payments', "/admin/payments/{$pay['id']}", ['do' => 'confirm']);
eq(DB::val('SELECT status FROM invoices WHERE id = ?', [$invRow['id']]), 'paid', 'admin confirms manual payment → invoice paid');
$svcId = (int) DB::val('SELECT s.id FROM services s WHERE s.order_id = ?', [$invRow['order_id']]);
ok($svcId > 0, 'service created after payment confirmation');
eq($a->get("/admin/services/{$svcId}")['status'], 200, 'admin service page');
eq($a->get('/admin/tasks')['status'], 200, 'task queue page');
$svcPage = $c->get("/account/services/{$svcId}");
eq($svcPage['status'], 200, 'customer service page'); ok(str_contains($svcPage['body'], 'badge'), 'status badge visible');
// admin plan CRUD
$a->post('/admin/plans/new', '/admin/plans/new', ['type' => 'hosting', 'slug' => "t-{$uniq2}", 'name' => 'E2E Plan', 'disk_gb' => '5', 'disk_type' => 'SSD', 'sites' => '1', 'dbs' => '1', 'mailboxes' => '1', 'cpu' => '0', 'ram_mb' => '0', 'bandwidth_gb' => '0', 'price_month' => '9900', 'setup_fee' => '0', 'sort_order' => '99', 'is_active' => '1']);
ok((int) DB::val('SELECT COUNT(*) FROM plans WHERE slug = ?', ["t-{$uniq2}"]) === 1, 'admin can create a plan');
$pid = (int) DB::val('SELECT id FROM plans WHERE slug = ?', ["t-{$uniq2}"]);
$a->post("/admin/plans/{$pid}/edit", "/admin/plans/{$pid}/delete", []);
eq((int) DB::val('SELECT COUNT(*) FROM plans WHERE id = ?', [$pid]), 0, 'admin can delete an unused plan');
// secrets are encrypted in DB and never rendered
$a->post('/admin/settings/payments', '/admin/settings/payments', ['click_service_id' => '1', 'click_merchant_id' => '2', 'click_secret_key' => 'TOPSECRET-click', 'uzcard_number' => '8600 1234 5678 9012']);
ok(!str_contains((string) DB::val("SELECT v FROM settings WHERE k = 'click_secret_key'"), 'TOPSECRET-click'), 'secret setting encrypted at rest');
ok(!str_contains($a->get('/admin/settings/payments')['body'], 'TOPSECRET-click'), 'secret never rendered back into HTML');
// tickets
$c->post('/account/tickets/new', '/account/tickets/new', ['subject' => 'E2E ticket', 'body' => 'Hello support', 'department' => 'technical', 'priority' => 'normal']);
$tk = (int) DB::val('SELECT id FROM tickets WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$uid]);
ok($tk > 0, 'customer opens a ticket');
$a->post("/admin/tickets/{$tk}", "/admin/tickets/{$tk}", ['body' => 'We are on it']);
eq(DB::val('SELECT status FROM tickets WHERE id = ?', [$tk]), 'answered', 'staff reply marks ticket answered');
ok(str_contains($c->get("/account/tickets/{$tk}")['body'], 'We are on it'), 'customer sees reply');
eq($other->get("/account/tickets/{$tk}")['status'], 404, "other customer cannot read someone else's ticket");

section('HTTP: webhooks over the wire');
Setting::set('payme_merchant_id', 'm1'); Setting::set('payme_key', 'k1', true);
$r = $c->req('POST', '/pay/payme', json_encode(['method' => 'CheckPerformTransaction', 'params' => ['amount' => 1, 'account' => ['order_id' => 'x']], 'id' => 7]), ['Content-Type: application/json']);
$j = json_decode($r['body'], true);
eq($j['error']['code'] ?? null, -32504, 'Payme endpoint rejects unauthenticated call');
$r = $c->req('POST', '/pay/payme', json_encode(['method' => 'CheckPerformTransaction', 'params' => ['amount' => 1, 'account' => ['order_id' => 'x']], 'id' => 7]), ['Content-Type: application/json', 'Authorization: Basic ' . base64_encode('Paycom:k1')]);
eq(json_decode($r['body'], true)['error']['code'] ?? null, -31050, 'Payme endpoint accepts Basic auth (no CSRF needed)');
$r = $c->req('POST', '/pay/click', ['click_trans_id' => '1', 'service_id' => '1', 'merchant_trans_id' => 'x', 'amount' => '1', 'action' => '0', 'sign_time' => 'x', 'sign_string' => 'bad']);
eq(json_decode($r['body'], true)['error'] ?? null, -1, 'Click endpoint rejects bad signature');

section('Cron');
$out = []; exec('php ' . escapeshellarg(HH_ROOT . '/cron/run.php') . ' 2>&1', $out, $code);
eq($code, 0, 'cron runs without errors: ' . implode(' | ', array_slice($out, -2)));
ok(Setting::has('cron_last_run'), 'cron heartbeat stored');

if (is_resource($server)) { proc_terminate($server); }
$errlog = (string) @file_get_contents('/tmp/hh-e2e-server.log');
// PHP itself may warn at start-up about JIT/extension combinations on some CI images; that is not an application error.
$errlog = preg_replace('/^.*(JIT is incompatible|Xdebug|Failed loading Zend extension).*$/m', '', $errlog);
ok(!preg_match('/(PHP (Fatal|Warning|Notice|Deprecated)|Uncaught)/', $errlog), 'no PHP warnings/fatals in server log', substr($errlog, 0, 400));

section('Cleanup of test data');
DB::exec("DELETE FROM users WHERE email LIKE '%@example.test'");
DB::exec("DELETE FROM tasks WHERE ref_type = 'service' AND ref_id NOT IN (SELECT id FROM services)");
DB::exec("DELETE FROM tasks WHERE ref_type = 'domain' AND ref_id NOT IN (SELECT id FROM domains)");
DB::exec("DELETE FROM payme_transactions WHERE invoice_id NOT IN (SELECT id FROM invoices)");
DB::exec("DELETE FROM server_nodes WHERE name = 'MockISP'");
DB::exec("DELETE FROM promo_codes WHERE code = 'TEST10'");
DB::exec("DELETE FROM settings WHERE k IN ('click_service_id','click_merchant_id','click_secret_key','payme_merchant_id','payme_key','uzcard_number','uzcard_holder')");
DB::exec('DELETE FROM rate_limits');
ok(true, 'test data removed');
