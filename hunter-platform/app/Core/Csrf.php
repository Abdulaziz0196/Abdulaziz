<?php
declare(strict_types=1);

namespace App\Core;

final class Csrf
{
    public static function token(): string
    {
        $t = Session::get('_csrf');
        if (!is_string($t) || strlen($t) !== 64) {
            $t = bin2hex(random_bytes(32));
            Session::put('_csrf', $t);
        }
        return $t;
    }

    public static function verify(?string $token): bool
    {
        $t = Session::get('_csrf');
        return is_string($t) && is_string($token) && $token !== '' && hash_equals($t, $token);
    }

    public static function verifyOrFail(): void
    {
        $token = $_POST['_token'] ?? Request::header('X-CSRF-Token');
        if (!self::verify(is_string($token) ? $token : null)) {
            if (Request::wantsJson()) {
                json(['ok' => false, 'error' => __('errors.csrf')], 419);
            }
            http_response_code(419);
            flash('error', __('errors.csrf'));
            $ref = $_SERVER['HTTP_REFERER'] ?? '';
            redirect(is_string($ref) && self::sameOrigin($ref) ? $ref : url('/'));
        }
    }

    private static function sameOrigin(string $u): bool
    {
        $h = parse_url($u, PHP_URL_HOST);
        $self = explode(':', (string) ($_SERVER['HTTP_HOST'] ?? ''))[0];
        return is_string($h) && $h !== '' && strcasecmp($h, $self) === 0;
    }
}
