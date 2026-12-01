<?php
declare(strict_types=1);
namespace Hunter\Core;

/** Key/value settings stored in DB. Secret values are encrypted at rest. */
final class Setting
{
    private static ?array $cache = null;

    private static function load(): array
    {
        if (self::$cache === null) {
            self::$cache = [];
            try {
                foreach (DB::all('SELECT k, v, is_secret FROM settings') as $r) {
                    self::$cache[$r['k']] = [(string) $r['v'], (bool) $r['is_secret']];
                }
            } catch (\Throwable) {
                self::$cache = [];
            }
        }
        return self::$cache;
    }

    public static function get(string $key, string $default = ''): string
    {
        $all = self::load();
        if (!isset($all[$key])) {
            return $default;
        }
        [$v, $secret] = $all[$key];
        return $secret ? Crypto::decrypt($v) : $v;
    }

    public static function has(string $key): bool
    {
        return self::get($key) !== '';
    }

    public static function set(string $key, string $value, bool $secret = false): void
    {
        $stored = $secret && $value !== '' ? Crypto::encrypt($value) : $value;
        DB::exec(
            'INSERT INTO settings (k, v, is_secret, updated_at) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE v=VALUES(v), is_secret=VALUES(is_secret), updated_at=VALUES(updated_at)',
            [$key, $stored, (int) $secret, now()]
        );
        self::$cache = null;
    }

    public static function reset(): void
    {
        self::$cache = null;
    }
}
