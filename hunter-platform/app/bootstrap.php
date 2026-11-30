<?php
declare(strict_types=1);

/**
 * Hunter Platform bootstrap.
 * Loads configuration, autoloader, error handling, session and language.
 */

define('HUNTER_START', microtime(true));
define('BASE_PATH', dirname(__DIR__));
define('APP_PATH', BASE_PATH . '/app');
define('STORAGE_PATH', BASE_PATH . '/storage');
if (!defined('PUBLIC_PATH')) {
    define('PUBLIC_PATH', BASE_PATH . '/public');
}

if (PHP_VERSION_ID < 80100) {
    http_response_code(500);
    exit('Hunter requires PHP 8.1 or newer.');
}

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = APP_PATH . '/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

require APP_PATH . '/helpers.php';

App\Core\Env::load(BASE_PATH . '/.env');
App\Core\Config::load(BASE_PATH . '/config');

date_default_timezone_set((string) config('app.timezone', 'Asia/Tashkent'));
mb_internal_encoding('UTF-8');

App\Core\ErrorHandler::register((bool) config('app.debug', false));

/** True once the installer has finished. */
function hunter_installed(): bool
{
    return is_file(STORAGE_PATH . '/installed.lock') && is_file(BASE_PATH . '/.env');
}
