<?php
declare(strict_types=1);

/**
 * Hunter web installer (standalone; does not need .env).
 * Steps: 1 requirements → 2 database → 3 site & admin → done.
 */

define('BASE_PATH', dirname(__DIR__));
define('APP_PATH', BASE_PATH . '/app');
define('STORAGE_PATH', BASE_PATH . '/storage');

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = APP_PATH . '/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$LOCK = STORAGE_PATH . '/installed.lock';
$T = require __DIR__ . '/lang.php';
session_name('HUNTER_INSTALL');
session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Strict']);
if (isset($_GET['lang']) && isset($T[$_GET['lang']])) {
    $_SESSION['lang'] = $_GET['lang'];
}
$L = $_SESSION['lang'] ?? 'uz';
$t = static fn (string $k) => $T[$L][$k] ?? $T['en'][$k] ?? $k;
$h = static fn ($v) => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');

if (is_file($LOCK)) {
    http_response_code(403);
    render($t('locked_title'), '<p>' . $h($t('locked_text')) . '</p>', $L, $t);
    exit;
}

if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}
$step = (int) ($_GET['step'] ?? 1);
$error = null;

function render(string $title, string $body, string $L, callable $t): void
{
    $langs = ['uz' => "O'zbekcha", 'ru' => 'Русский', 'en' => 'English'];
    $sw = '';
    foreach ($langs as $c => $n) {
        $sw .= '<a href="?lang=' . $c . '&step=' . (int) ($_GET['step'] ?? 1) . '" style="margin-left:10px;color:' . ($c === $L ? '#fff' : '#8187b0') . '">' . $n . '</a>';
    }
    echo '<!doctype html><html lang="' . $L . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Hunter — ' . htmlspecialchars($title) . '</title>'
        . '<style>body{margin:0;background:#05060d;color:#eef0ff;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background-image:radial-gradient(700px 400px at 80% -10%,rgba(139,92,246,.25),transparent 60%)}'
        . '.w{max-width:620px;margin:0 auto;padding:24px 16px}.c{background:#11142a;border:1px solid rgba(148,120,255,.25);border-radius:20px;padding:22px;box-shadow:0 10px 40px -10px rgba(139,92,246,.4)}'
        . 'h1{font-size:1.5rem;margin:0 0 12px}label{display:block;font-size:.85rem;font-weight:600;color:#c3c7e6;margin:12px 0 6px}input,select{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border-radius:12px;border:1px solid rgba(148,120,255,.2);background:#090b17;color:#fff;font-size:16px}'
        . '.b{display:inline-block;margin-top:18px;background:linear-gradient(135deg,#7c3aed,#a855f7,#d946ef);color:#fff;border:0;border-radius:12px;padding:13px 22px;font-weight:700;font-size:1rem;cursor:pointer;text-decoration:none}'
        . '.ok{color:#4ade80}.bad{color:#f87171}.row{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px dashed rgba(148,120,255,.18);gap:10px}.err{background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);color:#fecaca;padding:12px;border-radius:12px;margin-bottom:12px}'
        . '.steps{display:flex;gap:6px;margin-bottom:16px}.steps span{flex:1;height:4px;border-radius:4px;background:#1c2145}.steps span.on{background:linear-gradient(90deg,#7c3aed,#d946ef)}code{background:#090b17;padding:2px 6px;border-radius:6px;word-break:break-all}.g{display:grid;gap:0 12px;grid-template-columns:1fr}@media(min-width:560px){.g{grid-template-columns:1fr 1fr}}</style></head>'
        . '<body><div class="w"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px"><b style="font-size:1.3rem">⬢ Hunter ' . htmlspecialchars($t('installer')) . '</b><span style="font-size:.85rem">' . $sw . '</span></div><div class="c">' . $body . '</div></div></body></html>';
}

function requirements(): array
{
    $ext = ['pdo_mysql', 'mbstring', 'openssl', 'sodium', 'curl', 'json', 'fileinfo', 'session'];
    $r = ['PHP >= 8.1 (' . PHP_VERSION . ')' => PHP_VERSION_ID >= 80100];
    foreach ($ext as $e) {
        $r['ext: ' . $e] = extension_loaded($e);
    }
    foreach (['storage', 'storage/logs', 'storage/cache', 'storage/uploads', 'storage/sessions'] as $d) {
        $p = BASE_PATH . '/' . $d;
        if (!is_dir($p)) {
            @mkdir($p, 0750, true);
        }
        $r['writable: ' . $d] = is_dir($p) && is_writable($p);
    }
    $r['writable: project root (.env)'] = is_writable(BASE_PATH) || (is_file(BASE_PATH . '/.env') && is_writable(BASE_PATH . '/.env'));
    return $r;
}

/** Split SQL into statements, respecting quotes and -- comments. */
function split_sql(string $sql): array
{
    $out = [];
    $buf = '';
    $len = strlen($sql);
    $q = null;
    for ($i = 0; $i < $len; $i++) {
        $c = $sql[$i];
        if ($q === null && $c === '-' && ($sql[$i + 1] ?? '') === '-') {
            while ($i < $len && $sql[$i] !== "\n") {
                $i++;
            }
            continue;
        }
        if ($q !== null) {
            $buf .= $c;
            if ($c === '\\') {
                $buf .= $sql[++$i] ?? '';
                continue;
            }
            if ($c === $q) {
                if (($sql[$i + 1] ?? '') === $q) {
                    $buf .= $sql[++$i];
                    continue;
                }
                $q = null;
            }
            continue;
        }
        if ($c === "'" || $c === '"' || $c === '`') {
            $q = $c;
            $buf .= $c;
            continue;
        }
        if ($c === ';') {
            if (trim($buf) !== '') {
                $out[] = trim($buf);
            }
            $buf = '';
            continue;
        }
        $buf .= $c;
    }
    if (trim($buf) !== '') {
        $out[] = trim($buf);
    }
    return $out;
}

function db_connect(array $d): PDO
{
    $pdo = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $d['host'], (int) $d['port'], $d['name']), $d['user'], $d['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 8]);
    $ver = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
    if (stripos($ver, 'mariadb') === false && version_compare($ver, '5.7.0', '<')) {
        throw new RuntimeException('MySQL 5.7+ or MariaDB 10.3+ required (found ' . $ver . ')');
    }
    return $pdo;
}

$csrfOk = static fn () => isset($_POST['csrf']) && hash_equals($_SESSION['csrf'], (string) $_POST['csrf']);
$csrf = '<input type="hidden" name="csrf" value="' . $h($_SESSION['csrf']) . '">';
$bar = static fn (int $n) => '<div class="steps">' . str_repeat('<span class="on"></span>', $n) . str_repeat('<span></span>', 3 - $n) . '</div>';

// ---------- Step 2: database ----------
if ($step === 2 && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!$csrfOk()) {
        $error = 'CSRF';
    } else {
        $db = ['host' => trim((string) $_POST['host']), 'port' => (int) ($_POST['port'] ?: 3306), 'name' => trim((string) $_POST['name']), 'user' => trim((string) $_POST['user']), 'pass' => (string) $_POST['pass']];
        try {
            $pdo = db_connect($db);
            $exists = (bool) $pdo->query("SHOW TABLES LIKE 'settings'")->fetchColumn();
            if ($exists && (int) $pdo->query('SELECT COUNT(*) FROM settings')->fetchColumn() > 0) {
                throw new RuntimeException($t('db_not_empty'));
            }
            $_SESSION['db'] = $db;
            header('Location: ?step=3');
            exit;
        } catch (Throwable $e) {
            $error = $t('db_failed') . ': ' . $e->getMessage();
        }
    }
}

// ---------- Step 3: install ----------
if ($step === 3 && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!$csrfOk() || empty($_SESSION['db'])) {
        $error = 'Session expired. Start again.';
    } else {
        $url = rtrim(trim((string) $_POST['app_url']), '/');
        $email = mb_strtolower(trim((string) $_POST['admin_email']));
        $pass = (string) $_POST['admin_password'];
        $name = trim((string) $_POST['admin_name']);
        $site = trim((string) $_POST['site_name']) ?: 'Hunter';
        $lang = in_array($_POST['default_lang'] ?? '', ['uz', 'ru', 'en'], true) ? $_POST['default_lang'] : 'uz';
        $adminPath = preg_match('/^[a-z0-9\-]{3,40}$/', (string) ($_POST['admin_path'] ?? '')) ? $_POST['admin_path'] : 'admin';
        if (!filter_var($url, FILTER_VALIDATE_URL)) {
            $error = $t('bad_url');
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $error = $t('bad_email');
        } elseif (strlen($pass) < 10 || !preg_match('/[A-Za-z]/', $pass) || !preg_match('/\d/', $pass)) {
            $error = $t('weak_password');
        } elseif ($pass !== (string) $_POST['admin_password_confirmation']) {
            $error = $t('password_mismatch');
        } elseif ($name === '') {
            $error = $t('name_required');
        } else {
            try {
                $db = $_SESSION['db'];
                $pdo = db_connect($db);
                foreach (['schema.sql', 'seed.sql'] as $f) {
                    foreach (split_sql((string) file_get_contents(BASE_PATH . '/database/' . $f)) as $stmt) {
                        $pdo->exec($stmt);
                    }
                }
                $pdo->beginTransaction();
                $roleId = (int) $pdo->query("SELECT id FROM roles WHERE slug = 'super-admin'")->fetchColumn();
                $st = $pdo->prepare('INSERT INTO admins (role_id, name, email, password_hash) VALUES (?, ?, ?, ?)');
                $st->execute([$roleId, $name, $email, password_hash($pass, PASSWORD_DEFAULT)]);
                $up = $pdo->prepare('INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)');
                $up->execute(['site_name', $site]);
                $up->execute(['default_lang', $lang]);
                $up->execute(['support_email', $email]);
                $up->execute(['mail_from_name', $site]);
                $pdo->commit();

                $https = str_starts_with($url, 'https://');
                $env = [
                    'APP_NAME' => $site, 'APP_ENV' => 'production', 'APP_DEBUG' => false, 'APP_URL' => $url,
                    'APP_KEY' => base64_encode(random_bytes(32)), 'APP_TIMEZONE' => 'Asia/Tashkent', 'ADMIN_PATH' => $adminPath,
                    'CRON_TOKEN' => bin2hex(random_bytes(20)), 'SESSION_LIFETIME' => 120, 'FORCE_HTTPS' => $https,
                    'DB_HOST' => $db['host'], 'DB_PORT' => $db['port'], 'DB_DATABASE' => $db['name'], 'DB_USERNAME' => $db['user'], 'DB_PASSWORD' => $db['pass'],
                ];
                if (!App\Core\Env::write(BASE_PATH . '/.env', $env)) {
                    throw new RuntimeException($t('env_failed'));
                }
                file_put_contents(STORAGE_PATH . '/installed.lock', date('c'));
                $_SESSION['done'] = ['url' => $url, 'admin' => $url . '/' . $adminPath, 'cron' => $env['CRON_TOKEN'], 'email' => $email];
                unset($_SESSION['db']);
                header('Location: ?step=4');
                exit;
            } catch (Throwable $e) {
                if (isset($pdo) && $pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                $error = $t('install_failed') . ': ' . $e->getMessage();
            }
        }
    }
}

$err = $error ? '<div class="err">' . $h($error) . '</div>' : '';

if ($step === 1) {
    $req = requirements();
    $ok = !in_array(false, $req, true);
    $rows = '';
    foreach ($req as $k => $v) {
        $rows .= '<div class="row"><span>' . $h($k) . '</span><b class="' . ($v ? 'ok' : 'bad') . '">' . ($v ? '✓' : '✗') . '</b></div>';
    }
    render($t('step1'), $bar(1) . '<h1>' . $h($t('step1')) . '</h1>' . $rows . ($ok ? '<a class="b" href="?step=2">' . $h($t('next')) . ' →</a>' : '<p class="bad">' . $h($t('fix_requirements')) . '</p><a class="b" href="?step=1">' . $h($t('recheck')) . '</a>'), $L, $t);
} elseif ($step === 2) {
    $d = $_SESSION['db'] ?? ['host' => 'localhost', 'port' => 3306, 'name' => '', 'user' => ''];
    $v = static fn ($k) => $h($_POST[$k] ?? $d[$k] ?? '');
    render($t('step2'), $bar(2) . '<h1>' . $h($t('step2')) . '</h1>' . $err . '<p style="color:#8187b0;font-size:.9rem">' . $h($t('db_hint')) . '</p>
      <form method="post" action="?step=2">' . $csrf . '<div class="g">
      <div><label>' . $h($t('db_host')) . '</label><input name="host" value="' . $v('host') . '" required></div>
      <div><label>' . $h($t('db_port')) . '</label><input name="port" type="number" value="' . $v('port') . '"></div>
      <div><label>' . $h($t('db_name')) . '</label><input name="name" value="' . $v('name') . '" required></div>
      <div><label>' . $h($t('db_user')) . '</label><input name="user" value="' . $v('user') . '" required autocomplete="off"></div></div>
      <label>' . $h($t('db_pass')) . '</label><input name="pass" type="password" autocomplete="new-password">
      <button class="b">' . $h($t('test_connect')) . ' →</button></form>', $L, $t);
} elseif ($step === 3) {
    if (empty($_SESSION['db'])) {
        header('Location: ?step=2');
        exit;
    }
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    $guess = $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $dir;
    $v = static fn ($k, $def = '') => $h($_POST[$k] ?? $def);
    render($t('step3'), $bar(3) . '<h1>' . $h($t('step3')) . '</h1>' . $err . '<form method="post" action="?step=3">' . $csrf . '
      <label>' . $h($t('app_url')) . '</label><input name="app_url" value="' . $v('app_url', $guess) . '" required>
      <div class="g"><div><label>' . $h($t('site_name')) . '</label><input name="site_name" value="' . $v('site_name', 'Hunter') . '"></div>
      <div><label>' . $h($t('default_lang')) . '</label><select name="default_lang"><option value="uz">O\'zbekcha</option><option value="ru">Русский</option><option value="en">English</option></select></div></div>
      <label>' . $h($t('admin_path')) . '</label><input name="admin_path" value="' . $v('admin_path', 'admin') . '" pattern="[a-z0-9\-]{3,40}">
      <hr style="border:0;border-top:1px solid rgba(148,120,255,.2);margin:18px 0 4px">
      <label>' . $h($t('admin_name')) . '</label><input name="admin_name" value="' . $v('admin_name') . '" required>
      <label>' . $h($t('admin_email')) . '</label><input name="admin_email" type="email" value="' . $v('admin_email') . '" required>
      <div class="g"><div><label>' . $h($t('admin_password')) . '</label><input name="admin_password" type="password" required minlength="10" autocomplete="new-password"></div>
      <div><label>' . $h($t('admin_password2')) . '</label><input name="admin_password_confirmation" type="password" required autocomplete="new-password"></div></div>
      <p style="color:#8187b0;font-size:.82rem">' . $h($t('password_rule')) . '</p>
      <button class="b">' . $h($t('install')) . ' →</button></form>', $L, $t);
} elseif ($step === 4 && !empty($_SESSION['done'])) {
    $d = $_SESSION['done'];
    $cronCli = '*/5 * * * * php ' . BASE_PATH . '/cron/cron.php >/dev/null 2>&1';
    render($t('done'), '<h1 class="ok">✓ ' . $h($t('done')) . '</h1><p>' . $h($t('done_text')) . '</p>
      <div class="row"><span>' . $h($t('site')) . '</span><a style="color:#c084fc" href="' . $h($d['url']) . '">' . $h($d['url']) . '</a></div>
      <div class="row"><span>' . $h($t('admin_panel')) . '</span><a style="color:#c084fc" href="' . $h($d['admin']) . '">' . $h($d['admin']) . '</a></div>
      <div class="row"><span>' . $h($t('admin_email')) . '</span><span>' . $h($d['email']) . '</span></div>
      <p style="margin-top:18px"><b>' . $h($t('cron_title')) . '</b></p><p><code>' . $h($cronCli) . '</code></p>
      <p style="color:#8187b0;font-size:.85rem">' . $h($t('cron_http')) . '<br><code>' . $h($d['url'] . '/cron/run?token=' . $d['cron']) . '</code></p>
      <p class="bad" style="font-size:.9rem">' . $h($t('delete_installer')) . '</p>
      <a class="b" href="' . $h($d['admin']) . '">' . $h($t('open_admin')) . ' →</a>', $L, $t);
    session_destroy();
} else {
    header('Location: ?step=1');
}
