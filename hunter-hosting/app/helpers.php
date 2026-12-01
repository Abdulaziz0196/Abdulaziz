<?php
declare(strict_types=1);

use Hunter\Core\{Config, I18n, Session, Csrf, Auth};

function e(mixed $v): string
{
    return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function t(string $key, array $replace = [], ?string $lang = null): string
{
    return I18n::t($key, $replace, $lang);
}

function base_path(): string
{
    return rtrim((string) Config::get('base_path', ''), '/');
}

function url(string $path = ''): string
{
    return base_path() . '/' . ltrim($path, '/');
}

function abs_url(string $path = ''): string
{
    $base = rtrim((string) Config::get('app_url', ''), '/');
    if ($base === '') {
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
        $base = ($https ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost') . base_path();
    }
    return $base . '/' . ltrim($path, '/');
}

function asset(string $path): string
{
    $file = HH_ROOT . '/public/assets/' . ltrim($path, '/');
    $v = is_file($file) ? filemtime($file) : 1;
    return url('assets/' . ltrim($path, '/')) . '?v=' . $v;
}

function redirect(string $to, int $code = 302): never
{
    if (!preg_match('#^https?://#i', $to)) {
        $to = url($to);
    }
    header('Location: ' . $to, true, $code);
    exit;
}

function money(float|int|string|null $n): string
{
    return number_format((float) $n, 0, '.', ' ');
}

function csrf_field(): string
{
    return '<input type="hidden" name="_csrf" value="' . e(Csrf::token()) . '">';
}

function old(string $key, mixed $default = ''): string
{
    $v = Session::get('_old')[$key] ?? $default;
    return e(is_scalar($v) ? $v : '');
}

function flash(string $type, string $message): void
{
    $f = Session::get('_flash', []);
    $f[] = ['type' => $type, 'msg' => $message];
    Session::set('_flash', $f);
}

function pull_flash(): array
{
    $f = Session::get('_flash', []);
    Session::forget('_flash');
    return $f;
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

function loc(array $row, string $field): string
{
    $lang = I18n::lang();
    foreach ([$field . '_' . $lang, $field . '_uz', $field . '_en'] as $k) {
        if (!empty($row[$k])) {
            return (string) $row[$k];
        }
    }
    return '';
}

function fmt_date(?string $d, bool $time = false): string
{
    if (!$d) {
        return '—';
    }
    $ts = strtotime($d);
    return $ts ? date($time ? 'd.m.Y H:i' : 'd.m.Y', $ts) : '—';
}

function is_active_path(string $prefix): bool
{
    $p = (string) ($GLOBALS['hh_path'] ?? '/');
    return $prefix === '/' ? $p === '/' : str_starts_with($p, $prefix);
}

function icon(string $name, int $size = 20): string
{
    static $paths = [
        'bolt' => 'M13 2 4 14h7l-1 8 9-12h-7z',
        'shield' => 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5z',
        'headset' => 'M4 13v-1a8 8 0 0 1 16 0v1M4 13h3v5H5a1 1 0 0 1-1-1zm16 0h-3v5h2a1 1 0 0 0 1-1zM18 18c0 2-2 3-5 3',
        'globe' => 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 4.5 6.5 4.5 10S15 19 12 22C9 19 7.500 15.500 7.500 12S9 5 12 2z',
        'server' => 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
        'cloud' => 'M7 18a5 5 0 1 1 1-9.900A6 6 0 0 1 19.500 11 3.500 3.500 0 0 1 18 18z',
        'lock' => 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
        'mail' => 'M3 5h18v14H3zM3 6l9 7 9-7',
        'home' => 'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
        'cart' => 'M3 4h2l2.500 11h11L21 7H6M9 20h.01M17 20h.01',
        'user' => 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
        'chat' => 'M4 5h16v11H9l-5 4z',
        'check' => 'M4 12.500 9.500 18 20 6',
        'search' => 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
        'menu' => 'M4 6h16M4 12h16M4 18h16',
        'x' => 'M6 6l12 12M18 6 6 18',
        'chart' => 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3',
        'users' => 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2 20a7 7 0 0 1 14 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14a7 7 0 0 1 4 6',
        'wallet' => 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M17 14h.01',
        'file' => 'M6 3h8l5 5v13H6zM14 3v5h5',
        'settings' => 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.300l2-1.500-2-3.400-2.300 1a7 7 0 0 0-2.200-1.300L14 3h-4l-.4 2.500a7 7 0 0 0-2.200 1.300l-2.300-1-2 3.400 2 1.500a7 7 0 0 0 0 2.600l-2 1.500 2 3.400 2.300-1a7 7 0 0 0 2.200 1.300L10 21h4l.4-2.500a7 7 0 0 0 2.200-1.300l2.300 1 2-3.400-2-1.500c.1-.4.100-.9.100-1.300z',
        'tag' => 'M3 12V3h9l9 9-9 9zM7.500 7.500h.01',
        'logout' => 'M10 4H4v16h6M16 8l4 4-4 4M20 12H9',
        'plus' => 'M12 5v14M5 12h14',
        'power' => 'M12 3v9M6.500 6.500a8 8 0 1 0 11 0',
        'refresh' => 'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
        'external' => 'M14 4h6v6M20 4 10 14M18 14v6H4V6h6',
        'clock' => 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
        'cpu' => 'M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4',
        'list' => 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
        'log' => 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
    ];
    $d = $paths[$name] ?? $paths['file'];
    return '<svg class="ic" width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' . $d . '"/></svg>';
}

function status_badge(string $status): string
{
    $map = [
        'active' => 'ok', 'paid' => 'ok', 'completed' => 'ok', 'done' => 'ok', 'answered' => 'ok',
        'pending' => 'warn', 'unpaid' => 'warn', 'awaiting_setup' => 'warn', 'awaiting_credentials' => 'warn',
        'manual' => 'warn', 'open' => 'warn', 'customer_reply' => 'warn',
        'suspended' => 'bad', 'failed' => 'bad', 'cancelled' => 'bad', 'terminated' => 'bad', 'expired' => 'bad', 'blocked' => 'bad',
        'closed' => 'mute',
    ];
    $cls = $map[$status] ?? 'mute';
    return '<span class="badge badge-' . $cls . '">' . e(t('status.' . $status)) . '</span>';
}

/** Render a view inside a layout. */
function view(string $name, array $data = [], string $layout = 'public'): string
{
    return \Hunter\Core\View::render($name, $data, $layout);
}
