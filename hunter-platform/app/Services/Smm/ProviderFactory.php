<?php
declare(strict_types=1);

namespace App\Services\Smm;

use App\Core\Crypto;

final class ProviderFactory
{
    /** Registered drivers. Add new provider APIs here. */
    public const DRIVERS = [
        'smm_v2' => 'SMM panel API v2 (standard)',
    ];

    public static function make(array $provider): ProviderInterface
    {
        $key = Crypto::decrypt($provider['api_key'] ?? null) ?? '';
        return match ($provider['driver']) {
            'smm_v2' => new SmmV2Provider((string) $provider['api_url'], $key),
            default => throw new \RuntimeException('Unknown provider driver: ' . $provider['driver']),
        };
    }
}
