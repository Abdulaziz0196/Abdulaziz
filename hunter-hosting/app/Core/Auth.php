<?php
declare(strict_types=1);
namespace Hunter\Core;

final class Auth
{
    private static ?array $user = null;
    private static bool $loaded = false;

    public static function user(): ?array
    {
        if (!self::$loaded) {
            self::$loaded = true;
            $id = Session::get('uid');
            if ($id) {
                $u = DB::one('SELECT * FROM users WHERE id = ?', [(int) $id]);
                if ($u && $u['status'] === 'active') {
                    self::$user = $u;
                } else {
                    Session::forget('uid');
                }
            }
        }
        return self::$user;
    }

    public static function id(): ?int
    {
        $u = self::user();
        return $u ? (int) $u['id'] : null;
    }

    public static function check(): bool
    {
        return self::user() !== null;
    }

    public static function isAdmin(): bool
    {
        $u = self::user();
        return $u !== null && in_array($u['role'], ['admin', 'staff'], true);
    }

    public static function isFullAdmin(): bool
    {
        $u = self::user();
        return $u !== null && $u['role'] === 'admin';
    }

    public static function login(array $user, string $ip): void
    {
        Session::regenerate();
        Session::set('uid', (int) $user['id']);
        Session::forget('2fa_uid');
        DB::update('users', ['last_login_at' => now(), 'last_login_ip' => $ip], 'id = ?', [(int) $user['id']]);
        self::$user = null;
        self::$loaded = false;
    }

    public static function logout(): void
    {
        self::$user = null;
        self::$loaded = false;
        $lang = I18n::lang();
        Session::destroy();
        Session::start();
        Session::regenerate();
        Session::set('lang', $lang);
    }

    public static function hashPassword(string $pw): string
    {
        return password_hash($pw, PASSWORD_DEFAULT);
    }

    public static function passwordIssue(string $pw): ?string
    {
        if (strlen($pw) < 8) {
            return 'val.password_short';
        }
        if (!preg_match('/[A-Za-z]/', $pw) || !preg_match('/\d/', $pw)) {
            return 'val.password_weak';
        }
        return null;
    }
}
