<?php
declare(strict_types=1);

namespace App\Services\Smm;

/**
 * Outcome of a provider call.
 *  - success: provider explicitly confirmed (e.g. returned an order id)
 *  - definiteFailure: provider explicitly rejected (safe to refund)
 *  - neither: ambiguous (timeout / unreadable response) — must be checked by staff
 */
final class ProviderResult
{
    public function __construct(
        public readonly bool $success,
        public readonly bool $definiteFailure,
        public readonly ?string $error = null,
        public readonly array $data = [],
        public readonly string $raw = ''
    ) {
    }

    public static function ok(array $data, string $raw = ''): self
    {
        return new self(true, false, null, $data, $raw);
    }

    public static function rejected(string $error, string $raw = ''): self
    {
        return new self(false, true, $error, [], $raw);
    }

    public static function unknown(string $error, string $raw = ''): self
    {
        return new self(false, false, $error, [], $raw);
    }
}
