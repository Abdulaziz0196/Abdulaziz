<?php
declare(strict_types=1);

namespace App\Core;

final class Request
{
    public static function method(): string
    {
        return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    }

    public static function isPost(): bool
    {
        return self::method() === 'POST';
    }

    /** Request path relative to the application base (always starts with "/"). */
    public static function path(): string
    {
        if (isset($_GET['_route']) && is_string($_GET['_route'])) {
            $path = $_GET['_route'];
        } else {
            $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
            $base = self::basePath();
            if ($base !== '' && str_starts_with($path, $base)) {
                $path = substr($path, strlen($base));
            }
            if (str_starts_with($path, '/index.php')) {
                $path = substr($path, 10);
            }
        }
        $path = '/' . trim($path, '/');
        return $path;
    }

    /** Sub-directory the app is served from ("" when at the domain root). */
    public static function basePath(): string
    {
        $script = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
        $dir = rtrim(str_replace('\\', '/', dirname($script)), '/');
        return $dir === '/' || $dir === '.' ? '' : $dir;
    }

    public static function input(string $key, mixed $default = null): mixed
    {
        $v = $_POST[$key] ?? $_GET[$key] ?? $default;
        return is_string($v) ? trim($v) : $v;
    }

    public static function str(string $key, string $default = ''): string
    {
        $v = self::input($key, $default);
        return is_scalar($v) ? (string) $v : $default;
    }

    public static function int(string $key, int $default = 0): int
    {
        $v = self::input($key, $default);
        return is_numeric($v) ? (int) $v : $default;
    }

    public static function float(string $key, float $default = 0.0): float
    {
        $v = self::input($key, $default);
        $v = is_string($v) ? str_replace([' ', ','], ['', '.'], $v) : $v;
        return is_numeric($v) ? (float) $v : $default;
    }

    public static function bool(string $key): bool
    {
        return in_array(self::input($key), ['1', 'on', 'true', 1, true], true);
    }

    public static function all(): array
    {
        return array_merge($_GET, $_POST);
    }

    public static function raw(): string
    {
        return (string) file_get_contents('php://input');
    }

    public static function ip(): string
    {
        // Only REMOTE_ADDR is trusted. Set TRUSTED_PROXY=1 in .env behind Cloudflare/proxy.
        $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
        if (env('TRUSTED_PROXY', false)) {
            $fwd = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
            $first = trim(explode(',', (string) $fwd)[0]);
            if (filter_var($first, FILTER_VALIDATE_IP)) {
                $ip = $first;
            }
        }
        return $ip;
    }

    public static function userAgent(): string
    {
        return mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 250);
    }

    public static function isHttps(): bool
    {
        return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['SERVER_PORT'] ?? '') === '443')
            || (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https');
    }

    public static function wantsJson(): bool
    {
        return str_contains((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json')
            || strtolower((string) ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '')) === 'xmlhttprequest';
    }

    public static function header(string $name): ?string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        if ($name === 'Authorization') {
            $v = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
            if ($v === null && function_exists('getallheaders')) {
                foreach (getallheaders() as $k => $hv) {
                    if (strcasecmp($k, 'Authorization') === 0) {
                        $v = $hv;
                    }
                }
            }
            return $v;
        }
        return $_SERVER[$key] ?? null;
    }
}
