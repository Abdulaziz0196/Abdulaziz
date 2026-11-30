<?php
declare(strict_types=1);
namespace Hunter\Services;

use Hunter\Core\{DB, Audit, Mailer};

final class Billing
{
    public static function invoiceNumber(int $id): string
    {
        return 'HH' . date('ym') . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
    }

    private static function newInvoice(array $d): array
    {
        $d += ['status' => 'unpaid', 'discount' => 0, 'created_at' => now(), 'due_at' => date('Y-m-d H:i:s', time() + 86400 * 3), 'number' => 'tmp' . bin2hex(random_bytes(6))];
        $id = DB::insert('invoices', $d);
        DB::update('invoices', ['number' => self::invoiceNumber($id)], 'id = ?', [$id]);
        return DB::one('SELECT * FROM invoices WHERE id = ?', [$id]);
    }

    /**
     * Create an order (plan and/or domain registration) and its unpaid invoice.
     * @param array|null $plan  plans row (null for domain-only order)
     * @return array invoice row
     * @throws \InvalidArgumentException with a translation key as message
     */
    public static function createOrder(array $user, ?array $plan, int $months, ?string $domain, bool $registerDomain, int $years, ?string $promoCode, array $config = []): array
    {
        if ($plan === null && !$registerDomain) {
            throw new \InvalidArgumentException('order.nothing');
        }
        $items = [];
        $subtotal = 0.0;
        $freeDomain = false;
        if ($plan !== null) {
            $price = Pricing::planPrice($plan, $months) + (float) $plan['setup_fee'];
            $items[] = ['kind' => 'plan', 'plan_id' => $plan['id'], 'domain' => $domain ?: null, 'months' => $months, 'price' => $price, 'config' => $config];
            $subtotal += $price;
            $freeDomain = (int) $plan['free_domain'] === 1 && $months >= 12 && $years === 1;
        }
        if ($registerDomain) {
            if (!$domain) {
                throw new \InvalidArgumentException('order.domain_required');
            }
            [, $tldName] = DomainService::split($domain);
            $tld = Pricing::tld($tldName);
            if (!$tld) {
                throw new \InvalidArgumentException('order.tld_unsupported');
            }
            if (DB::one("SELECT id FROM domains WHERE name = ? AND status <> 'cancelled'", [$domain])) {
                throw new \InvalidArgumentException('order.domain_taken');
            }
            $dp = Pricing::domainPrice($tld, $years);
            $price = $freeDomain ? 0.0 : $dp;
            $items[] = ['kind' => 'domain', 'plan_id' => null, 'domain' => $domain, 'months' => $years * 12, 'price' => $price, 'config' => $freeDomain ? ['free' => true] : []];
            $subtotal += $price;
        }
        $promo = Pricing::applyPromo($promoCode, $subtotal);
        if ($promo['error']) {
            throw new \InvalidArgumentException($promo['error']);
        }
        $total = max(0.0, $subtotal - $promo['discount']);

        return DB::tx(function () use ($user, $items, $subtotal, $promo, $total, $plan, $domain) {
            $orderId = DB::insert('orders', [
                'user_id' => $user['id'], 'status' => 'pending', 'subtotal' => $subtotal, 'discount' => $promo['discount'],
                'total' => $total, 'promo_id' => $promo['promo']['id'] ?? null, 'created_at' => now(),
            ]);
            foreach ($items as $it) {
                DB::insert('order_items', [
                    'order_id' => $orderId, 'kind' => $it['kind'], 'plan_id' => $it['plan_id'], 'domain' => $it['domain'],
                    'months' => $it['months'], 'price' => $it['price'], 'config' => $it['config'] ? json_encode($it['config'], JSON_UNESCAPED_UNICODE) : null,
                ]);
            }
            $desc = ($plan['name'] ?? 'Domain') . ($domain ? ' — ' . $domain : '');
            $inv = self::newInvoice([
                'user_id' => $user['id'], 'kind' => 'order', 'order_id' => $orderId, 'description' => substr($desc, 0, 250),
                'subtotal' => $subtotal, 'discount' => $promo['discount'], 'total' => $total,
            ]);
            Audit::log('order.create', 'invoice', (int) $inv['id'], ['total' => $total], (int) $user['id']);
            return $inv;
        });
    }

    public static function createTopup(array $user, float $amount): array
    {
        return self::newInvoice([
            'user_id' => $user['id'], 'kind' => 'topup', 'description' => 'Balance top-up',
            'subtotal' => $amount, 'total' => $amount, 'due_at' => date('Y-m-d H:i:s', time() + 86400),
        ]);
    }

    public static function createServiceRenewal(array $service): ?array
    {
        $exists = DB::one("SELECT * FROM invoices WHERE kind='renewal' AND ref_type='service' AND ref_id = ? AND status='unpaid'", [$service['id']]);
        if ($exists) {
            return $exists;
        }
        $plan = DB::one('SELECT name FROM plans WHERE id = ?', [$service['plan_id']]);
        return self::newInvoice([
            'user_id' => $service['user_id'], 'kind' => 'renewal', 'ref_type' => 'service', 'ref_id' => $service['id'],
            'description' => 'Renewal: ' . ($plan['name'] ?? '') . ' ' . $service['domain'],
            'subtotal' => $service['price'], 'total' => $service['price'], 'due_at' => $service['next_due_at'] ?: now(),
        ]);
    }

    public static function createDomainRenewal(array $domain): ?array
    {
        $exists = DB::one("SELECT * FROM invoices WHERE kind='renewal' AND ref_type='domain' AND ref_id = ? AND status='unpaid'", [$domain['id']]);
        if ($exists) {
            return $exists;
        }
        [, $tldName] = DomainService::split($domain['name']);
        $tld = DB::one('SELECT * FROM tlds WHERE tld = ?', [$tldName]);
        if (!$tld) {
            return null;
        }
        return self::newInvoice([
            'user_id' => $domain['user_id'], 'kind' => 'renewal', 'ref_type' => 'domain', 'ref_id' => $domain['id'],
            'description' => 'Domain renewal: ' . $domain['name'], 'subtotal' => $tld['renew_price'], 'total' => $tld['renew_price'],
            'due_at' => $domain['expires_at'] ?: now(),
        ]);
    }

    /** Pay an invoice from account balance. */
    public static function payWithBalance(array $user, array $invoice): bool
    {
        if ($invoice['kind'] === 'topup' || $invoice['status'] !== 'unpaid') {
            return false;
        }
        $ok = DB::tx(function () use ($user, $invoice) {
            $u = DB::one('SELECT balance FROM users WHERE id = ? FOR UPDATE', [$user['id']]);
            if (!$u || (float) $u['balance'] < (float) $invoice['total']) {
                return false;
            }
            DB::exec('UPDATE users SET balance = balance - ? WHERE id = ?', [$invoice['total'], $user['id']]);
            return true;
        });
        if (!$ok) {
            return false;
        }
        self::markPaid((int) $invoice['id'], 'balance', null, null);
        return true;
    }

    /** Idempotent. Marks an invoice paid and fulfils it. Returns true if this call performed the transition. */
    public static function markPaid(int $invoiceId, string $method, ?string $txn, ?string $raw, ?string $reference = null): bool
    {
        $inv = DB::tx(function () use ($invoiceId, $method, $txn, $raw, $reference) {
            $inv = DB::one('SELECT * FROM invoices WHERE id = ? FOR UPDATE', [$invoiceId]);
            if (!$inv || $inv['status'] === 'paid') {
                return null;
            }
            DB::update('invoices', ['status' => 'paid', 'paid_at' => now(), 'payment_method' => $method], 'id = ?', [$invoiceId]);
            $pay = $txn !== null ? DB::one('SELECT id FROM payments WHERE invoice_id = ? AND method = ? AND provider_txn = ?', [$invoiceId, $method, $txn]) : null;
            if (!$pay) {
                $pay = DB::one("SELECT id FROM payments WHERE invoice_id = ? AND method = ? AND status = 'pending' ORDER BY id DESC LIMIT 1", [$invoiceId, $method]);
            }
            if ($pay) {
                DB::update('payments', ['status' => 'completed', 'completed_at' => now(), 'raw' => $raw ?? null], 'id = ?', [$pay['id']]);
            } else {
                DB::insert('payments', [
                    'invoice_id' => $invoiceId, 'user_id' => $inv['user_id'], 'method' => $method, 'amount' => $inv['total'],
                    'status' => 'completed', 'provider_txn' => $txn, 'reference' => $reference, 'raw' => $raw, 'created_at' => now(), 'completed_at' => now(),
                ]);
            }
            self::fulfil($inv);
            return $inv;
        });
        if ($inv === null) {
            return false;
        }
        Audit::log('invoice.paid', 'invoice', $invoiceId, ['method' => $method, 'txn' => $txn], (int) $inv['user_id']);
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$inv['user_id']]);
        if ($user) {
            Mailer::toUser($user, 'mail.paid.subject', 'paid', ['invoice' => $inv]);
        }
        if ($inv['kind'] !== 'topup') {
            try {
                Provisioner::runPending(10, false);
            } catch (\Throwable $e) {
                error_log('Provisioner after payment failed: ' . $e->getMessage());
            }
        }
        return true;
    }

    private static function fulfil(array $inv): void
    {
        switch ($inv['kind']) {
            case 'topup':
                DB::exec('UPDATE users SET balance = balance + ? WHERE id = ?', [$inv['total'], $inv['user_id']]);
                break;
            case 'order':
                self::fulfilOrder($inv);
                break;
            case 'renewal':
                self::fulfilRenewal($inv);
                break;
        }
    }

    private static function fulfilOrder(array $inv): void
    {
        $order = DB::one('SELECT * FROM orders WHERE id = ?', [$inv['order_id']]);
        if (!$order) {
            return;
        }
        DB::update('orders', ['status' => 'paid'], 'id = ?', [$order['id']]);
        if ($order['promo_id']) {
            DB::exec('UPDATE promo_codes SET used = used + 1 WHERE id = ?', [$order['promo_id']]);
        }
        foreach (DB::all('SELECT * FROM order_items WHERE order_id = ?', [$order['id']]) as $it) {
            if ($it['kind'] === 'plan') {
                $months = (int) $it['months'];
                $sid = DB::insert('services', [
                    'user_id' => $order['user_id'], 'plan_id' => $it['plan_id'], 'order_id' => $order['id'], 'domain' => (string) $it['domain'],
                    'status' => 'pending', 'billing_months' => $months, 'price' => $it['price'], 'config' => $it['config'],
                    'next_due_at' => date('Y-m-d H:i:s', strtotime("+{$months} months")), 'created_at' => now(),
                ]);
                Provisioner::enqueue('create_service', 'service', $sid);
            } else {
                $years = max(1, intdiv((int) $it['months'], 12));
                $did = DB::insert('domains', [
                    'user_id' => $order['user_id'], 'name' => $it['domain'], 'status' => 'pending', 'years' => $years,
                    'price' => $it['price'], 'created_at' => now(),
                ]);
                Provisioner::enqueue('register_domain', 'domain', $did);
            }
        }
    }

    private static function fulfilRenewal(array $inv): void
    {
        if ($inv['ref_type'] === 'service') {
            $s = DB::one('SELECT * FROM services WHERE id = ? FOR UPDATE', [$inv['ref_id']]);
            if (!$s) {
                return;
            }
            $base = max(time(), strtotime((string) $s['next_due_at']) ?: time());
            $next = date('Y-m-d H:i:s', strtotime('+' . (int) $s['billing_months'] . ' months', $base));
            DB::update('services', ['next_due_at' => $next], 'id = ?', [$s['id']]);
            if ($s['status'] === 'suspended') {
                DB::update('services', ['status' => 'active'], 'id = ?', [$s['id']]);
                Provisioner::enqueue('unsuspend_service', 'service', (int) $s['id']);
            }
        } elseif ($inv['ref_type'] === 'domain') {
            $d = DB::one('SELECT * FROM domains WHERE id = ? FOR UPDATE', [$inv['ref_id']]);
            if (!$d) {
                return;
            }
            $base = max(time(), strtotime((string) $d['expires_at']) ?: time());
            DB::update('domains', ['expires_at' => date('Y-m-d H:i:s', strtotime('+1 year', $base)), 'status' => 'active'], 'id = ?', [$d['id']]);
            Provisioner::enqueue('renew_domain', 'domain', (int) $d['id'], ['years' => 1]);
        }
    }
}
