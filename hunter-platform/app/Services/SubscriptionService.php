<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\ActivityLog;
use App\Core\DB;

/** Renewals, expiry notices, auto-renew and expiration (run from cron). */
final class SubscriptionService
{
    public const NOTICE_DAYS = [14, 7, 3, 1];

    public static function label(array $sub): string
    {
        if ($sub['type'] === 'domain') {
            return (string) DB::value('SELECT name FROM domains WHERE subscription_id = ?', [$sub['id']]);
        }
        $a = DB::row('SELECT a.domain, p.name FROM hosting_accounts a LEFT JOIN hosting_plans p ON p.id = a.plan_id WHERE a.subscription_id = ?', [$sub['id']]);
        return trim(tr($a['name'] ?? '') . ' ' . ($a['domain'] ?? ''));
    }

    /** Renew for $months (domains: 12/24/...). Debits balance. @return ?string error */
    public static function renew(int $subId, int $userId, ?int $months = null, bool $auto = false): ?string
    {
        try {
            DB::transaction(static function () use ($subId, $userId, $months): void {
                $sub = DB::row('SELECT * FROM subscriptions WHERE id = ? AND user_id = ? FOR UPDATE', [$subId, $userId]);
                if (!$sub || !in_array($sub['status'], ['active', 'expired', 'suspended'], true)) {
                    throw new \DomainException(__('services.cannot_renew'));
                }
                $months = $months ?: (int) $sub['period_months'];
                if ($sub['type'] === 'domain') {
                    $months = max(12, (int) (ceil($months / 12) * 12));
                    $d = DB::row('SELECT d.*, t.renew_price FROM domains d JOIN domain_tlds t ON t.tld = d.tld WHERE d.subscription_id = ?', [$subId]);
                    $price = (float) ($d['renew_price'] ?? $sub['price']) * ($months / 12);
                } else {
                    $plan = DB::row('SELECT * FROM hosting_plans WHERE id = ?', [$sub['plan_id']]);
                    $price = $plan ? \App\Services\Hosting\HostingService::priceFor($plan, $months) : null;
                    $price ??= (float) $sub['price'] * $months / max(1, (int) $sub['period_months']);
                }
                $base = $sub['expires_at'] && strtotime($sub['expires_at']) > time() ? $sub['expires_at'] : date('Y-m-d H:i:s');
                $newExp = date('Y-m-d H:i:s', strtotime($base . ' +' . $months . ' months'));
                Wallet::debit($userId, round($price, 2), 'renewal', 'subscription', $subId, 'Renew ' . self::label($sub) . ' / ' . $months . 'm');
                DB::update('subscriptions', ['expires_at' => $newExp, 'status' => 'active', 'last_notice_days' => null], 'id = :id', ['id' => $subId]);
                if ($sub['type'] === 'domain') {
                    DB::query("UPDATE domains SET expires_at = ?, status = IF(status='expired','active',status) WHERE subscription_id = ?", [$newExp, $subId]);
                } else {
                    // Expired/suspended accounts require unsuspension by staff or API.
                    DB::query("UPDATE hosting_accounts SET status = IF(status='suspended','active',status) WHERE subscription_id = ?", [$subId]);
                }
            });
        } catch (InsufficientBalance $e) {
            return $e->getMessage();
        } catch (\DomainException $e) {
            return $e->getMessage();
        }
        ActivityLog::log($auto ? 'subscription.auto_renewed' : 'subscription.renewed', 'subscription', $subId, [], $auto ? 'system' : null);
        Notifier::user($userId, 'renewed', ['service' => self::label(DB::row('SELECT * FROM subscriptions WHERE id = ?', [$subId]))], '/services', 'success');
        return null;
    }

    /** Cron task. Returns stats. */
    public static function processExpirations(): array
    {
        $stats = ['notices' => 0, 'renewed' => 0, 'expired' => 0];
        $subs = DB::all("SELECT * FROM subscriptions WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= ?", [date('Y-m-d H:i:s', strtotime('+15 days'))]);
        foreach ($subs as $s) {
            $daysLeft = (int) floor((strtotime($s['expires_at']) - time()) / 86400);
            if ($daysLeft <= 1 && $s['auto_renew']) {
                if (self::renew((int) $s['id'], (int) $s['user_id'], null, true) === null) {
                    $stats['renewed']++;
                    continue;
                }
            }
            if (strtotime($s['expires_at']) <= time()) {
                DB::update('subscriptions', ['status' => 'expired'], 'id = :id', ['id' => $s['id']]);
                if ($s['type'] === 'domain') {
                    DB::query("UPDATE domains SET status = 'expired' WHERE subscription_id = ?", [$s['id']]);
                } else {
                    DB::query("UPDATE hosting_accounts SET status = 'suspended' WHERE subscription_id = ? AND status = 'active'", [$s['id']]);
                }
                Notifier::user((int) $s['user_id'], 'expired', ['service' => self::label($s)], '/services', 'danger', true);
                ActivityLog::log('subscription.expired', 'subscription', (int) $s['id'], [], 'system');
                $stats['expired']++;
                continue;
            }
            foreach (self::NOTICE_DAYS as $d) {
                if ($daysLeft <= $d && ($s['last_notice_days'] === null || (int) $s['last_notice_days'] > $d)) {
                    Notifier::user((int) $s['user_id'], 'expiring', ['service' => self::label($s), 'days' => max(0, $daysLeft), 'date' => fmt_date($s['expires_at'], false)], '/services', 'warning', true);
                    DB::update('subscriptions', ['last_notice_days' => $d], 'id = :id', ['id' => $s['id']]);
                    $stats['notices']++;
                    break;
                }
            }
        }
        return $stats;
    }
}
