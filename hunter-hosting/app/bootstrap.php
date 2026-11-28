<?php
declare(strict_types=1);

define('HH_ROOT', dirname(__DIR__));
const HH_VERSION = '1.0.0';

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'Hunter\\')) {
        $file = HH_ROOT . '/app/' . str_replace('\\', '/', substr($class, 7)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

require HH_ROOT . '/app/helpers.php';

use Hunter\Core\{Config, Session, I18n};

Config::load();
date_default_timezone_set((string) Config::get('timezone', 'Asia/Tashkent'));

if (Config::get('debug', false)) {
    ini_set('display_errors', '1');
    error_reporting(E_ALL);
} else {
    ini_set('display_errors', '0');
    error_reporting(E_ALL);
}
ini_set('log_errors', '1');
$logDir = HH_ROOT . '/storage/logs';
if (is_dir($logDir) && is_writable($logDir)) {
    ini_set('error_log', $logDir . '/php-error.log');
}

if (PHP_SAPI !== 'cli') {
    Session::start();
}
I18n::init();
