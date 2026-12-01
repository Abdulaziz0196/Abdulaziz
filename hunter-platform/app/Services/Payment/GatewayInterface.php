<?php
declare(strict_types=1);

namespace App\Services\Payment;

interface GatewayInterface
{
    public function code(): string;

    /** Human label. */
    public function name(): string;

    /** All required credentials are present. */
    public function isConfigured(): bool;

    /** Missing configuration keys (for the admin panel). */
    public function missingConfig(): array;

    /**
     * Start a payment. Returns:
     *  ['type' => 'redirect', 'url' => '...']  — off-site checkout
     *  ['type' => 'manual']                   — show instructions page (user submits proof)
     */
    public function start(array $payment): array;
}
