<?php
declare(strict_types=1);

namespace App\Core;

final class Settings
{
    private static ?array $cache = null;

    private static function load(): array
    {
        if (self::$cache === null) {
            self::$cache = [];
            if (hunter_installed()) {
                try {
                    foreach (DB::all('SELECT `key`, `value` FROM settings') as $r) {
                        self::$cache[$r['key']] = $r['value'];
                    }
                } catch (\Throwable) {
                }
            }
        }
        return self::$cache;
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        $all = self::load();
        return array_key_exists($key, $all) && $all[$key] !== null ? $all[$key] : $default;
    }

    public static function set(string $key, ?string $value): void
    {
        DB::query('INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)', [$key, $value]);
        self::load();
        self::$cache[$key] = $value;
    }

    /** Secret settings are stored encrypted. */
    public static function secret(string $key): string
    {
        $v = (string) self::get($key, '');
        return $v === '' ? '' : (Crypto::decrypt($v) ?? '');
    }

    public static function setSecret(string $key, string $value): void
    {
        self::set($key, $value === '' ? '' : Crypto::encrypt($value));
    }
}
