<?php
declare(strict_types=1);

namespace App\Services\Payment;

use App\Core\DB;
use App\Core\Settings;
use App\Services\InsufficientBalance;
use App\Services\Wallet;

/**
 * Payme (Paycom) Merchant API — JSON-RPC 2.0 endpoint.
 * Endpoint URL to register in the Payme cabinet: https://YOUR-DOMAIN/webhook/payme
 * Account field name in the cabinet must match setting "payme_account_field" (default: order_id).
 *
 * Transaction states: 1 created, 2 performed, -1 cancelled before perform, -2 cancelled after perform.
 */
final class PaymeGateway implements GatewayInterface
{
    private const TIMEOUT_MS = 43200000; // 12 hours

    public function code(): string
    {
        return 'payme';
    }

    public function name(): string
    {
        return 'Payme';
    }

    public function missingConfig(): array
    {
        $m = [];
        if ((string) Settings::get('payme_merchant_id', '') === '') {
            $m[] = 'payme_merchant_id';
        }
        if (Settings::secret('payme_key') === '') {
            $m[] = 'payme_key';
        }
        return $m;
    }

    public function isConfigured(): bool
    {
        return $this->missingConfig() === [];
    }

    private function accountField(): string
    {
        return (string) (Settings::get('payme_account_field') ?: 'order_id');
    }

    public function start(array $payment): array
    {
        $params = sprintf(
            'm=%s;ac.%s=%s;a=%d;c=%s;l=%s',
            Settings::get('payme_merchant_id'),
            $this->accountField(),
            $payment['uuid'],
            (int) round((float) $payment['amount'] * 100),
            url('/wallet/payment/' . $payment['id']),
            in_array(locale(), ['uz', 'ru', 'en'], true) ? locale() : 'uz'
        );
        $host = Settings::get('payme_test_mode') === '1' ? 'https://checkout.test.paycom.uz/' : 'https://checkout.paycom.uz/';
        return ['type' => 'redirect', 'url' => $host . base64_encode($params)];
    }

    private static function nowMs(): int
    {
        return (int) floor(microtime(true) * 1000);
    }

    private function error(mixed $id, int $code, string $msg, ?string $data = null): array
    {
        $e = ['code' => $code, 'message' => ['uz' => $msg, 'ru' => $msg, 'en' => $msg]];
        if ($data !== null) {
            $e['data'] = $data;
        }
        return ['jsonrpc' => '2.0', 'id' => $id, 'error' => $e];
    }

    private function result(mixed $id, array $result): array
    {
        return ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result];
    }

    public function authorized(?string $header): bool
    {
        $key = Settings::secret('payme_key');
        if ($key === '' || !$header || !str_starts_with($header, 'Basic ')) {
            return false;
        }
        $decoded = base64_decode(substr($header, 6), true);
        return is_string($decoded) && hash_equals('Paycom:' . $key, $decoded);
    }

    public function handle(?string $authHeader, string $rawBody): array
    {
        $req = json_decode($rawBody, true);
        $id = is_array($req) ? ($req['id'] ?? null) : null;
        if (!$this->authorized($authHeader)) {
            return $this->error($id, -32504, 'Insufficient privilege');
        }
        if (!is_array($req) || !isset($req['method'])) {
            return $this->error($id, -32700, 'Parse error');
        }
        $p = (array) ($req['params'] ?? []);
        return match ((string) $req['method']) {
            'CheckPerformTransaction' => $this->checkPerform($id, $p),
            'CreateTransaction' => $this->create($id, $p),
            'PerformTransaction' => $this->perform($id, $p),
            'CancelTransaction' => $this->cancel($id, $p),
            'CheckTransaction' => $this->check($id, $p),
            'GetStatement' => $this->statement($id, $p),
            default => $this->error($id, -32601, 'Method not found'),
        };
    }

    /** Validate account + amount. Returns [payment|null, errorResponse|null]. */
    private function validateAccount(mixed $id, array $p): array
    {
        $ref = (string) ($p['account'][$this->accountField()] ?? '');
        $pay = $ref !== '' ? DB::row("SELECT * FROM payments WHERE uuid = ? AND gateway = 'payme'", [$ref]) : null;
        if (!$pay) {
            return [null, $this->error($id, -31050, 'Order not found', $this->accountField())];
        }
        if ($pay['status'] !== 'pending' && $pay['status'] !== 'processing') {
            return [null, $this->error($id, -31051, 'Order is not payable', $this->accountField())];
        }
        if ((int) ($p['amount'] ?? -1) !== (int) round((float) $pay['amount'] * 100)) {
            return [null, $this->error($id, -31001, 'Incorrect amount')];
        }
        return [$pay, null];
    }

    private function checkPerform(mixed $id, array $p): array
    {
        [$pay, $err] = $this->validateAccount($id, $p);
        if ($err) {
            return $err;
        }
        if ($pay['gateway_state'] !== null && (int) $pay['gateway_state'] === 1) {
            return $this->error($id, -31052, 'Order already has a pending transaction', $this->accountField());
        }
        return $this->result($id, ['allow' => true]);
    }

    private function byTx(string $txId): ?array
    {
        return DB::row("SELECT * FROM payments WHERE gateway = 'payme' AND gateway_transaction_id = ?", [$txId]);
    }

    private function data(array $pay): array
    {
        return json_decode((string) $pay['gateway_data'], true) ?: [];
    }

    private function create(mixed $id, array $p): array
    {
        $txId = (string) ($p['id'] ?? '');
        if ($txId === '') {
            return $this->error($id, -32600, 'Invalid request');
        }
        $existing = $this->byTx($txId);
        if ($existing) {
            $d = $this->data($existing);
            if ((int) $existing['gateway_state'] !== 1) {
                return $this->error($id, -31008, 'Unable to complete operation');
            }
            if (self::nowMs() - (int) ($d['create_time'] ?? 0) > self::TIMEOUT_MS) {
                $this->markCancelled($existing, -1, 4);
                return $this->error($id, -31008, 'Transaction timed out');
            }
            return $this->result($id, ['create_time' => (int) $d['create_time'], 'transaction' => (string) $existing['id'], 'state' => 1]);
        }
        [$pay, $err] = $this->validateAccount($id, $p);
        if ($err) {
            return $err;
        }
        if ($pay['gateway_transaction_id'] !== null && (int) $pay['gateway_state'] === 1) {
            return $this->error($id, -31050, 'Another transaction is in progress', $this->accountField());
        }
        $d = $this->data($pay);
        $d['create_time'] = self::nowMs();
        $d['payme_time'] = (int) ($p['time'] ?? 0);
        DB::update('payments', ['gateway_transaction_id' => $txId, 'gateway_state' => 1, 'status' => 'processing', 'gateway_data' => json_encode($d)], 'id = :id', ['id' => $pay['id']]);
        return $this->result($id, ['create_time' => $d['create_time'], 'transaction' => (string) $pay['id'], 'state' => 1]);
    }

    private function perform(mixed $id, array $p): array
    {
        $pay = $this->byTx((string) ($p['id'] ?? ''));
        if (!$pay) {
            return $this->error($id, -31003, 'Transaction not found');
        }
        $d = $this->data($pay);
        $state = (int) $pay['gateway_state'];
        if ($state === 2) {
            return $this->result($id, ['transaction' => (string) $pay['id'], 'perform_time' => (int) $d['perform_time'], 'state' => 2]);
        }
        if ($state !== 1) {
            return $this->error($id, -31008, 'Unable to complete operation');
        }
        if (self::nowMs() - (int) ($d['create_time'] ?? 0) > self::TIMEOUT_MS) {
            $this->markCancelled($pay, -1, 4);
            return $this->error($id, -31008, 'Transaction timed out');
        }
        $d['perform_time'] = self::nowMs();
        DB::update('payments', ['gateway_state' => 2, 'gateway_data' => json_encode($d)], 'id = :id', ['id' => $pay['id']]);
        PaymentService::complete((int) $pay['id'], null, 'payme_perform');
        return $this->result($id, ['transaction' => (string) $pay['id'], 'perform_time' => $d['perform_time'], 'state' => 2]);
    }

    private function markCancelled(array $pay, int $state, int $reason): array
    {
        $d = $this->data($pay);
        $d['cancel_time'] = self::nowMs();
        $d['reason'] = $reason;
        DB::update('payments', ['gateway_state' => $state, 'status' => 'canceled', 'canceled_at' => date('Y-m-d H:i:s'), 'gateway_data' => json_encode($d)], 'id = :id', ['id' => $pay['id']]);
        return $d;
    }

    private function cancel(mixed $id, array $p): array
    {
        $pay = $this->byTx((string) ($p['id'] ?? ''));
        if (!$pay) {
            return $this->error($id, -31003, 'Transaction not found');
        }
        $state = (int) $pay['gateway_state'];
        $reason = (int) ($p['reason'] ?? 0);
        if ($state === 1) {
            $d = $this->markCancelled($pay, -1, $reason);
            return $this->result($id, ['transaction' => (string) $pay['id'], 'cancel_time' => $d['cancel_time'], 'state' => -1]);
        }
        if ($state === 2) {
            // Reverse the deposit only if the user still has the funds.
            try {
                $d = DB::transaction(function () use ($pay, $reason) {
                    Wallet::debit((int) $pay['user_id'], (float) $pay['amount'], 'adjustment', 'payment', (int) $pay['id'], 'Payme cancel ' . $pay['uuid']);
                    return $this->markCancelled($pay, -2, $reason);
                });
            } catch (InsufficientBalance) {
                return $this->error($id, -31007, 'Order completed, funds already used');
            }
            return $this->result($id, ['transaction' => (string) $pay['id'], 'cancel_time' => $d['cancel_time'], 'state' => -2]);
        }
        $d = $this->data($pay);
        return $this->result($id, ['transaction' => (string) $pay['id'], 'cancel_time' => (int) ($d['cancel_time'] ?? 0), 'state' => $state]);
    }

    private function check(mixed $id, array $p): array
    {
        $pay = $this->byTx((string) ($p['id'] ?? ''));
        if (!$pay) {
            return $this->error($id, -31003, 'Transaction not found');
        }
        $d = $this->data($pay);
        return $this->result($id, [
            'create_time' => (int) ($d['create_time'] ?? 0),
            'perform_time' => (int) ($d['perform_time'] ?? 0),
            'cancel_time' => (int) ($d['cancel_time'] ?? 0),
            'transaction' => (string) $pay['id'],
            'state' => (int) $pay['gateway_state'],
            'reason' => isset($d['reason']) ? (int) $d['reason'] : null,
        ]);
    }

    private function statement(mixed $id, array $p): array
    {
        $from = (int) ($p['from'] ?? 0);
        $to = (int) ($p['to'] ?? 0);
        $rows = DB::all("SELECT * FROM payments WHERE gateway = 'payme' AND gateway_transaction_id IS NOT NULL ORDER BY id");
        $out = [];
        foreach ($rows as $r) {
            $d = $this->data($r);
            $ct = (int) ($d['create_time'] ?? 0);
            if ($ct < $from || $ct > $to) {
                continue;
            }
            $out[] = [
                'id' => $r['gateway_transaction_id'],
                'time' => (int) ($d['payme_time'] ?? $ct),
                'amount' => (int) round((float) $r['amount'] * 100),
                'account' => [$this->accountField() => $r['uuid']],
                'create_time' => $ct,
                'perform_time' => (int) ($d['perform_time'] ?? 0),
                'cancel_time' => (int) ($d['cancel_time'] ?? 0),
                'transaction' => (string) $r['id'],
                'state' => (int) $r['gateway_state'],
                'reason' => isset($d['reason']) ? (int) $d['reason'] : null,
            ];
        }
        return $this->result($id, ['transactions' => $out]);
    }
}
