<?php
declare(strict_types=1);

namespace App\Core;

/** Customer authentication with tracked, revocable sessions. */
final class Auth
{
    private static ?array $user = null;
    private static bool $loaded = false;

    public static function sessionHash(): string
    {
        return hash('sha256', Session::id() . '|' . (string) config('app.key'));
    }

    public static function user(): ?array
    {
        if (self::$loaded) {
            return self::$user;
        }
        self::$loaded = true;
        $id = Session::get('user_id');
        if (!$id) {
            return null;
        }
        $user = DB::row('SELECT * FROM users WHERE id = ?', [(int) $id]);
        $sess = $user ? DB::row('SELECT id, last_activity FROM user_sessions WHERE session_hash = ? AND user_id = ?', [Session::get('user_sess'), $user['id']]) : null;
        if (!$user || $user['status'] !== 'active' || !$sess) {
            // Revoked session, deleted or blocked user
            Session::forget('user_id');
            Session::forget('user_sess');
            return null;
        }
        if (strtotime((string) $sess['last_activity']) < time() - 60) {
            DB::update('user_sessions', ['last_activity' => date('Y-m-d H:i:s'), 'ip' => Request::ip()], 'id = :id', ['id' => $sess['id']]);
        }
        return self::$user = $user;
    }

    public static function id(): ?int
    {
        return self::user()['id'] ?? null;
    }

    public static function check(): bool
    {
        return self::user() !== null;
    }

    /**
     * Attempt login with throttling. Returns [ok, errorMessage].
     */
    public static function attempt(string $email, string $password): array
    {
        $email = mb_strtolower(trim($email));
        $ipKey = 'login-ip:' . Request::ip();
        $emailKey = 'login-email:' . $email;
        if (RateLimiter::tooMany($ipKey, 20) || RateLimiter::tooMany($emailKey, 5)) {
            $wait = max(RateLimiter::availableIn($ipKey), RateLimiter::availableIn($emailKey));
            return [false, __('auth.throttle', ['minutes' => max(1, (int) ceil($wait / 60))])];
        }
        $user = DB::row('SELECT * FROM users WHERE email = ?', [$email]);
        // Always run password_verify to keep timing similar for unknown emails.
        $hash = $user['password_hash'] ?? '$2y$10$usesomesillystringforsaltdummyhashvalue000000000000000';
        $valid = password_verify($password, $hash);
        if (!$user || !$valid) {
            RateLimiter::hit($ipKey, 20, 900);
            RateLimiter::hit($emailKey, 5, 900);
            ActivityLog::log('auth.login_failed', 'user', $user['id'] ?? null, ['email' => $email], 'guest');
            return [false, __('auth.failed')];
        }
        if ($user['status'] !== 'active') {
            return [false, __('auth.blocked')];
        }
        if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
            DB::update('users', ['password_hash' => password_hash($password, PASSWORD_DEFAULT)], 'id = :id', ['id' => $user['id']]);
        }
        RateLimiter::clear($emailKey);
        self::login($user);
        return [true, null];
    }

    public static function login(array $user): void
    {
        Session::regenerate();
        $hash = self::sessionHash();
        Session::put('user_id', (int) $user['id']);
        Session::put('user_sess', $hash);
        DB::insert('user_sessions', [
            'user_id' => $user['id'],
            'session_hash' => $hash,
            'ip' => Request::ip(),
            'user_agent' => Request::userAgent(),
            'last_activity' => date('Y-m-d H:i:s'),
        ]);
        DB::update('users', ['last_login_at' => date('Y-m-d H:i:s'), 'last_login_ip' => Request::ip()], 'id = :id', ['id' => $user['id']]);
        if (in_array($user['lang'], config('app.locales'), true)) {
            Session::put('lang', $user['lang']);
        }
        self::$user = null;
        self::$loaded = false;
        ActivityLog::log('auth.login', 'user', (int) $user['id'], [], 'user', (int) $user['id']);
    }

    public static function logout(): void
    {
        $hash = Session::get('user_sess');
        if ($hash) {
            DB::delete('user_sessions', 'session_hash = ?', [$hash]);
        }
        Session::forget('user_id');
        Session::forget('user_sess');
        Session::regenerate();
        self::$user = null;
        self::$loaded = true;
    }

    public static function refresh(): void
    {
        self::$loaded = false;
        self::$user = null;
    }
}
