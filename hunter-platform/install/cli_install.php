<?php
declare(strict_types=1);

/**
 * Non-interactive installer for development / Codespaces.
 * Env: HUNTER_DB_PASS (required), HUNTER_DB_HOST, HUNTER_DB_NAME, HUNTER_DB_USER, HUNTER_APP_URL,
 *      HUNTER_ADMIN_EMAIL, HUNTER_ADMIN_PASSWORD (random if empty; written to .codespace-admin.txt)
 * Never use on production: use the web installer (public/install.php) there.
 */
if (PHP_SAPI !== 'cli') {
    exit(1);
}
define('BASE_PATH', dirname(__DIR__));
define('APP_PATH', BASE_PATH . '/app');
define('STORAGE_PATH', BASE_PATH . '/storage');
spl_autoload_register(static function (string $c): void {
    if (str_starts_with($c, 'App\\')) {
        $f = APP_PATH . '/' . str_replace('\\', '/', substr($c, 4)) . '.php';
        is_file($f) && require $f;
    }
});
if (is_file(STORAGE_PATH . '/installed.lock')) {
    echo "Already installed.\n";
    exit(0);
}
$host = getenv('HUNTER_DB_HOST') ?: 'localhost';
$name = getenv('HUNTER_DB_NAME') ?: 'hunter';
$user = getenv('HUNTER_DB_USER') ?: 'hunter';
$pass = (string) getenv('HUNTER_DB_PASS');
$pdo = new PDO("mysql:host=$host;dbname=$name;charset=utf8mb4", $user, $pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

$cs = getenv('CODESPACE_NAME');
$url = getenv('HUNTER_APP_URL') ?: ($cs ? 'https://' . $cs . '-8080.' . (getenv('GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN') ?: 'app.github.dev') : 'http://127.0.0.1:8080');
$email = getenv('HUNTER_ADMIN_EMAIL') ?: 'admin@hunter.test';
$adminPass = getenv('HUNTER_ADMIN_PASSWORD') ?: bin2hex(random_bytes(6)) . 'A1';

foreach (['schema.sql', 'seed.sql'] as $f) {
    $sql = (string) file_get_contents(BASE_PATH . '/database/' . $f);
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);
    // statements never contain ";" inside strings in our SQL files except seed JSON-free text; split safely on ";\n"
    foreach (preg_split('/;\s*\n/', $sql) as $stmt) {
        if (trim($stmt) !== '') {
            $pdo->exec($stmt);
        }
    }
}
$roleId = (int) $pdo->query("SELECT id FROM roles WHERE slug = 'super-admin'")->fetchColumn();
$pdo->prepare('INSERT INTO admins (role_id, name, email, password_hash) VALUES (?, ?, ?, ?)')->execute([$roleId, 'Admin', $email, password_hash($adminPass, PASSWORD_DEFAULT)]);
$pdo->prepare("UPDATE settings SET value = ? WHERE `key` = 'support_email'")->execute([$email]);

App\Core\Env::write(BASE_PATH . '/.env', [
    'APP_NAME' => 'Hunter', 'APP_ENV' => 'local', 'APP_DEBUG' => false, 'APP_URL' => $url, 'APP_KEY' => base64_encode(random_bytes(32)),
    'APP_TIMEZONE' => 'Asia/Tashkent', 'ADMIN_PATH' => 'admin', 'CRON_TOKEN' => bin2hex(random_bytes(20)), 'SESSION_LIFETIME' => 120, 'FORCE_HTTPS' => false,
    'DB_HOST' => $host, 'DB_PORT' => 3306, 'DB_DATABASE' => $name, 'DB_USERNAME' => $user, 'DB_PASSWORD' => $pass,
]);
file_put_contents(STORAGE_PATH . '/installed.lock', date('c'));
$note = "Site:  $url\nAdmin: $url/admin\nEmail: $email\nParol: $adminPass\n";
file_put_contents(BASE_PATH . '/.codespace-admin.txt', $note);
@chmod(BASE_PATH . '/.codespace-admin.txt', 0600);
echo "\n=== Hunter installed ===\n$note";
