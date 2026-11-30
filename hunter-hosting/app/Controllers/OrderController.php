<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\{Audit, Auth, DB, RateLimit, Request, Setting};
use Hunter\Integrations\Payments\{ClickGateway, PaymeGateway};
use Hunter\Services\{Billing, DomainService, Pricing};

final class OrderController extends Controller
{
    public const VPS_OS = [
        'ubuntu-24.04' => 'Ubuntu 24.04 LTS', 'ubuntu-22.04' => 'Ubuntu 22.04 LTS', 'debian-12' => 'Debian 12',
        'almalinux-9' => 'AlmaLinux 9', 'windows-2022' => 'Windows Server 2022',
    ];

    public static function methods(array $invoice, ?array $user): array
    {
        $m = [];
        if ($invoice['kind'] !== 'topup' && $user) {
            $m['balance'] = ['enabled' => (float) $user['balance'] >= (float) $invoice['total'], 'note' => t('pay.balance_note', ['b' => money($user['balance'])])];
        }
        $m['click'] = ['enabled' => ClickGateway::configured(), 'note' => ClickGateway::configured() ? '' : t('pay.not_configured')];
        $m['payme'] = ['enabled' => PaymeGateway::configured(), 'note' => PaymeGateway::configured() ? '' : t('pay.not_configured')];
        $m['uzcard'] = ['enabled' => Setting::has('uzcard_number'), 'note' => Setting::has('uzcard_number') ? '' : t('pay.not_configured')];
        $m['usdt'] = ['enabled' => Setting::has('usdt_wallet'), 'note' => Setting::has('usdt_wallet') ? '' : t('pay.not_configured')];
        return $m;
    }

    public function show(Request $r): string
    {
        $slug = (string) ($r->params['slug'] ?? '');
        $plan = $slug === 'domain' ? null : DB::one('SELECT * FROM plans WHERE slug = ? AND is_active = 1', [$slug]);
        if ($slug !== 'domain' && !$plan) {
            return $this->notFound();
        }
        $periods = [];
        if ($plan) {
            foreach (Pricing::periods($plan) as $months => $disc) {
                $periods[$months] = ['disc' => $disc, 'price' => Pricing::planPrice($plan, $months), 'per' => Pricing::perMonth($plan, $months)];
            }
        }
        $tlds = DB::all('SELECT * FROM tlds WHERE is_active = 1 ORDER BY sort_order, tld');
        $domain = DomainService::normalize($r->str('domain', $r->str('name'))) ?? '';
        $user = Auth::user();
        if (!$user) {
            \Hunter\Core\Session::set('intended', $r->path . ($r->query ? '?' . http_build_query($r->query) : ''));
        }
        return $this->renderWithOld('order/configure', [
            'plan' => $plan, 'periods' => $periods, 'tlds' => $tlds, 'domain' => $domain, 'os' => self::VPS_OS,
            'user' => $user, 'years' => max(1, min(3, $r->int('years', 1))), 'months' => (int) $r->int('months', 12),
            'title' => $plan ? $plan['name'] : t('order.domain_title'),
        ], 'public');
    }

    public function promo(Request $r): string
    {
        if (!RateLimit::hit('promo:' . $r->ip(), 20, 60)) {
            return $this->json(['valid' => false, 'message' => t('err.rate')], 429);
        }
        $res = Pricing::applyPromo($r->str('code'), max(0.0, (float) $r->str('subtotal', '0')));
        return $this->json(['valid' => $res['promo'] !== null, 'discount' => $res['discount'], 'message' => $res['error'] ? t($res['error']) : t('promo.applied')]);
    }

    public function submit(Request $r): string
    {
        $user = $this->user();
        $slug = $r->str('plan');
        $plan = $slug === 'domain' || $slug === '' ? null : DB::one('SELECT * FROM plans WHERE slug = ? AND is_active = 1', [$slug]);
        $back = '/order/' . ($plan ? $plan['slug'] : 'domain');
        if ($slug !== 'domain' && $slug !== '' && !$plan) {
            return $this->notFound();
        }
        $months = $r->int('months', 12);
        $years = max(1, min(3, $r->int('years', 1)));
        $domainRaw = $r->str('domain');
        $domain = $domainRaw !== '' ? DomainService::normalize($domainRaw) : null;
        if ($domainRaw !== '' && !$domain) {
            $this->back($r, $back, 'domain.invalid');
        }
        $register = !empty($r->post['register_domain']) || $plan === null;
        $config = [];
        if ($plan && $plan['type'] === 'vps') {
            $os = $r->str('os');
            if (!isset(self::VPS_OS[$os])) {
                $this->back($r, $back, 'order.os_required');
            }
            $config['os'] = $os;
        }
        if ($plan && in_array($plan['type'], ['ssl', 'email'], true) && !$domain) {
            $this->back($r, $back, 'order.domain_required');
        }
        try {
            $invoice = Billing::createOrder($user, $plan, $plan ? $months : 12, $domain, $register, $years, $r->str('promo'), $config);
        } catch (\InvalidArgumentException $e) {
            $this->back($r, $back, str_contains($e->getMessage(), '.') ? $e->getMessage() : 'order.invalid');
        }
        $method = $r->str('method');
        if ((float) $invoice['total'] <= 0) {
            Billing::markPaid((int) $invoice['id'], 'manual', null, null, 'free');
            flash('success', t('pay.done'));
            redirect('/invoice/' . $invoice['number']);
        }
        redirect('/invoice/' . $invoice['number'] . ($method !== '' ? '?method=' . rawurlencode($method) : ''));
    }

    private function ownInvoice(Request $r): array
    {
        $user = $this->user();
        $inv = DB::one('SELECT * FROM invoices WHERE number = ? AND user_id = ?', [(string) $r->params['number'], $user['id']]);
        if (!$inv) {
            http_response_code(404);
            echo $this->notFound();
            exit;
        }
        return $inv;
    }

    public function invoice(Request $r): string
    {
        $inv = $this->ownInvoice($r);
        $user = $this->user();
        $items = $inv['order_id'] ? DB::all('SELECT oi.*, p.name AS plan_name FROM order_items oi LEFT JOIN plans p ON p.id = oi.plan_id WHERE oi.order_id = ?', [$inv['order_id']]) : [];
        $pending = DB::one("SELECT * FROM payments WHERE invoice_id = ? AND status = 'pending' AND method IN ('uzcard','usdt') ORDER BY id DESC LIMIT 1", [$inv['id']]);
        $method = $r->str('method');
        $rate = (float) Setting::get('usdt_rate', '12800');
        return $this->render('order/invoice', [
            'invoice' => $inv, 'items' => $items, 'methods' => self::methods($inv, $user), 'selected' => $method, 'pending' => $pending,
            'usdt_amount' => $rate > 0 ? round((float) $inv['total'] / $rate, 2) : 0, 'title' => t('invoice.title') . ' ' . $inv['number'],
        ], 'account');
    }

    public function pay(Request $r): string
    {
        $inv = $this->ownInvoice($r);
        $user = $this->user();
        $method = $r->str('method');
        $self = '/invoice/' . $inv['number'];
        if ($inv['status'] !== 'unpaid') {
            redirect($self);
        }
        $methods = self::methods($inv, $user);
        if (!isset($methods[$method]) || !$methods[$method]['enabled']) {
            flash('error', t('pay.unavailable'));
            redirect($self);
        }
        switch ($method) {
            case 'balance':
                if (Billing::payWithBalance($user, $inv)) {
                    flash('success', t('pay.done'));
                } else {
                    flash('error', t('pay.balance_low'));
                }
                redirect($self);
            case 'click':
                redirect(ClickGateway::payUrl($inv, abs_url($self)));
            case 'payme':
                redirect(PaymeGateway::payUrl($inv, abs_url($self)));
            default:
                redirect($self . '?method=' . $method);
        }
    }

    /** Customer reports a manual payment (card transfer or USDT hash) for admin confirmation. */
    public function submitManual(Request $r): string
    {
        $inv = $this->ownInvoice($r);
        $method = $r->str('method');
        $self = '/invoice/' . $inv['number'] . '?method=' . $method;
        $ref = $r->str('reference');
        if ($inv['status'] !== 'unpaid' || !in_array($method, ['uzcard', 'usdt'], true) || !self::methods($inv, $this->user())[$method]['enabled']) {
            redirect('/invoice/' . $inv['number']);
        }
        if (mb_strlen($ref) < 4 || mb_strlen($ref) > 200) {
            $this->back($r, $self, 'pay.reference_required');
        }
        if (!RateLimit::hit('manualpay:' . $inv['id'], 5, 3600)) {
            $this->back($r, $self, 'err.rate');
        }
        DB::insert('payments', [
            'invoice_id' => $inv['id'], 'user_id' => $inv['user_id'], 'method' => $method, 'amount' => $inv['total'],
            'status' => 'pending', 'reference' => $ref, 'created_at' => now(),
        ]);
        Audit::log('payment.reported', 'invoice', (int) $inv['id'], ['method' => $method]);
        flash('success', t('pay.reported'));
        redirect('/invoice/' . $inv['number']);
    }
}
