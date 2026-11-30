<?php
declare(strict_types=1);

namespace App\Services\Payment;

use App\Core\Settings;

/**
 * Uzcard / Humo card-to-card transfer with staff verification.
 * The customer transfers to the configured card and uploads a receipt.
 * The payment is credited ONLY after an administrator verifies it in the admin panel.
 * (Replace with an acquiring API driver when a Uzcard merchant contract is available.)
 */
final class ManualCardGateway implements GatewayInterface
{
    public function code(): string
    {
        return 'uzcard';
    }

    public function name(): string
    {
        return 'Uzcard / Humo';
    }

    public function missingConfig(): array
    {
        $m = [];
        foreach (['uzcard_card_number', 'uzcard_card_holder'] as $k) {
            if ((string) Settings::get($k, '') === '') {
                $m[] = $k;
            }
        }
        return $m;
    }

    public function isConfigured(): bool
    {
        return $this->missingConfig() === [];
    }

    public function start(array $payment): array
    {
        return ['type' => 'manual'];
    }
}
