<?php
declare(strict_types=1);

namespace App\Services\Domain;

use App\Core\ActivityLog;
use App\Core\Crypto;
use App\Core\DB;
use App\Core\Settings;
use App\Services\InsufficientBalance;
use App\Services\Notifier;
use App\Services\Pricing;
use App\Services\Wallet;

final class DomainService
{
    public static function registrar(): RegistrarInterface
    {
        return new ManualRegistrar();
    }

    /** Split "example.uz" → ["example", "uz"]; supports multi-level TLDs present in DB. */
    public static function parse(string $input): ?array
    {
        $d = strtolower(trim($input));
        $d = preg_replace('#^https?://#', '', $d);
        $d = preg_replace('#^www\.#', '', (string) $d);
        $d = rtrim(explode('/', (string) $d)[0], '.');
        if (!preg_match('/^[a-z0-9-]+(\.[a-z0-9-]+)*$/', $d)) {
            return null;
        }
        $parts = explode('.', $d);
        if (count($parts) === 1) {
            return [$parts[0], null];
        }
        $tlds = array_column(DB::all('SELECT tld FROM domain_tlds WHERE is_active = 1'), 'tld');
        for ($i = 1; $i < count($parts); $i++) {
            $tld = implode('.', array_slice($parts, $i));
            if (in_array($tld, $tlds, true)) {
                return [implode('.', array_slice($parts, 0, $i)), $tld];
            }
        }
        return [$parts[0], implode('.', array_slice($parts, 1))];
    }

    public static function validSld(string $sld): bool
    {
        return (bool) preg_match('/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/', $sld) && !str_contains($sld, '--') ;
    }

    /** Availability for SLD across TLDs. */
    public static function search(string $query): array
    {
        $parsed = self::parse($query);
        if (!$parsed || !self::validSld($parsed[0])) {
            return [];
        }
        [$sld, $tld] = $parsed;
        $tlds = DB::all('SELECT * FROM domain_tlds WHERE is_active = 1 ORDER BY (tld = ?) DESC, sort_order LIMIT 8', [$tld ?? '']);
        $out = [];
        foreach ($tlds as $t) {
            $name = $sld . '.' . $t['tld'];
            $local = DB::value('SELECT 1 FROM domains WHERE name = ? AND status NOT IN (\'canceled\',\'failed\')', [$name]);
            $status = $local ? 'taken' : WhoisChecker::check($name, $t['whois_server']);
            $out[] = ['domain' => $name, 'tld' => $t['tld'], 'status' => $status, 'price' => (float) $t['register_price'], 'renew' => (float) $t['renew_price'], 'transfer' => $t['transfer_price'] !== null ? (float) $t['transfer_price'] : null];
        }
        return $out;
    }

    /** @return array{0:?int,1:?string} */
    public static function order(array $user, string $domainName, int $years, string $action, ?string $epp, ?string $coupon): array
    {
        $parsed = self::parse($domainName);
        if (!$parsed || !$parsed[1] || !self::validSld($parsed[0])) {
            return [null, __('domain.invalid')];
        }
        [$sld, $tld] = $parsed;
        $name = $sld . '.' . $tld;
        $t = DB::row('SELECT * FROM domain_tlds WHERE tld = ? AND is_active = 1', [$tld]);
        if (!$t) {
            return [null, __('domain.tld_unavailable')];
        }
        $years = max(1, min(10, $years));
        if ($action === 'transfer') {
            if ($t['transfer_price'] === null || trim((string) $epp) === '') {
                return [null, __('domain.epp_required')];
            }
            $price = (float) $t['transfer_price'];
            $years = 1;
        } else {
            $action = 'register';
            $price = (float) $t['register_price'] + (float) $t['renew_price'] * ($years - 1);
            $who = WhoisChecker::check($name, $t['whois_server']);
            if ($who === 'taken') {
                return [null, __('domain.taken')];
            }
        }
        if (DB::value('SELECT 1 FROM domains WHERE name = ? AND status NOT IN (\'canceled\',\'failed\')', [$name])) {
            return [null, __('domain.taken')];
        }
        $pct = Pricing::autoDiscountPercent('domain', $price, null, $user);
        $auto = round($price * $pct / 100, 2);
        [$c, $cDisc, $cErr] = Pricing::coupon($coupon, 'domain', $price - $auto, (int) $user['id']);
        if ($cErr) {
            return [null, $cErr];
        }
        $total = max(0, round($price - $auto - $cDisc, 2));
        $ns = trim((string) Settings::get('nameserver1')) . ',' . trim((string) Settings::get('nameserver2'));
        try {
            $domainId = DB::transaction(static function () use ($user, $name, $tld, $years, $action, $epp, $total, $ns, $c, $cDisc, $t): int {
                $subId = DB::insert('subscriptions', ['user_id' => $user['id'], 'type' => 'domain', 'period_months' => 12 * $years, 'price' => (float) $t['renew_price'], 'status' => 'pending']);
                $id = DB::insert('domains', [
                    'user_id' => $user['id'], 'subscription_id' => $subId, 'name' => $name, 'tld' => $tld, 'action' => $action,
                    'status' => $action === 'transfer' ? 'transferring' : 'pending', 'nameservers' => trim($ns, ','),
                    'registrar' => 'manual', 'epp_code' => $epp ? Crypto::encrypt($epp) : null,
                ]);
                Wallet::debit((int) $user['id'], $total, 'domain', 'domain', $id, ucfirst($action) . ' ' . $name . ' / ' . $years . 'y');
                if ($c) {
                    Pricing::recordCoupon($c, (int) $user['id'], 'domain', $id, $cDisc);
                }
                return $id;
            });
        } catch (InsufficientBalance $e) {
            return [null, $e->getMessage()];
        } catch (\PDOException $e) {
            if ($e->getCode() === '23000') {
                return [null, __('domain.taken')];
            }
            throw $e;
        }
        ActivityLog::log('domain.ordered', 'domain', $domainId, ['name' => $name, 'action' => $action, 'total' => $total]);
        $d = DB::row('SELECT * FROM domains WHERE id = ?', [$domainId]);
        $res = $action === 'transfer' ? self::registrar()->transfer($d, (string) $epp) : self::registrar()->register($d, $years, explode(',', (string) $d['nameservers']));
        if ($res->status === 'created') {
            self::activate($domainId, $years);
        }
        Notifier::user((int) $user['id'], 'domain_ordered', ['domain' => $name], '/services/domains/' . $domainId, 'info', true);
        return [$domainId, null];
    }

    public static function activate(int $domainId, ?int $years = null): void
    {
        DB::transaction(static function () use ($domainId, $years): void {
            $d = DB::row('SELECT * FROM domains WHERE id = ? FOR UPDATE', [$domainId]);
            if (!$d) {
                return;
            }
            $sub = DB::row('SELECT * FROM subscriptions WHERE id = ?', [$d['subscription_id']]);
            $months = $years ? $years * 12 : (int) ($sub['period_months'] ?? 12);
            $exp = $d['expires_at'] ?: date('Y-m-d H:i:s', strtotime('+' . $months . ' months'));
            DB::update('domains', ['status' => 'active', 'registered_at' => $d['registered_at'] ?: date('Y-m-d H:i:s'), 'expires_at' => $exp], 'id = :id', ['id' => $domainId]);
            DB::update('subscriptions', ['status' => 'active', 'starts_at' => date('Y-m-d H:i:s'), 'expires_at' => $exp, 'period_months' => 12], 'id = :id', ['id' => $d['subscription_id']]);
        });
        $d = DB::row('SELECT * FROM domains WHERE id = ?', [$domainId]);
        Notifier::user((int) $d['user_id'], 'domain_active', ['domain' => $d['name']], '/services/domains/' . $domainId, 'success');
        ActivityLog::log('domain.activated', 'domain', $domainId);
    }
}
