<?php
declare(strict_types=1);

namespace App\Services\Payment;

use App\Core\Http;
use App\Core\Settings;

/**
 * USDT (TRC20) deposits. Customer sends USDT and submits the transaction hash.
 * The hash is verified on-chain through the TronGrid API (recipient, token contract,
 * amount, confirmation). If TronGrid is unreachable the payment waits for staff review.
 */
final class UsdtGateway implements GatewayInterface
{
    public const USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

    public function code(): string
    {
        return 'usdt';
    }

    public function name(): string
    {
        return 'USDT (TRC20)';
    }

    public function missingConfig(): array
    {
        $m = [];
        if (!preg_match('/^T[1-9A-HJ-NP-Za-km-z]{33}$/', (string) Settings::get('usdt_trc20_address', ''))) {
            $m[] = 'usdt_trc20_address';
        }
        if ((float) Settings::get('usdt_rate', 0) <= 0) {
            $m[] = 'usdt_rate';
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

    public static function usdtAmount(float $amount): float
    {
        return ceil($amount / max(0.0001, (float) Settings::get('usdt_rate', 12800)) * 100) / 100;
    }

    /**
     * Verify a TRC20 transfer. Returns ['verified'=>bool, 'definite'=>bool, 'message'=>string].
     * definite=false means "could not check" (network) — leave for manual review.
     */
    public function verify(string $txHash, float $expectedUsdt): array
    {
        if (!preg_match('/^[a-fA-F0-9]{64}$/', $txHash)) {
            return ['verified' => false, 'definite' => true, 'message' => 'Invalid transaction hash'];
        }
        $address = (string) Settings::get('usdt_trc20_address');
        $headers = ['Accept' => 'application/json'];
        if ($k = Settings::secret('trongrid_api_key')) {
            $headers['TRON-PRO-API-KEY'] = $k;
        }
        $url = 'https://api.trongrid.io/v1/accounts/' . rawurlencode($address) . '/transactions/trc20?only_to=true&only_confirmed=true&limit=200&contract_address=' . self::USDT_CONTRACT;
        $r = Http::get($url, $headers, 20);
        if ($r['error'] !== null || !is_array($r['json']) || !isset($r['json']['data'])) {
            return ['verified' => false, 'definite' => false, 'message' => 'TronGrid unavailable'];
        }
        foreach ($r['json']['data'] as $tx) {
            if (strcasecmp((string) ($tx['transaction_id'] ?? ''), $txHash) !== 0) {
                continue;
            }
            $decimals = (int) ($tx['token_info']['decimals'] ?? 6);
            $value = (float) ($tx['value'] ?? 0) / (10 ** $decimals);
            if (($tx['to'] ?? '') !== $address || ($tx['token_info']['address'] ?? '') !== self::USDT_CONTRACT) {
                return ['verified' => false, 'definite' => true, 'message' => 'Transfer is not to our USDT address'];
            }
            if ($value + 0.000001 < $expectedUsdt) {
                return ['verified' => false, 'definite' => true, 'message' => sprintf('Amount too low: %.2f USDT', $value)];
            }
            return ['verified' => true, 'definite' => true, 'message' => sprintf('Verified %.2f USDT', $value)];
        }
        return ['verified' => false, 'definite' => false, 'message' => 'Transaction not found yet (may be unconfirmed)'];
    }
}
