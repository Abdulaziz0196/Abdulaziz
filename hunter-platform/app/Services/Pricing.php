<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\DB;

/** Discounts (automatic rules + personal discount) and coupon validation. */
final class Pricing
{
    /** Best automatic discount percent for scope/category/amount, incl. user personal discount. */
    public static function autoDiscountPercent(string $scope, float $amount, ?int $categoryId, ?array $user): float
    {
        $now = date('Y-m-d H:i:s');
        $best = (float) DB::value(
            'SELECT COALESCE(MAX(percent),0) FROM discount_rules WHERE is_active = 1 AND scope IN (?, \'all\') AND min_amount <= ?
             AND (category_id IS NULL OR category_id = ?) AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at >= ?)',
            [$scope, $amount, $categoryId ?? 0, $now, $now]
        );
        $personal = $user ? (float) $user['discount_percent'] : 0.0;
        return min(90.0, max($best, $personal));
    }

    /**
     * Validate a coupon. Returns [couponRow|null, discountAmount, errorMessage|null].
     */
    public static function coupon(?string $code, string $scope, float $amount, int $userId): array
    {
        $code = strtoupper(trim((string) $code));
        if ($code === '') {
            return [null, 0.0, null];
        }
        $c = DB::row('SELECT * FROM coupons WHERE code = ? AND is_active = 1', [$code]);
        $now = time();
        if (!$c
            || ($c['starts_at'] && strtotime($c['starts_at']) > $now)
            || ($c['expires_at'] && strtotime($c['expires_at']) < $now)
            || ($c['applies_to'] !== 'all' && $c['applies_to'] !== $scope)) {
            return [null, 0.0, __('coupon.invalid')];
        }
        if ((int) $c['max_uses'] > 0 && (int) $c['used_count'] >= (int) $c['max_uses']) {
            return [null, 0.0, __('coupon.exhausted')];
        }
        if ((int) $c['per_user_limit'] > 0) {
            $used = (int) DB::value('SELECT COUNT(*) FROM coupon_uses WHERE coupon_id = ? AND user_id = ?', [$c['id'], $userId]);
            if ($used >= (int) $c['per_user_limit']) {
                return [null, 0.0, __('coupon.already_used')];
            }
        }
        if ($amount < (float) $c['min_amount']) {
            return [null, 0.0, __('coupon.min_amount', ['amount' => money($c['min_amount'])])];
        }
        $discount = $c['type'] === 'percent' ? $amount * min(100, (float) $c['value']) / 100 : (float) $c['value'];
        return [$c, round(min($discount, $amount), 2), null];
    }

    public static function recordCoupon(array $coupon, int $userId, string $refType, int $refId, float $discount): void
    {
        DB::insert('coupon_uses', ['coupon_id' => $coupon['id'], 'user_id' => $userId, 'reference_type' => $refType, 'reference_id' => $refId, 'discount' => $discount]);
        DB::query('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [$coupon['id']]);
    }
}
