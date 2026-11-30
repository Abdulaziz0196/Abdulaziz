<?php
declare(strict_types=1);

namespace App\Core;

use Throwable;

final class ErrorHandler
{
    private static bool $debug = false;

    public static function register(bool $debug): void
    {
        self::$debug = $debug;
        error_reporting(E_ALL);
        ini_set('display_errors', $debug ? '1' : '0');
        ini_set('log_errors', '1');
        ini_set('error_log', STORAGE_PATH . '/logs/php-error.log');

        set_error_handler(static function (int $no, string $str, string $file, int $line): bool {
            if (!(error_reporting() & $no)) {
                return false;
            }
            throw new \ErrorException($str, 0, $no, $file, $line);
        });
        set_exception_handler([self::class, 'handle']);
    }

    public static function log(Throwable $e): void
    {
        $msg = sprintf("[%s] %s: %s in %s:%d\n%s\n\n", date('c'), $e::class, $e->getMessage(), $e->getFile(), $e->getLine(), $e->getTraceAsString());
        @file_put_contents(STORAGE_PATH . '/logs/app-' . date('Y-m-d') . '.log', $msg, FILE_APPEND | LOCK_EX);
    }

    public static function handle(Throwable $e): void
    {
        self::log($e);
        if (!headers_sent()) {
            http_response_code(500);
        }
        if (PHP_SAPI === 'cli') {
            fwrite(STDERR, $e->getMessage() . "\n" . $e->getTraceAsString() . "\n");
            return;
        }
        if (Request::wantsJson()) {
            header('Content-Type: application/json');
            echo json_encode(['ok' => false, 'error' => self::$debug ? $e->getMessage() : 'Server error']);
            return;
        }
        if (self::$debug) {
            echo '<pre style="padding:20px;background:#111;color:#f88;white-space:pre-wrap">' . htmlspecialchars((string) $e) . '</pre>';
            return;
        }
        try {
            echo View::render('errors/500', [], 'layouts/minimal');
        } catch (Throwable) {
            echo '<h1>500</h1><p>Server error</p>';
        }
    }
}
