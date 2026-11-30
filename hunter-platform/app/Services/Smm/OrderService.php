<?php
declare(strict_types=1);

namespace App\Services\Smm;

use App\Core\ActivityLog;
use App\Core\DB;
use App\Services\InsufficientBalance;
use App\Services\Notifier;
use App\Services\Pricing;
use App\Services\Wallet;

/**
 * SMM order lifecycle.
 *
 * Statuses:
 *  pending           — paid, not yet sent (no provider mapped → handled manually by staff)
 *  awaiting_provider — sent but provider response was ambiguous; staff must verify
 *  processing / in_progress / completed / partial / canceled — mirrored from provider
 *  failed            — provider explicitly rejected; charge refunded automatically
 *  refunded          — fully refunded
 */
final class OrderService
{
    public static function quote(array $service, int $quantity, ?array $user, ?string $coupon = null): array
    {
        $base = round((float) $service['rate_per_1000'] * $quantity / 1000, 2);
        $pct = Pricing::autoDiscountPercent('smm', $base, (int) $service['category_id'], $user);
        $auto = round($base * $pct / 100, 2);
        [$c, $couponDiscount, $couponErr] = $user ? Pricing::coupon($coupon, 'smm', $base - $auto, (int) $user['id']) : [null, 0.0, null];
        $total = max(0, round($base - $auto - $couponDiscount, 2));
        return ['base' => $base, 'discount_percent' => $pct, 'discount' => round($auto + $couponDiscount, 2), 'total' => $total, 'coupon' => $c, 'coupon_error' => $couponErr];
    }

    /**
     * Validate, charge and create the order, then forward to the provider.
     * @return array{0:?int,1:?string} [orderId, error]
     */
    public static function place(array $user, int $serviceId, string $link, int $quantity, ?string $coupon = null): array
    {
        $service = DB::row('SELECT s.*, c.platform FROM services s JOIN categories c ON c.id = s.category_id WHERE s.id = ? AND s.is_active = 1 AND c.is_active = 1', [$serviceId]);
        if (!$service) {
            return [null, __('smm.service_unavailable')];
        }
        if ($quantity < (int) $service['min_qty'] || $quantity > (int) $service['max_qty']) {
            return [null, __('smm.quantity_range', ['min' => $service['min_qty'], 'max' => $service['max_qty']])];
        }
        if ($err = LinkValidator::validate($service['platform'], $link)) {
            return [null, $err];
        }
        $q = self::quote($service, $quantity, $user, $coupon);
        if ($q['coupon_error']) {
            return [null, $q['coupon_error']];
        }
        if ($q['total'] <= 0) {
            return [null, __('smm.amount_invalid')];
        }

        try {
            $orderId = DB::transaction(static function () use ($user, $service, $link, $quantity, $q): int {
                $orderId = DB::insert('orders', [
                    'user_id' => $user['id'],
                    'service_id' => $service['id'],
                    'provider_id' => $service['provider_id'],
                    'link' => $link,
                    'quantity' => $quantity,
                    'charge' => $q['total'],
                    'discount' => $q['discount'],
                    'status' => 'pending',
                    'coupon_id' => $q['coupon']['id'] ?? null,
                ]);
                Wallet::debit((int) $user['id'], $q['total'], 'order', 'order', $orderId, 'SMM #' . $orderId . ' — ' . tr($service['name']));
                if ($q['coupon']) {
                    Pricing::recordCoupon($q['coupon'], (int) $user['id'], 'order', $orderId, $q['discount']);
                }
                return $orderId;
            });
        } catch (InsufficientBalance $e) {
            return [null, $e->getMessage()];
        }

        ActivityLog::log('order.created', 'order', $orderId, ['service' => $service['id'], 'qty' => $quantity, 'charge' => $q['total']]);
        self::sendToProvider($orderId);
        return [$orderId, null];
    }

    /** Forward a pending order to its provider. Safe to call again for 'pending' orders. */
    public static function sendToProvider(int $orderId): void
    {
        $o = DB::row('SELECT o.*, s.provider_service_id FROM orders o JOIN services s ON s.id = o.service_id WHERE o.id = ?', [$orderId]);
        if (!$o || $o['status'] !== 'pending' || !$o['provider_id'] || !$o['provider_service_id']) {
            return; // manual service → stays pending for staff
        }
        $provider = DB::row('SELECT * FROM providers WHERE id = ? AND is_active = 1', [$o['provider_id']]);
        if (!$provider) {
            return;
        }
        // Mark as in-flight first so a crash can never cause a duplicate re-send.
        $claimed = DB::update('orders', ['status' => 'awaiting_provider'], 'id = :id AND status = \'pending\'', ['id' => $orderId]);
        if ($claimed !== 1) {
            return;
        }
        $res = ProviderFactory::make($provider)->addOrder((string) $o['provider_service_id'], $o['link'], (int) $o['quantity']);
        if ($res->success) {
            DB::update('orders', [
                'provider_order_id' => $res->data['order'],
                'status' => 'processing',
                'provider_response' => mb_substr($res->raw, 0, 2000),
                'error_message' => null,
            ], 'id = :id', ['id' => $orderId]);
            ActivityLog::log('order.sent', 'order', $orderId, ['provider_order' => $res->data['order']], 'system');
        } elseif ($res->definiteFailure) {
            DB::update('orders', ['status' => 'failed', 'error_message' => mb_substr((string) $res->error, 0, 490), 'provider_response' => mb_substr($res->raw, 0, 2000)], 'id = :id', ['id' => $orderId]);
            self::refund($orderId, null, 'Provider rejected: ' . $res->error, null, true);
            Notifier::user((int) $o['user_id'], 'order_failed', ['id' => $orderId], '/orders/' . $orderId, 'danger');
        } else {
            // Ambiguous — keep awaiting_provider, staff verifies on provider side.
            DB::update('orders', ['error_message' => mb_substr((string) $res->error, 0, 490), 'provider_response' => mb_substr($res->raw, 0, 2000)], 'id = :id', ['id' => $orderId]);
            ActivityLog::log('order.provider_unknown', 'order', $orderId, ['error' => $res->error], 'system');
        }
    }

    /**
     * Refund part or all of an order. $amount null = all remaining.
     * Idempotent-safe: never refunds more than charge - refunded_amount.
     */
    public static function refund(int $orderId, ?float $amount, string $reason, ?int $adminId = null, bool $markFailed = false): float
    {
        return DB::transaction(static function () use ($orderId, $amount, $reason, $adminId, $markFailed): float {
            $o = DB::row('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$orderId]);
            if (!$o) {
                return 0.0;
            }
            $refundable = round((float) $o['charge'] - (float) $o['refunded_amount'], 2);
            $amt = round(min($amount ?? $refundable, $refundable), 2);
            if ($amt <= 0) {
                return 0.0;
            }
            Wallet::credit((int) $o['user_id'], $amt, 'refund', 'order', $orderId, 'Refund SMM #' . $orderId . ' — ' . mb_substr($reason, 0, 120), $adminId);
            $newRefunded = round((float) $o['refunded_amount'] + $amt, 2);
            $data = ['refunded_amount' => $newRefunded];
            if (!$markFailed) {
                $data['status'] = $newRefunded >= (float) $o['charge'] ? 'refunded' : ($o['status'] === 'completed' ? 'partial' : $o['status']);
            }
            DB::update('orders', $data, 'id = :id', ['id' => $orderId]);
            ActivityLog::log('order.refunded', 'order', $orderId, ['amount' => $amt, 'reason' => $reason], $adminId ? 'admin' : 'system', $adminId);
            return $amt;
        });
    }

    /** Poll providers for status updates (cron). Returns number of updated orders. */
    public static function syncStatuses(int $limit = 300): int
    {
        $rows = DB::all("SELECT o.* FROM orders o WHERE o.provider_order_id IS NOT NULL AND o.status IN ('processing','in_progress') ORDER BY o.last_checked_at IS NULL DESC, o.last_checked_at ASC LIMIT " . (int) $limit);
        $byProvider = [];
        foreach ($rows as $r) {
            $byProvider[(int) $r['provider_id']][] = $r;
        }
        $updated = 0;
        foreach ($byProvider as $pid => $orders) {
            $provider = DB::row('SELECT * FROM providers WHERE id = ?', [$pid]);
            if (!$provider) {
                continue;
            }
            $driver = ProviderFactory::make($provider);
            foreach (array_chunk($orders, 100) as $chunk) {
                $res = $driver->status(array_column($chunk, 'provider_order_id'));
                if (!$res->success) {
                    continue;
                }
                foreach ($chunk as $o) {
                    $st = $res->data[(string) $o['provider_order_id']] ?? null;
                    DB::update('orders', ['last_checked_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $o['id']]);
                    if (!$st) {
                        continue;
                    }
                    $updated += self::applyProviderStatus($o, $st) ? 1 : 0;
                }
            }
        }
        return $updated;
    }

    public static function applyProviderStatus(array $o, array $st): bool
    {
        $map = ['pending' => 'processing', 'processing' => 'processing', 'in_progress' => 'in_progress', 'completed' => 'completed', 'partial' => 'partial', 'canceled' => 'canceled', 'cancelled' => 'canceled'];
        $new = $map[$st['status']] ?? null;
        if ($new === null) {
            return false;
        }
        $data = ['start_count' => $st['start_count'], 'remains' => $st['remains']];
        if ($new !== $o['status']) {
            $data['status'] = $new;
        }
        DB::update('orders', $data, 'id = :id', ['id' => $o['id']]);
        if ($new === $o['status']) {
            return false;
        }
        if ($new === 'canceled') {
            self::refund((int) $o['id'], null, 'Canceled by provider');
            DB::update('orders', ['status' => 'canceled'], 'id = :id', ['id' => $o['id']]);
            Notifier::user((int) $o['user_id'], 'order_canceled', ['id' => $o['id']], '/orders/' . $o['id'], 'warning');
        } elseif ($new === 'partial') {
            $remains = max(0, (int) ($st['remains'] ?? 0));
            $amt = $o['quantity'] > 0 ? round((float) $o['charge'] * min($remains, (int) $o['quantity']) / (int) $o['quantity'], 2) : 0;
            if ($amt > 0) {
                self::refund((int) $o['id'], $amt, 'Partial: ' . $remains . ' not delivered');
            }
            DB::update('orders', ['status' => 'partial'], 'id = :id', ['id' => $o['id']]);
            Notifier::user((int) $o['user_id'], 'order_partial', ['id' => $o['id'], 'amount' => money($amt)], '/orders/' . $o['id'], 'info');
        } elseif ($new === 'completed') {
            Notifier::user((int) $o['user_id'], 'order_completed', ['id' => $o['id']], '/orders/' . $o['id'], 'success');
        }
        return true;
    }
}
