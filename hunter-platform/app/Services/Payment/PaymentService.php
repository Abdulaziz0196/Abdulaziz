<?php
declare(strict_types=1);

namespace App\Services\Payment;

use App\Core\ActivityLog;
use App\Core\Crypto;
use App\Core\DB;
use App\Core\Settings;
use App\Services\Notifier;
use App\Services\Wallet;

final class PaymentService
{
    /** @return array<string, GatewayInterface> */
    public static function gateways(): array
    {
        return [
            'click' => new ClickGateway(),
            'payme' => new PaymeGateway(),
            'uzcard' => new ManualCardGateway(),
            'usdt' => new UsdtGateway(),
        ];
    }

    public static function gateway(string $code): ?GatewayInterface
    {
        return self::gateways()[$code] ?? null;
    }

    public static function isEnabled(string $code): bool
    {
        $g = self::gateway($code);
        return $g !== null && Settings::get('gateway_' . $code . '_enabled') === '1' && $g->isConfigured();
    }

    /** @return array<string, GatewayInterface> */
    public static function enabled(): array
    {
        return array_filter(self::gateways(), static fn ($g, $code) => self::isEnabled($code), ARRAY_FILTER_USE_BOTH);
    }

    public static function create(int $userId, string $gateway, float $amount, array $data = []): int
    {
        $id = DB::insert('payments', [
            'uuid' => Crypto::uuid(),
            'user_id' => $userId,
            'gateway' => $gateway,
            'amount' => round($amount, 2),
            'currency' => (string) Settings::get('currency', 'UZS'),
            'status' => 'pending',
            'gateway_data' => $data ? json_encode($data, JSON_UNESCAPED_UNICODE) : null,
        ]);
        ActivityLog::log('payment.created', 'payment', $id, ['gateway' => $gateway, 'amount' => $amount]);
        return $id;
    }

    public static function find(int $id): ?array
    {
        return DB::row('SELECT * FROM payments WHERE id = ?', [$id]);
    }

    public static function findByUuid(string $uuid): ?array
    {
        return DB::row('SELECT * FROM payments WHERE uuid = ?', [$uuid]);
    }

    /**
     * Mark a payment as paid and credit the user's balance — exactly once.
     * Must only be called after the gateway (or an admin) has VERIFIED the payment.
     * Returns true if this call credited the balance, false if it was already paid / not payable.
     */
    public static function complete(int $paymentId, ?string $gatewayTxId, string $source, ?int $adminId = null, array $extra = []): bool
    {
        $credited = DB::transaction(static function () use ($paymentId, $gatewayTxId, $source, $adminId, $extra): bool {
            $p = DB::row('SELECT * FROM payments WHERE id = ? FOR UPDATE', [$paymentId]);
            if (!$p || !in_array($p['status'], ['pending', 'processing'], true)) {
                return false;
            }
            $upd = ['status' => 'paid', 'paid_at' => date('Y-m-d H:i:s')];
            if ($gatewayTxId !== null && $gatewayTxId !== '') {
                $upd['gateway_transaction_id'] = $gatewayTxId;
            }
            if ($adminId !== null) {
                $upd['verified_by'] = $adminId;
            }
            if ($extra) {
                $data = json_decode((string) $p['gateway_data'], true) ?: [];
                $upd['gateway_data'] = json_encode(array_merge($data, $extra), JSON_UNESCAPED_UNICODE);
            }
            DB::update('payments', $upd, 'id = :id', ['id' => $paymentId]);
            $txId = Wallet::credit((int) $p['user_id'], (float) $p['amount'], 'deposit', 'payment', $paymentId, strtoupper($p['gateway']) . ' ' . $p['uuid'], $adminId);
            // UNIQUE(payment_id) makes a second credit impossible even under races.
            DB::insert('deposits', ['payment_id' => $paymentId, 'user_id' => $p['user_id'], 'amount' => $p['amount'], 'transaction_id' => $txId]);
            return true;
        });
        if ($credited) {
            $p = self::find($paymentId);
            ActivityLog::log('payment.paid', 'payment', $paymentId, ['source' => $source, 'gateway_tx' => $gatewayTxId], $adminId ? 'admin' : 'system', $adminId);
            Notifier::user((int) $p['user_id'], 'deposit_success', ['amount' => money($p['amount'])], '/wallet', 'success', true);
        }
        return $credited;
    }

    public static function fail(int $paymentId, string $status = 'failed', ?string $note = null, ?int $adminId = null): bool
    {
        $n = DB::update('payments', ['status' => $status, 'canceled_at' => date('Y-m-d H:i:s'), 'admin_note' => $note, 'verified_by' => $adminId], "id = :id AND status IN ('pending','processing')", ['id' => $paymentId]);
        if ($n) {
            ActivityLog::log('payment.' . $status, 'payment', $paymentId, ['note' => $note], $adminId ? 'admin' : null, $adminId);
            $p = self::find($paymentId);
            if ($adminId) {
                Notifier::user((int) $p['user_id'], 'deposit_rejected', ['amount' => money($p['amount']), 'note' => (string) $note], '/wallet', 'danger');
            }
        }
        return $n > 0;
    }

    public static function logCallback(string $gateway, ?int $paymentId, string $payload, string $response): void
    {
        DB::insert('payment_callbacks', ['gateway' => $gateway, 'payment_id' => $paymentId, 'payload' => mb_substr($payload, 0, 60000), 'response' => mb_substr($response, 0, 5000), 'ip' => \App\Core\Request::ip()]);
    }
}
