<?php
declare(strict_types=1);
namespace Hunter\Core;

final class Config
{
    private static array $data = [];
    private static bool $installed = false;

    public static function load(): void
    {
        $file = HH_ROOT . '/config/config.php';
        if (is_file($file)) {
            $d = require $file;
            if (is_array($d)) {
                self::$data = $d;
                self::$installed = true;
            }
        }
        // Environment overrides (used by tests / containers)
        foreach (['DB_HOST' => 'db_host', 'DB_NAME' => 'db_name', 'DB_USER' => 'db_user', 'DB_PASS' => 'db_pass', 'APP_KEY' => 'app_key'] as $env => $key) {
            $v = getenv('HH_' . $env);
            if ($v !== false && $v !== '') {
                self::$data[$key] = $v;
                self::$installed = true;
            }
        }
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        return self::$data[$key] ?? $default;
    }

    public static function set(string $key, mixed $value): void
    {
        self::$data[$key] = $value;
    }

    public static function installed(): bool
    {
        return self::$installed && is_file(HH_ROOT . '/config/installed.lock');
    }
}
