<?php
declare(strict_types=1);

namespace App\Controllers\User;

use App\Controllers\Controller;
use App\Core\ActivityLog;
use App\Core\Auth;
use App\Core\DB;
use App\Core\RateLimiter;
use App\Core\Request;
use App\Core\Settings;
use App\Services\Smm\LinkValidator;
use App\Services\Smm\OrderService;

final class OrderController extends Controller
{
    protected string $layout = 'layouts/app';

    public function create(): void
    {
        $cats = DB::all('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order');
        $services = DB::all('SELECT s.id, s.category_id, s.name, s.description, s.rate_per_1000, s.min_qty, s.max_qty, s.link_type, s.refill, s.avg_time, c.platform, (SELECT COUNT(*) FROM orders o WHERE o.service_id = s.id) AS orders_count FROM services s JOIN categories c ON c.id = s.category_id WHERE s.is_active = 1 AND c.is_active = 1 ORDER BY s.sort_order, s.id');
        $catalog = [];
        foreach ($services as $s) {
            $catalog[] = [
                'id' => (int) $s['id'], 'cat' => (int) $s['category_id'], 'platform' => $s['platform'], 'name' => tr($s['name']), 'desc' => tr($s['description']),
                'rate' => (float) $s['rate_per_1000'], 'min' => (int) $s['min_qty'], 'max' => (int) $s['max_qty'], 'refill' => (bool) $s['refill'], 'time' => (string) $s['avg_time'], 'orders' => (int) $s['orders_count'],
            ];
        }
        $selected = Request::int('service');
        $gateways = array_keys(\App\Services\Payment\PaymentService::enabled());
        $this->render('user/order_create', ['cats' => $cats, 'catalog' => $catalog, 'selected' => $selected, 'user' => Auth::user(), 'gateways' => $gateways]);
    }

    public function quote(): void
    {
        $s = DB::row('SELECT * FROM services WHERE id = ? AND is_active = 1', [Request::int('service')]);
        if (!$s) {
            json(['ok' => false, 'error' => __('smm.service_unavailable')], 404);
        }
        $qty = Request::int('quantity');
        $q = OrderService::quote($s, max(0, $qty), Auth::user(), Request::str('coupon') ?: null);
        json(['ok' => true, 'base' => money($q['base']), 'discount' => money($q['discount']), 'total' => money($q['total']), 'total_raw' => $q['total'], 'coupon_error' => $q['coupon_error']]);
    }

    public function store(): void
    {
        if (!RateLimiter::hit('order:' . Auth::id(), 30, 60)) {
            $this->fail(__('errors.429'));
        }
        $d = $this->validate(['service_id' => 'required|integer', 'link' => 'required|max:500', 'quantity' => 'required|integer|min:1']);
        [$id, $err] = OrderService::place(Auth::user(), (int) $d['service_id'], $d['link'], (int) $d['quantity'], Request::str('coupon') ?: null);
        if ($err) {
            $this->fail($err);
        }
        flash('success', __('smm.order_created', ['id' => $id]));
        redirect(url('/orders/' . $id));
    }

    public function index(): void
    {
        $status = Request::str('status');
        $where = 'o.user_id = ?';
        $params = [Auth::id()];
        if ($status !== '' && in_array($status, ['pending', 'awaiting_provider', 'processing', 'in_progress', 'completed', 'partial', 'canceled', 'refunded', 'failed'], true)) {
            $where .= ' AND o.status = ?';
            $params[] = $status;
        }
        if ($q = Request::str('q')) {
            $where .= ' AND (o.id = ? OR o.link LIKE ?)';
            $params[] = (int) $q;
            $params[] = '%' . $q . '%';
        }
        $p = DB::paginate('SELECT o.*, s.name service_name, c.platform FROM orders o JOIN services s ON s.id = o.service_id JOIN categories c ON c.id = s.category_id WHERE ' . $where . ' ORDER BY o.id DESC', $params, 15);
        $this->render('user/orders', ['p' => $p, 'status' => $status]);
    }

    private function own(string $id): array
    {
        $o = DB::row('SELECT o.*, s.name service_name, s.refill, c.platform FROM orders o JOIN services s ON s.id = o.service_id JOIN categories c ON c.id = s.category_id WHERE o.id = ? AND o.user_id = ?', [(int) $id, Auth::id()]);
        if (!$o) {
            abort(404);
        }
        return $o;
    }

    public function show(string $id): void
    {
        $o = $this->own($id);
        $refunds = DB::all('SELECT * FROM refunds WHERE order_id = ? ORDER BY id DESC', [$o['id']]);
        $this->render('user/order_show', ['o' => $o, 'refunds' => $refunds]);
    }

    public function refund(string $id): void
    {
        $o = $this->own($id);
        $d = $this->validate(['reason' => 'required|min:5|max:500']);
        $window = (int) Settings::get('refund_window_days', 30);
        if (strtotime($o['created_at']) < strtotime('-' . $window . ' days')) {
            $this->fail(__('refund.too_old', ['days' => $window]));
        }
        if ((float) $o['charge'] - (float) $o['refunded_amount'] <= 0 || in_array($o['status'], ['refunded', 'failed', 'canceled'], true)) {
            $this->fail(__('refund.not_refundable'));
        }
        if (DB::value("SELECT 1 FROM refunds WHERE order_id = ? AND status = 'pending'", [$o['id']])) {
            $this->fail(__('refund.already_pending'));
        }
        $rid = DB::insert('refunds', ['order_id' => $o['id'], 'user_id' => Auth::id(), 'reason' => strip_tags($d['reason'])]);
        ActivityLog::log('refund.requested', 'refund', $rid, ['order' => $o['id']]);
        flash('success', __('refund.requested'));
        redirect(url('/orders/' . $o['id']));
    }

    public function favorites(): void
    {
        $items = DB::all('SELECT s.*, c.platform, c.name category_name FROM favorites f JOIN services s ON s.id = f.service_id JOIN categories c ON c.id = s.category_id WHERE f.user_id = ? ORDER BY f.created_at DESC', [Auth::id()]);
        $this->render('user/favorites', ['items' => $items]);
    }

    public function toggleFavorite(string $id): void
    {
        $sid = (int) $id;
        if (!DB::value('SELECT 1 FROM services WHERE id = ?', [$sid])) {
            json(['ok' => false], 404);
        }
        if (DB::value('SELECT 1 FROM favorites WHERE user_id = ? AND service_id = ?', [Auth::id(), $sid])) {
            DB::delete('favorites', 'user_id = ? AND service_id = ?', [Auth::id(), $sid]);
            $on = false;
        } else {
            DB::insert('favorites', ['user_id' => Auth::id(), 'service_id' => $sid]);
            $on = true;
        }
        if (Request::wantsJson()) {
            json(['ok' => true, 'favorite' => $on, 'message' => __($on ? 'smm.fav_added' : 'smm.fav_removed')]);
        }
        flash('success', __($on ? 'smm.fav_added' : 'smm.fav_removed'));
        back();
    }
}
