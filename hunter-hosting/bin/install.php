<?php
/**
 * Non-interactive installer (CI / SSH deployments).
 *   HH_DB_HOST=localhost HH_DB_NAME=... HH_DB_USER=... HH_DB_PASS=... \
 *   HH_ADMIN_EMAIL=admin@site.uz HH_ADMIN_PASSWORD='LongPass123' HH_APP_URL=https://site.uz \
 *   php bin/install.php [--demo]
 * Refuses to run when config/installed.lock exists.
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { exit(1); }
define('HH_CLI_INSTALL', true);
require dirname(__DIR__) . '/app/bootstrap.php';
use Hunter\Core\{Config, DB};
use Hunter\Services\Installer;

if (is_file(HH_ROOT . '/config/installed.lock')) { fwrite(STDERR, "Already installed (config/installed.lock exists). Nothing done.\n"); exit(1); }
$need = ['HH_DB_NAME', 'HH_DB_USER', 'HH_ADMIN_EMAIL', 'HH_ADMIN_PASSWORD', 'HH_APP_URL'];
foreach ($need as $k) { if (getenv($k) === false || getenv($k) === '') { fwrite(STDERR, "Missing env {$k}\n"); exit(1); } }
$pw = (string) getenv('HH_ADMIN_PASSWORD');
if (strlen($pw) < 10 || !preg_match('/[A-Za-z]/', $pw) || !preg_match('/\d/', $pw)) { fwrite(STDERR, "Admin password must be 10+ chars with letters and digits.\n"); exit(1); }
if (!Installer::requirementsOk()) { fwrite(STDERR, "Server requirements not met.\n"); exit(1); }
$host = getenv('HH_DB_HOST') ?: 'localhost'; $port = (int) (getenv('HH_DB_PORT') ?: 3306);
$pdo = DB::connect($host, (string) getenv('HH_DB_NAME'), (string) getenv('HH_DB_USER'), (string) getenv('HH_DB_PASS'), $port);
DB::setPdo($pdo);
$appUrl = rtrim((string) getenv('HH_APP_URL'), '/');
$cfg = [
    'db_host' => $host, 'db_port' => $port, 'db_name' => (string) getenv('HH_DB_NAME'), 'db_user' => (string) getenv('HH_DB_USER'), 'db_pass' => (string) getenv('HH_DB_PASS'),
    'app_key' => Installer::newKey(), 'app_url' => $appUrl, 'base_path' => rtrim((string) parse_url($appUrl, PHP_URL_PATH), '/'),
    'timezone' => 'Asia/Tashkent', 'default_lang' => 'uz', 'debug' => false, 'trust_proxy' => getenv('HH_TRUST_PROXY') === '1', 'cron_key' => bin2hex(random_bytes(16)),
];
Config::set('app_key', $cfg['app_key']);
Installer::importSchema($pdo);
Installer::createAdmin('Administrator', (string) getenv('HH_ADMIN_EMAIL'), $pw, 'uz');
Installer::seedDefaults('Hunter Hosting');
if (in_array('--demo', $argv, true)) { Installer::seedDemoCatalog(); }
Installer::writeConfig($cfg);
Installer::lock();
echo "Installed. Log in at {$appUrl}/login\n";
