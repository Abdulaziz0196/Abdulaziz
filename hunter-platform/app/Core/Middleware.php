<?php
declare(strict_types=1);

namespace App\Core;

/** Named route middleware. "perm:xyz" checks an admin permission. */
final class Middleware
{
    public static function run(string $name): void
    {
        if ($name === 'nocsrf') {
            return;
        }
        if (str_starts_with($name, 'perm:')) {
            AdminAuth::requirePermission(substr($name, 5));
            return;
        }
        match ($name) {
            'auth' => self::auth(),
            'guest' => self::guest(),
            'admin' => self::admin(),
            'admin.guest' => AdminAuth::check() ? redirect(admin_url('/')) : null,
            default => throw new \RuntimeException('Unknown middleware ' . $name),
        };
    }

    private static function auth(): void
    {
        if (!Auth::check()) {
            Session::put('intended', $_SERVER['REQUEST_URI'] ?? url('/dashboard'));
            if (Request::wantsJson()) {
                json(['ok' => false, 'error' => __('auth.login_required')], 401);
            }
            flash('warning', __('auth.login_required'));
            redirect(url('/login'));
        }
    }

    private static function guest(): void
    {
        if (Auth::check()) {
            redirect(url('/dashboard'));
        }
    }

    private static function admin(): void
    {
        if (!AdminAuth::check()) {
            redirect(admin_url('/login'));
        }
    }
}
