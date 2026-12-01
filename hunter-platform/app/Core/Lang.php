<?php
declare(strict_types=1);

namespace App\Core;

/** Translations: languages/{locale}.php merged with admin overrides from DB. */
final class Lang
{
    public const NAMES = ['uz' => "O'zbekcha", 'ru' => 'Русский', 'en' => 'English'];

    private static string $locale = 'uz';
    private static array $lines = [];
    private static array $fallback = [];

    public static function init(): void
    {
        $supported = config('app.locales', ['uz', 'ru', 'en']);
        $candidates = [
            $_GET['lang'] ?? null,
            Session::get('lang'),
            $_COOKIE['hunter_lang'] ?? null,
            self::fromBrowser(),
            Settings::get('default_lang', 'uz'),
        ];
        foreach ($candidates as $c) {
            if (is_string($c) && in_array($c, $supported, true)) {
                self::setLocale($c);
                return;
            }
        }
        self::setLocale('uz');
    }

    private static function fromBrowser(): ?string
    {
        $h = strtolower((string) ($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? ''));
        foreach (['uz', 'ru', 'en'] as $l) {
            if (str_starts_with($h, $l)) {
                return $l;
            }
        }
        return null;
    }

    public static function setLocale(string $locale): void
    {
        self::$locale = $locale;
        self::$lines = self::loadLocale($locale);
        self::$fallback = $locale === 'en' ? [] : self::loadFile('en');
    }

    public static function loadFile(string $locale): array
    {
        $file = BASE_PATH . '/languages/' . $locale . '.php';
        return is_file($file) ? self::flatten(require $file) : [];
    }

    private static function loadLocale(string $locale): array
    {
        $lines = self::loadFile($locale);
        if (hunter_installed()) {
            try {
                foreach (DB::all('SELECT t_key, t_value FROM translations WHERE lang = ?', [$locale]) as $r) {
                    $lines[$r['t_key']] = $r['t_value'];
                }
            } catch (\Throwable) {
                // DB not ready: use files only.
            }
        }
        return $lines;
    }

    public static function flatten(array $arr, string $prefix = ''): array
    {
        $out = [];
        foreach ($arr as $k => $v) {
            $key = $prefix === '' ? (string) $k : $prefix . '.' . $k;
            if (is_array($v)) {
                $out += self::flatten($v, $key);
            } else {
                $out[$key] = (string) $v;
            }
        }
        return $out;
    }

    public static function locale(): string
    {
        return self::$locale;
    }

    public static function get(string $key, array $replace = []): string
    {
        $line = self::$lines[$key] ?? self::$fallback[$key] ?? $key;
        foreach ($replace as $k => $v) {
            $line = str_replace(':' . $k, (string) $v, $line);
        }
        return $line;
    }

    public static function has(string $key): bool
    {
        return isset(self::$lines[$key]) || isset(self::$fallback[$key]);
    }

    /** Translate a string in a specific locale (emails/notifications to other users). */
    public static function in(string $locale, string $key, array $replace = []): string
    {
        $prev = self::$locale;
        if ($prev === $locale) {
            return self::get($key, $replace);
        }
        self::setLocale($locale);
        $s = self::get($key, $replace);
        self::setLocale($prev);
        return $s;
    }
}
