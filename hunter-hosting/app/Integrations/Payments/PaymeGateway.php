<?php
declare(strict_types=1);
namespace Hunter\Integrations\Payments;

use Hunter\Core\{DB, Setting};
use Hunter\Services\Billing;

/**
 * Payme Merchant API (JSON-RPC). Settings: payme_merchant_id, payme_key (secret), payme_test (1/0).
 * Endpoint to give Payme: {site}/pay/payme   Account field: order_id (= invoice number)
 */
final class PaymeGateway
{
    private const TIMEOUT_MS = 43200000; // 12h

    public static function configured(): bool
    {
        return Setting::has('payme_merchant_id') && Setting::has('payme_key');
    }

    public static function payUrl(array $invoice, string $returnUrl): string
    {
        $host = Setting::get('payme_test') === '1' ? 'https://test.paycom.uz/' : 'https://checkout.paycom.uz/';
        $params = 'm=' . Setting::get('payme_merchant_id') . ';ac.order_id=' . $invoice['number']
            . ';a=' . (int) round((float) $invoice['total'] * 100) . ';c=' . $returnUrl;
        return $host . base64_encode($params);
    }

    private static function err(mixed $id, int $code, string $msg, ?string $data = null): array
    {
        return ['error' => ['code' => $code, 'message' => ['ru' => $msg, 'uz' => $msg, 'en' => $msg], 'data' => $data], 'id' => $id];
    }

    public static function authorized(?string $header): bool
    {
        if (!self::configured() || !$header || !preg_match('/^Basic\s+(.+)$/i', $header, $m)) {
            return false;
        }
        $dec = base64_decode($m[1], true);
        return $dec !== false && hash_equals('Paycom:' . Setting::get('payme_key'), $dec);
    }

    /** @return array<string,mixed> JSON-RPC response */
    public static function handle(array $req, ?string $authHeader): array
    {
        $id = $req['id'] ?? null;
        if (!self::authorized($authHeader)) {
            return self::err($id, -32504, 'Insufficient privilege to perform this method.');
        }
        $m = (string) ($req['method'] ?? '');
        $p = is_array($req['params'] ?? null) ? $req['params'] : [];
        try {
            $r = match ($m) {
                'CheckPerformTransaction' => self::check($p, $id),
                'CreateTransaction' => self::create($p, $id),
                'PerformTransaction' => self::perform($p, $id),
                'CancelTransaction' => self::cancel($p, $id),
                'CheckTransaction' => self::checkTx($p, $id),
                'GetStatement' => self::statement($p),
                default => self::err($id, -32601, 'Method not found', $m),
            };
        } catch (\Throwable $e) {
            error_log('Payme error: ' . $e->getMessage());
            return self::err($id, -32400, 'Internal error');
        }
        return isset($r['error']) ? $r + ['id' => $id] : ['result' => $r, 'id' => $id];
    }

    /** Returns the invoice row or an error array. */
    private static function invoiceFor(array $p, mixed $id): array
    {
        $num = (string) ($p['account']['order_id'] ?? '');
        $inv = $num === '' ? null : DB::one('SELECT * FROM invoices WHERE number = ?', [$num]);
        if (!$inv) {
            return ['_err' => self::err($id, -31050, 'Order not found', 'order_id')];
        }
        if ((int) ($p['amount'] ?? 0) !== (int) round((float) $inv['total'] * 100)) {
            return ['_err' => self::err($id, -31001, 'Incorrect amount')];
        }
        if ($inv['status'] !== 'unpaid') {
            return ['_err' => self::err($id, -31051, 'Order is not payable', 'order_id')];
        }
        return $inv;
    }

    private static function check(array $p, mixed $id): array
    {
        $inv = self::invoiceFor($p, $id);
        return $inv['_err'] ?? ['allow' => true];
    }

    private static function create(array $p, mixed $id): array
    {
        $tx = DB::one('SELECT * FROM payme_transactions WHERE paycom_id = ?', [(string) ($p['id'] ?? '')]);
        if ($tx) {
            if ((int) $tx['state'] !== 1) {
                return self::err($id, -31008, 'Unable to perform operation');
            }
            if (self::ms() - (int) $tx['create_time'] > self::TIMEOUT_MS) {
                DB::update('payme_transactions', ['state' => -1, 'reason' => 4, 'cancel_time' => self::ms()], 'id = ?', [$tx['id']]);
                return self::err($id, -31008, 'Transaction expired');
            }
            return ['create_time' => (int) $tx['create_time'], 'transaction' => (string) $tx['id'], 'state' => 1];
        }
        $inv = self::invoiceFor($p, $id);
        if (isset($inv['_err'])) {
            return $inv['_err'];
        }
        $open = DB::one('SELECT id, create_time FROM payme_transactions WHERE invoice_id = ? AND state = 1', [$inv['id']]);
        if ($open && self::ms() - (int) $open['create_time'] <= self::TIMEOUT_MS) {
            return self::err($id, -31050, 'Another transaction is already pending for this order', 'order_id');
        }
        $now = self::ms();
        $tid = DB::insert('payme_transactions', [
            'paycom_id' => (string) $p['id'], 'paycom_time' => (int) ($p['time'] ?? $now), 'create_time' => $now,
            'amount' => (int) $p['amount'], 'state' => 1, 'invoice_id' => $inv['id'],
        ]);
        return ['create_time' => $now, 'transaction' => (string) $tid, 'state' => 1];
    }

    private static function perform(array $p, mixed $id): array
    {
        $tx = DB::one('SELECT * FROM payme_transactions WHERE paycom_id = ?', [(string) ($p['id'] ?? '')]);
        if (!$tx) {
            return self::err($id, -31003, 'Transaction not found');
        }
        if ((int) $tx['state'] === 2) {
            return ['transaction' => (string) $tx['id'], 'perform_time' => (int) $tx['perform_time'], 'state' => 2];
        }
        if ((int) $tx['state'] !== 1) {
            return self::err($id, -31008, 'Unable to perform operation');
        }
        if (self::ms() - (int) $tx['create_time'] > self::TIMEOUT_MS) {
            DB::update('payme_transactions', ['state' => -1, 'reason' => 4, 'cancel_time' => self::ms()], 'id = ?', [$tx['id']]);
            return self::err($id, -31008, 'Transaction expired');
        }
        $now = self::ms();
        DB::update('payme_transactions', ['state' => 2, 'perform_time' => $now], 'id = ?', [$tx['id']]);
        Billing::markPaid((int) $tx['invoice_id'], 'payme', (string) $tx['paycom_id'], json_encode($tx) ?: null);
        return ['transaction' => (string) $tx['id'], 'perform_time' => $now, 'state' => 2];
    }

    private static function cancel(array $p, mixed $id): array
    {
        $tx = DB::one('SELECT * FROM payme_transactions WHERE paycom_id = ?', [(string) ($p['id'] ?? '')]);
        if (!$tx) {
            return self::err($id, -31003, 'Transaction not found');
        }
        $state = (int) $tx['state'];
        if ($state === 1) {
            $now = self::ms();
            DB::update('payme_transactions', ['state' => -1, 'reason' => (int) ($p['reason'] ?? 0), 'cancel_time' => $now], 'id = ?', [$tx['id']]);
            return ['transaction' => (string) $tx['id'], 'cancel_time' => $now, 'state' => -1];
        }
        if ($state === 2) {
            // Funds were already credited and services provisioned: refunds are handled manually by an admin.
            return self::err($id, -31007, 'Order is fulfilled; refund must be arranged with support');
        }
        return ['transaction' => (string) $tx['id'], 'cancel_time' => (int) $tx['cancel_time'], 'state' => $state];
    }

    private static function checkTx(array $p, mixed $id): array
    {
        $tx = DB::one('SELECT * FROM payme_transactions WHERE paycom_id = ?', [(string) ($p['id'] ?? '')]);
        if (!$tx) {
            return self::err($id, -31003, 'Transaction not found');
        }
        return [
            'create_time' => (int) $tx['create_time'], 'perform_time' => (int) $tx['perform_time'], 'cancel_time' => (int) $tx['cancel_time'],
            'transaction' => (string) $tx['id'], 'state' => (int) $tx['state'], 'reason' => $tx['reason'] === null ? null : (int) $tx['reason'],
        ];
    }

    private static function statement(array $p): array
    {
        $rows = DB::all('SELECT t.*, i.number FROM payme_transactions t JOIN invoices i ON i.id = t.invoice_id WHERE t.paycom_time BETWEEN ? AND ? ORDER BY t.paycom_time',
            [(int) ($p['from'] ?? 0), (int) ($p['to'] ?? PHP_INT_MAX)]);
        return ['transactions' => array_map(static fn($t) => [
            'id' => $t['paycom_id'], 'time' => (int) $t['paycom_time'], 'amount' => (int) $t['amount'], 'account' => ['order_id' => $t['number']],
            'create_time' => (int) $t['create_time'], 'perform_time' => (int) $t['perform_time'], 'cancel_time' => (int) $t['cancel_time'],
            'transaction' => (string) $t['id'], 'state' => (int) $t['state'], 'reason' => $t['reason'] === null ? null : (int) $t['reason'],
        ], $rows)];
    }

    private static function ms(): int
    {
        return (int) round(microtime(true) * 1000);
    }
}
