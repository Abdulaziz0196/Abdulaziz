<?php
declare(strict_types=1);
namespace Hunter\Integrations\Payments;

use Hunter\Core\{DB, Setting};
use Hunter\Services\Billing;

/**
 * Click SHOP-API (prepare/complete). Settings: click_service_id, click_merchant_id, click_secret_key (secret).
 * Callback URL to give Click: {site}/pay/click
 */
final class ClickGateway
{
    public static function configured(): bool
    {
        return Setting::has('click_service_id') && Setting::has('click_merchant_id') && Setting::has('click_secret_key');
    }

    public static function payUrl(array $invoice, string $returnUrl): string
    {
        return 'https://my.click.uz/services/pay?' . http_build_query([
            'service_id' => Setting::get('click_service_id'),
            'merchant_id' => Setting::get('click_merchant_id'),
            'amount' => number_format((float) $invoice['total'], 2, '.', ''),
            'transaction_param' => $invoice['number'],
            'return_url' => $returnUrl,
        ]);
    }

    public static function sign(array $p, bool $complete): string
    {
        $parts = [$p['click_trans_id'] ?? '', $p['service_id'] ?? '', Setting::get('click_secret_key'), $p['merchant_trans_id'] ?? ''];
        if ($complete) {
            $parts[] = $p['merchant_prepare_id'] ?? '';
        }
        array_push($parts, $p['amount'] ?? '', $p['action'] ?? '', $p['sign_time'] ?? '');
        return md5(implode('', $parts));
    }

    /** @return array<string,mixed> Click response body */
    public static function handle(array $p): array
    {
        $resp = [
            'click_trans_id' => $p['click_trans_id'] ?? null,
            'merchant_trans_id' => $p['merchant_trans_id'] ?? null,
            'error' => 0,
            'error_note' => 'Success',
        ];
        $err = static function (int $code, string $note) use (&$resp): array {
            $resp['error'] = $code;
            $resp['error_note'] = $note;
            return $resp;
        };
        if (!self::configured()) {
            return $err(-8, 'Not configured');
        }
        foreach (['click_trans_id', 'service_id', 'merchant_trans_id', 'amount', 'action', 'sign_time', 'sign_string'] as $f) {
            if (!isset($p[$f]) || !is_scalar($p[$f])) {
                return $err(-8, 'Error in request from click');
            }
        }
        $action = (int) $p['action'];
        if (!in_array($action, [0, 1], true)) {
            return $err(-3, 'Action not found');
        }
        if ((string) $p['service_id'] !== Setting::get('click_service_id')
            || !hash_equals(self::sign($p, $action === 1), strtolower((string) $p['sign_string']))) {
            return $err(-1, 'SIGN CHECK FAILED!');
        }
        $invoice = DB::one('SELECT * FROM invoices WHERE number = ?', [(string) $p['merchant_trans_id']]);
        if (!$invoice) {
            return $err(-5, 'User does not exist');
        }
        if (abs((float) $p['amount'] - (float) $invoice['total']) > 0.01) {
            return $err(-2, 'Incorrect parameter amount');
        }

        if ($action === 0) {
            if ($invoice['status'] === 'paid') {
                return $err(-4, 'Already paid');
            }
            if ($invoice['status'] === 'cancelled') {
                return $err(-9, 'Transaction cancelled');
            }
            $pay = DB::one("SELECT * FROM payments WHERE method='click' AND provider_txn = ? AND invoice_id = ?", [(string) $p['click_trans_id'], $invoice['id']]);
            $id = $pay ? (int) $pay['id'] : DB::insert('payments', [
                'invoice_id' => $invoice['id'], 'user_id' => $invoice['user_id'], 'method' => 'click', 'amount' => $invoice['total'],
                'status' => 'pending', 'provider_txn' => (string) $p['click_trans_id'], 'raw' => json_encode($p), 'created_at' => now(),
            ]);
            $resp['merchant_prepare_id'] = $id;
            return $resp;
        }

        // complete
        $pay = DB::one("SELECT * FROM payments WHERE id = ? AND method='click'", [(int) ($p['merchant_prepare_id'] ?? 0)]);
        if (!$pay || (int) $pay['invoice_id'] !== (int) $invoice['id']) {
            return $err(-6, 'Transaction does not exist');
        }
        if ($pay['status'] === 'completed' || $invoice['status'] === 'paid') {
            return $err(-4, 'Already paid');
        }
        if ((int) ($p['error'] ?? 0) < 0) {
            DB::update('payments', ['status' => 'failed', 'raw' => json_encode($p)], 'id = ?', [$pay['id']]);
            return $err(-9, 'Transaction cancelled');
        }
        Billing::markPaid((int) $invoice['id'], 'click', (string) $p['click_trans_id'], json_encode($p) ?: null);
        $resp['merchant_confirm_id'] = (int) $pay['id'];
        return $resp;
    }
}
