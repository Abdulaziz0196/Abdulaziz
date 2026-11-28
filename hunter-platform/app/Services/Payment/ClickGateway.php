<?php
declare(strict_types=1);

namespace App\Services\Payment;

use App\Core\DB;
use App\Core\Settings;

/**
 * Click.uz SHOP-API (Prepare / Complete).
 * Configure in Click merchant cabinet:
 *   Prepare URL:  https://YOUR-DOMAIN/webhook/click/prepare
 *   Complete URL: https://YOUR-DOMAIN/webhook/click/complete
 */
final class ClickGateway implements GatewayInterface
{
    public function code(): string
    {
        return 'click';
    }

    public function name(): string
    {
        return 'Click';
    }

    public function missingConfig(): array
    {
        $miss = [];
        foreach (['click_service_id', 'click_merchant_id'] as $k) {
            if ((string) Settings::get($k, '') === '') {
                $miss[] = $k;
            }
        }
        if (Settings::secret('click_secret_key') === '') {
            $miss[] = 'click_secret_key';
        }
        return $miss;
    }

    public function isConfigured(): bool
    {
        return $this->missingConfig() === [];
    }

    public function start(array $payment): array
    {
        $q = http_build_query([
            'service_id' => Settings::get('click_service_id'),
            'merchant_id' => Settings::get('click_merchant_id'),
            'merchant_user_id' => Settings::get('click_merchant_user_id') ?: null,
            'amount' => number_format((float) $payment['amount'], 2, '.', ''),
            'transaction_param' => $payment['uuid'],
            'return_url' => url('/wallet/payment/' . $payment['id']),
        ]);
        return ['type' => 'redirect', 'url' => 'https://my.click.uz/services/pay?' . $q];
    }

    /** Handles both prepare (action=0) and complete (action=1). Returns the JSON response array. */
    public function handle(array $in, int $expectedAction): array
    {
        $resp = static fn (int $err, string $note, array $extra = []) => array_merge([
            'click_trans_id' => $in['click_trans_id'] ?? null,
            'merchant_trans_id' => $in['merchant_trans_id'] ?? null,
            'error' => $err,
            'error_note' => $note,
        ], $extra);

        foreach (['click_trans_id', 'service_id', 'merchant_trans_id', 'amount', 'action', 'sign_time', 'sign_string'] as $k) {
            if (!isset($in[$k])) {
                return $resp(-8, 'Error in request from click');
            }
        }
        if ((int) $in['action'] !== $expectedAction) {
            return $resp(-3, 'Action not found');
        }
        $secret = Settings::secret('click_secret_key');
        $prepareId = $expectedAction === 1 ? (string) ($in['merchant_prepare_id'] ?? '') : '';
        $sign = md5($in['click_trans_id'] . $in['service_id'] . $secret . $in['merchant_trans_id'] . $prepareId . $in['amount'] . $in['action'] . $in['sign_time']);
        if ($secret === '' || !hash_equals($sign, strtolower((string) $in['sign_string'])) || (string) $in['service_id'] !== (string) Settings::get('click_service_id')) {
            return $resp(-1, 'SIGN CHECK FAILED!');
        }
        $p = DB::row("SELECT * FROM payments WHERE uuid = ? AND gateway = 'click'", [(string) $in['merchant_trans_id']]);
        if (!$p) {
            return $resp(-5, 'User does not exist');
        }
        if (abs((float) $p['amount'] - (float) $in['amount']) > 0.009) {
            return $resp(-2, 'Incorrect parameter amount');
        }
        if ($p['status'] === 'paid') {
            return $resp(-4, 'Already paid');
        }
        if (in_array($p['status'], ['canceled', 'failed', 'expired'], true)) {
            return $resp(-9, 'Transaction cancelled');
        }

        if ($expectedAction === 0) {
            // Prepare: remember Click's transaction id on the payment.
            $data = json_decode((string) $p['gateway_data'], true) ?: [];
            $data['click_trans_id'] = (string) $in['click_trans_id'];
            DB::update('payments', ['status' => 'processing', 'gateway_data' => json_encode($data)], 'id = :id', ['id' => $p['id']]);
            return $resp(0, 'Success', ['merchant_prepare_id' => (int) $p['id']]);
        }

        // Complete
        if ((string) ($in['merchant_prepare_id'] ?? '') !== (string) $p['id']) {
            return $resp(-6, 'Transaction does not exist');
        }
        $data = json_decode((string) $p['gateway_data'], true) ?: [];
        if (($data['click_trans_id'] ?? null) !== (string) $in['click_trans_id']) {
            return $resp(-6, 'Transaction does not exist');
        }
        if ((int) ($in['error'] ?? 0) < 0) {
            // Click reports the payment failed/cancelled on their side.
            PaymentService::fail((int) $p['id'], 'canceled', 'Click error ' . (int) $in['error']);
            return $resp(-9, 'Transaction cancelled');
        }
        $ok = PaymentService::complete((int) $p['id'], 'click:' . $in['click_trans_id'], 'click_complete');
        if (!$ok) {
            $p2 = PaymentService::find((int) $p['id']);
            return $p2 && $p2['status'] === 'paid' ? $resp(-4, 'Already paid') : $resp(-7, 'Failed to update user');
        }
        return $resp(0, 'Success', ['merchant_confirm_id' => (int) $p['id']]);
    }
}
