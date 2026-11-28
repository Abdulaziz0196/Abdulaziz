<?php
declare(strict_types=1);

namespace App\Core;

/** Staff authentication + role based access control. */
final class AdminAuth
{
    private static ?array $admin = null;
    private static bool $loaded = false;

    public static function admin(): ?array
    {
        if (self::$loaded) {
            return self::$admin;
        }
        self::$loaded = true;
        $id = Session::get('admin_id');
        if (!$id) {
            return null;
        }
        $a = DB::row('SELECT a.*, r.name AS role_name, r.slug AS role_slug, r.permissions FROM admins a JOIN roles r ON r.id = a.role_id WHERE a.id = ?', [(int) $id]);
        if (!$a || !$a['is_active']) {
            Session::forget('admin_id');
            return null;
        }
        $a['perms'] = json_decode((string) $a['permissions'], true) ?: [];
        return self::$admin = $a;
    }

    public static function check(): bool
    {
        return self::admin() !== null;
    }

    public static function id(): ?int
    {
        return self::admin()['id'] ?? null;
    }

    /** "users" grants "users.view"; "*" grants everything. */
    public static function can(string $perm): bool
    {
        $a = self::admin();
        if (!$a) {
            return false;
        }
        $perms = $a['perms'];
        if (in_array('*', $perms, true) || in_array($perm, $perms, true)) {
            return true;
        }
        $root = explode('.', $perm)[0];
        return in_array($root, $perms, true);
    }

    public static function requirePermission(string $perm): void
    {
        if (!self::can($perm)) {
            http_response_code(403);
            echo View::render('admin/forbidden', [], 'layouts/admin');
            exit;
        }
    }

    public static function attempt(string $email, string $password): array
    {
        $email = mb_strtolower(trim($email));
        $key = 'admin-login:' . Request::ip();
        if (RateLimiter::tooMany($key, 5)) {
            return [false, __('auth.throttle', ['minutes' => max(1, (int) ceil(RateLimiter::availableIn($key) / 60))])];
        }
        $a = DB::row('SELECT * FROM admins WHERE email = ?', [$email]);
        $valid = password_verify($password, $a['password_hash'] ?? '$2y$10$usesomesillystringforsaltdummyhashvalue000000000000000');
        if (!$a || !$valid || !$a['is_active']) {
            RateLimiter::hit($key, 5, 900);
            ActivityLog::log('admin.login_failed', 'admin', $a['id'] ?? null, ['email' => $email], 'guest');
            return [false, __('auth.failed')];
        }
        RateLimiter::clear($key);
        Session::regenerate();
        Session::put('admin_id', (int) $a['id']);
        DB::update('admins', ['last_login_at' => date('Y-m-d H:i:s'), 'last_login_ip' => Request::ip()], 'id = :id', ['id' => $a['id']]);
        self::$loaded = false;
        ActivityLog::log('admin.login', 'admin', (int) $a['id'], [], 'admin', (int) $a['id']);
        return [true, null];
    }

    public static function logout(): void
    {
        Session::forget('admin_id');
        Session::regenerate();
        self::$admin = null;
        self::$loaded = true;
    }
}
