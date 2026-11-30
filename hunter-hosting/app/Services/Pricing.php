<?php
declare(strict_types=1);
namespace Hunter\Services;

use Hunter\Core\{DB, Setting};

final class Pricing
{
    public const DEFAULT_DISCOUNTS = [1 => 0, 3 => 0, 6 => 5, 12 => 10, 24 => 15];

    /** @return array<int,int> months => discount percent */
    public static function discounts(): array
    {
        $d = json_decode(Setting::get('period_discounts'), true);
        if (!is_array($d) || !$d) {
            return self::DEFAULT_DISCOUNTS;
        }
        $out = [];
        foreach ($d as $m => $pct) {
            if ((int) $m > 0) {
                $out[(int) $m] = max(0, min(90, (int) $pct));
            }
        }
        ksort($out);
        return $out ?: self::DEFAULT_DISCOUNTS;
    }

    /** Periods offered for a plan. yearly_only plans hold their yearly price in price_month. */
    public static function periods(array $plan): array
    {
        if ((int) $plan['yearly_only'] === 1) {
            return [12 => 0];
        }
        return self::discounts();
    }

    public static function planPrice(array $plan, int $months): float
    {
        $periods = self::periods($plan);
        if (!isset($periods[$months])) {
            throw new \InvalidArgumentException('Invalid billing period');
        }
        if ((int) $plan['yearly_only'] === 1) {
            return round((float) $plan['price_month'], 2);
        }
        $gross = (float) $plan['price_month'] * $months;
        return round($gross * (1 - $periods[$months] / 100) / 100) * 100;
    }

    /** Effective per-month price for display. */
    public static function perMonth(array $plan, int $months): float
    {
        return $months > 0 ? round(self::planPrice($plan, $months) / $months) : 0.0;
    }

    public static function domainPrice(array $tld, int $years): float
    {
        return match ($years) {
            1 => (float) $tld['price_1y'],
            2 => (float) $tld['price_2y'],
            3 => (float) $tld['price_3y'],
            default => throw new \InvalidArgumentException('Invalid domain period'),
        };
    }

    /** @return array{promo:?array,discount:float,error:?string} */
    public static function applyPromo(?string $code, float $subtotal): array
    {
        $code = trim((string) $code);
        if ($code === '') {
            return ['promo' => null, 'discount' => 0.0, 'error' => null];
        }
        $p = DB::one('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1', [strtoupper($code)]);
        if (!$p || ($p['expires_at'] && strtotime($p['expires_at']) < time()) || ((int) $p['max_uses'] > 0 && (int) $p['used'] >= (int) $p['max_uses'])) {
            return ['promo' => null, 'discount' => 0.0, 'error' => 'promo.invalid'];
        }
        $disc = $p['kind'] === 'percent' ? round($subtotal * (float) $p['value'] / 100) : (float) $p['value'];
        $disc = min($disc, $subtotal);
        return ['promo' => $p, 'discount' => $disc, 'error' => null];
    }

    public static function tld(string $tld): ?array
    {
        return DB::one('SELECT * FROM tlds WHERE tld = ? AND is_active = 1', [ltrim(strtolower($tld), '.')]);
    }
}
