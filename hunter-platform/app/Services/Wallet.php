<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Crypto;
use App\Core\DB;

/**
 * The only place where user balances change. Every change locks the user row
 * (SELECT ... FOR UPDATE) and writes an immutable ledger row in `transactions`.
 */
final class Wallet
{
    public static function credit(int $userId, float $amount, string $type, ?string $refType = null, ?int $refId = null, ?string $desc = null, ?int $adminId = null): int
    {
        if ($amount <= 0) {
            throw new \InvalidArgumentException('Credit amount must be positive');
        }
        return self::apply($userId, round($amount, 2), $type, $refType, $refId, $desc, $adminId);
    }

    public static function debit(int $userId, float $amount, string $type, ?string $refType = null, ?int $refId = null, ?string $desc = null, ?int $adminId = null, bool $allowNegative = false): int
    {
        if ($amount <= 0) {
            throw new \InvalidArgumentException('Debit amount must be positive');
        }
        return self::apply($userId, -round($amount, 2), $type, $refType, $refId, $desc, $adminId, $allowNegative);
    }

    private static function apply(int $userId, float $delta, string $type, ?string $refType, ?int $refId, ?string $desc, ?int $adminId, bool $allowNegative = false): int
    {
        return DB::transaction(static function () use ($userId, $delta, $type, $refType, $refId, $desc, $adminId, $allowNegative): int {
            $balance = DB::value('SELECT balance FROM users WHERE id = ? FOR UPDATE', [$userId]);
            if ($balance === null) {
                throw new \RuntimeException('User not found');
            }
            $before = (float) $balance;
            $after = round($before + $delta, 2);
            if ($after < 0 && !$allowNegative) {
                throw new InsufficientBalance(__('errors.insufficient_balance'));
            }
            DB::update('users', ['balance' => $after], 'id = :id', ['id' => $userId]);
            return DB::insert('transactions', [
                'uuid' => Crypto::uuid(),
                'user_id' => $userId,
                'type' => $type,
                'amount' => $delta,
                'balance_before' => $before,
                'balance_after' => $after,
                'reference_type' => $refType,
                'reference_id' => $refId,
                'description' => $desc !== null ? mb_substr($desc, 0, 250) : null,
                'admin_id' => $adminId,
            ]);
        });
    }
}
