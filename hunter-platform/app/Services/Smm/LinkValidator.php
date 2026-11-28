<?php
declare(strict_types=1);

namespace App\Services\Smm;

/** Validates order links per platform so orders are not wasted on wrong URLs. */
final class LinkValidator
{
    private const HOSTS = [
        'instagram' => ['instagram.com', 'www.instagram.com', 'instagr.am'],
        'tiktok' => ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com'],
        'youtube' => ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'],
        'telegram' => ['t.me', 'telegram.me', 'www.t.me', 'telegram.dog'],
    ];

    public static function validate(string $platform, string $link): ?string
    {
        $link = trim($link);
        if ($link === '' || mb_strlen($link) > 500) {
            return __('smm.link_invalid');
        }
        // Telegram accepts @username too
        if ($platform === 'telegram' && preg_match('/^@[a-zA-Z0-9_]{4,32}$/', $link)) {
            return null;
        }
        if (!preg_match('#^https?://#i', $link) || filter_var($link, FILTER_VALIDATE_URL) === false) {
            return __('smm.link_invalid');
        }
        $host = strtolower((string) parse_url($link, PHP_URL_HOST));
        if (isset(self::HOSTS[$platform]) && !in_array($host, self::HOSTS[$platform], true)) {
            return __('smm.link_platform', ['platform' => ucfirst($platform)]);
        }
        return null;
    }
}
