<?php
declare(strict_types=1);
namespace Hunter\Core;

final class I18n
{
    public const LANGS = ['uz' => "O'zbekcha", 'ru' => 'Русский', 'en' => 'English'];
    private static string $lang = 'uz';
    private static array $cache = [];

    public static function init(): void
    {
        $lang = null;
        $cand = [Session::get('lang') ?? null, $_COOKIE['hh_lang'] ?? null];
        foreach ($cand as $c) {
            if (is_string($c) && isset(self::LANGS[$c])) {
                $lang = $c;
                break;
            }
        }
        if ($lang === null) {
            $lang = self::fromAcceptLanguage($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '') ?? (string) Config::get('default_lang', 'uz');
        }
        self::$lang = isset(self::LANGS[$lang]) ? $lang : 'uz';
    }

    public static function fromAcceptLanguage(string $h): ?string
    {
        foreach (explode(',', strtolower($h)) as $part) {
            $code = substr(trim($part), 0, 2);
            if (isset(self::LANGS[$code])) {
                return $code;
            }
        }
        return null;
    }

    public static function set(string $lang): void
    {
        if (!isset(self::LANGS[$lang])) {
            return;
        }
        self::$lang = $lang;
        Session::set('lang', $lang);
        if (!headers_sent()) {
            setcookie('hh_lang', $lang, ['expires' => time() + 31536000, 'path' => '/', 'samesite' => 'Lax', 'httponly' => true]);
        }
    }

    public static function lang(): string
    {
        return self::$lang;
    }

    private static function load(string $lang): array
    {
        if (!isset(self::$cache[$lang])) {
            $f = HH_ROOT . '/lang/' . $lang . '.php';
            self::$cache[$lang] = is_file($f) ? (require $f) : [];
        }
        return self::$cache[$lang];
    }

    public static function t(string $key, array $replace = [], ?string $lang = null): string
    {
        $lang ??= self::$lang;
        $s = self::load($lang)[$key] ?? self::load('en')[$key] ?? self::load('uz')[$key] ?? $key;
        foreach ($replace as $k => $v) {
            $s = str_replace(':' . $k, (string) $v, $s);
        }
        return $s;
    }

    public static function all(string $lang): array
    {
        return self::load($lang);
    }
}
