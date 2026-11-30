<?php
declare(strict_types=1);

namespace App\Services\Hosting;

use App\Core\ActivityLog;
use App\Core\DB;
use App\Services\InsufficientBalance;
use App\Services\Notifier;
use App\Services\Pricing;
use App\Services\Wallet;

final class HostingService
{
    public const PERIODS = [1 => 'price_monthly', 3 => 'price_quarterly', 6 => 'price_semiannual', 12 => 'price_annual'];

    public static function provisioner(?array $server): ProvisionerInterface
    {
        return match ($server['driver'] ?? 'manual') {
            'whm' => new WhmProvisioner(),
            default => new ManualProvisioner(),
        };
    }

    public static function priceFor(array $plan, int $months): ?float
    {
        $col = self::PERIODS[$months] ?? null;
        if ($col === null) {
            return null;
        }
        $p = $plan[$col];
        return $p === null || (float) $p <= 0 ? null : (float) $p;
    }

    /** @return array{0:?int,1:?string} [hostingAccountId, error] */
    public static function order(array $user, int $planId, int $months, string $domain, ?string $os, ?string $coupon): array
    {
        $plan = DB::row('SELECT * FROM hosting_plans WHERE id = ? AND is_active = 1', [$planId]);
        if (!$plan) {
            return [null, __('hosting.plan_unavailable')];
        }
        $price = self::priceFor($plan, $months);
        if ($price === null) {
            return [null, __('hosting.period_unavailable')];
        }
        $domain = strtolower(trim($domain));
        if ($plan['type'] === 'shared' && !preg_match('/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $domain)) {
            return [null, __('hosting.domain_invalid')];
        }
        if ($plan['type'] !== 'shared') {
            $allowedOs = array_map('trim', explode(',', (string) $plan['os_options']));
            if ($os === null || !in_array($os, $allowedOs, true)) {
                return [null, __('hosting.os_invalid')];
            }
            $domain = $domain !== '' && preg_match('/^[a-z0-9.-]{3,190}$/', $domain) ? $domain : '';
        }
        $pct = Pricing::autoDiscountPercent('hosting', $price, null, $user);
        $auto = round($price * $pct / 100, 2);
        [$c, $cDisc, $cErr] = Pricing::coupon($coupon, 'hosting', $price - $auto, (int) $user['id']);
        if ($cErr) {
            return [null, $cErr];
        }
        $total = max(0, round($price - $auto - $cDisc, 2));
        $subType = $plan['type'] === 'shared' ? 'hosting' : $plan['type'];

        try {
            [$accId, $subId] = DB::transaction(static function () use ($user, $plan, $months, $total, $subType, $domain, $os, $c, $cDisc): array {
                $subId = DB::insert('subscriptions', [
                    'user_id' => $user['id'], 'type' => $subType, 'plan_id' => $plan['id'], 'period_months' => $months,
                    'price' => $total, 'status' => 'pending', 'auto_renew' => 0,
                ]);
                $accId = DB::insert('hosting_accounts', [
                    'user_id' => $user['id'], 'plan_id' => $plan['id'], 'server_id' => $plan['server_id'], 'subscription_id' => $subId,
                    'type' => $plan['type'], 'domain' => $domain ?: null, 'os' => $os,
                    'username' => $plan['type'] === 'shared' ? self::makeUsername($domain) : null, 'status' => 'pending',
                ]);
                Wallet::debit((int) $user['id'], $total, $subType === 'hosting' ? 'hosting' : 'vps', 'hosting_account', $accId, strtoupper($subType) . ' ' . tr($plan['name']) . ' / ' . $months . 'm');
                if ($c) {
                    Pricing::recordCoupon($c, (int) $user['id'], 'hosting_account', $accId, $cDisc);
                }
                return [$accId, $subId];
            });
        } catch (InsufficientBalance $e) {
            return [null, $e->getMessage()];
        }
        ActivityLog::log('hosting.ordered', 'hosting_account', $accId, ['plan' => $plan['id'], 'months' => $months, 'total' => $total]);
        self::provision($accId);
        Notifier::user((int) $user['id'], 'hosting_ordered', ['plan' => tr($plan['name'])], '/services/hosting/' . $accId, 'info', true);
        return [$accId, null];
    }

    public static function makeUsername(string $domain): string
    {
        $base = preg_replace('/[^a-z0-9]/', '', explode('.', $domain)[0]) ?: 'user';
        $base = substr(ctype_alpha($base[0]) ? $base : 'h' . $base, 0, 7);
        do {
            $u = $base . random_int(10, 99);
        } while (DB::value('SELECT 1 FROM hosting_accounts WHERE username = ?', [$u]));
        return $u;
    }

    /** Try automatic provisioning. Activates the subscription only on confirmed success. */
    public static function provision(int $accountId): ProvisionResult
    {
        $acc = DB::row('SELECT a.*, u.email FROM hosting_accounts a JOIN users u ON u.id = a.user_id WHERE a.id = ?', [$accountId]);
        $plan = $acc ? DB::row('SELECT * FROM hosting_plans WHERE id = ?', [$acc['plan_id']]) : null;
        $server = $acc && $acc['server_id'] ? DB::row('SELECT * FROM servers WHERE id = ?', [$acc['server_id']]) : null;
        if (!$acc || !$plan) {
            return new ProvisionResult('error', 'Account not found');
        }
        if (!$server || $acc['type'] !== 'shared') {
            self::log($accountId, 'Awaiting manual provisioning (no automatic server driver)');
            return new ProvisionResult('pending', 'manual');
        }
        $password = self::randomPassword();
        $res = self::provisioner($server)->create($acc, $plan, $server, $password);
        self::log($accountId, strtoupper($res->status) . ': ' . $res->message);
        if ($res->status === 'created') {
            self::activate($accountId, $res->data['ip'] ?? $server['ip_address']);
            // Password is e-mailed once and never stored in the database.
            $u = DB::row('SELECT name, email, lang FROM users WHERE id = ?', [$acc['user_id']]);
            \App\Core\Mailer::sendTemplate($u['email'], $u['lang'] ?: 'uz', 'hosting_credentials', [
                'name' => $u['name'], 'domain' => $acc['domain'], 'username' => $acc['username'], 'password' => $password,
                'host' => $server['hostname'], 'panel' => 'https://' . $server['hostname'] . ':2083',
            ]);
            Notifier::user((int) $acc['user_id'], 'hosting_active', ['domain' => (string) $acc['domain']], '/services/hosting/' . $accountId, 'success');
        } elseif ($res->status === 'error') {
            DB::update('hosting_accounts', ['status' => 'failed'], 'id = :id', ['id' => $accountId]);
        }
        return $res;
    }

    /** Called after confirmed provisioning (API success or staff confirmation). */
    public static function activate(int $accountId, ?string $ip = null): void
    {
        DB::transaction(static function () use ($accountId, $ip): void {
            $acc = DB::row('SELECT * FROM hosting_accounts WHERE id = ? FOR UPDATE', [$accountId]);
            if (!$acc) {
                return;
            }
            $sub = DB::row('SELECT * FROM subscriptions WHERE id = ? FOR UPDATE', [$acc['subscription_id']]);
            DB::update('hosting_accounts', ['status' => 'active', 'ip_address' => $ip ?: $acc['ip_address']], 'id = :id', ['id' => $accountId]);
            if ($sub && $sub['status'] === 'pending') {
                DB::update('subscriptions', [
                    'status' => 'active',
                    'starts_at' => date('Y-m-d H:i:s'),
                    'expires_at' => date('Y-m-d H:i:s', strtotime('+' . (int) $sub['period_months'] . ' months')),
                ], 'id = :id', ['id' => $sub['id']]);
            } elseif ($sub && $sub['status'] === 'suspended') {
                DB::update('subscriptions', ['status' => 'active'], 'id = :id', ['id' => $sub['id']]);
            }
        });
        ActivityLog::log('hosting.activated', 'hosting_account', $accountId);
    }

    public static function log(int $accountId, string $line): void
    {
        DB::query('UPDATE hosting_accounts SET provision_log = CONCAT(COALESCE(provision_log, \'\'), ?) WHERE id = ?', ['[' . date('Y-m-d H:i') . '] ' . $line . "\n", $accountId]);
    }

    public static function randomPassword(int $len = 16): string
    {
        $chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#%';
        $p = '';
        for ($i = 0; $i < $len; $i++) {
            $p .= $chars[random_int(0, strlen($chars) - 1)];
        }
        return $p . random_int(0, 9);
    }
}
