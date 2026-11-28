<?php
declare(strict_types=1);

namespace App\Core;

final class Session
{
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $secure = Request::isHttps();
        $savePath = STORAGE_PATH . '/sessions';
        if (is_dir($savePath) && is_writable($savePath)) {
            session_save_path($savePath);
        }
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.cookie_httponly', '1');
        ini_set('session.gc_maxlifetime', (string) (config('app.session_lifetime', 120) * 60));
        session_name('HUNTERSID');
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => Request::basePath() === '' ? '/' : Request::basePath() . '/',
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();

        // Idle timeout
        $now = time();
        $last = $_SESSION['_last'] ?? $now;
        if ($now - $last > config('app.session_lifetime', 120) * 60) {
            $_SESSION = [];
            session_regenerate_id(true);
        }
        $_SESSION['_last'] = $now;

        // Bind session to user agent to make stolen cookies less useful.
        $fp = hash('sha256', Request::userAgent());
        if (isset($_SESSION['_fp']) && !hash_equals($_SESSION['_fp'], $fp)) {
            $_SESSION = [];
            session_regenerate_id(true);
        }
        $_SESSION['_fp'] = $fp;

        // Age out flash data
        $_SESSION['_flash_old'] = $_SESSION['_flash_new'] ?? [];
        $_SESSION['_flash_new'] = [];
    }

    public static function get(string $k, mixed $d = null): mixed
    {
        return $_SESSION[$k] ?? $d;
    }

    public static function put(string $k, mixed $v): void
    {
        $_SESSION[$k] = $v;
    }

    public static function forget(string $k): void
    {
        unset($_SESSION[$k]);
    }

    public static function pull(string $k, mixed $d = null): mixed
    {
        $v = $_SESSION[$k] ?? $d;
        unset($_SESSION[$k]);
        return $v;
    }

    public static function regenerate(): void
    {
        session_regenerate_id(true);
    }

    public static function id(): string
    {
        return session_id();
    }

    public static function flash(string $k, mixed $v): void
    {
        $_SESSION['_flash_new'][$k] = $v;
    }

    public static function getFlash(string $k, mixed $d = null): mixed
    {
        return $_SESSION['_flash_new'][$k] ?? $_SESSION['_flash_old'][$k] ?? $d;
    }

    public static function destroy(): void
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
        }
        session_destroy();
    }
}
