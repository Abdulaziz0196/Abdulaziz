<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\AdminAuth;
use App\Core\DB;
use App\Core\Request;
use App\Services\Notifier;
use App\Services\Smm\OrderService;
use App\Services\Smm\ProviderFactory;

final class OrdersController extends AdminController
{
    public const STATUSES = ['pending', 'awaiting_provider', 'processing', 'in_progress', 'completed', 'partial', 'canceled', 'refunded', 'failed'];

    public function index(): void
    {
        $where = ['1=1'];
        $params = [];
        if (in_array($s = Request::str('status'), self::STATUSES, true)) {
            $where[] = 'o.status = ?';
            $params[] = $s;
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(o.id = ? OR o.link LIKE ? OR u.email LIKE ? OR o.provider_order_id = ?)';
            array_push($params, (int) $q, "%$q%", "%$q%", $q);
        }
        $p = DB::paginate('SELECT o.*, u.email, s.name service_name, pr.name provider_name FROM orders o JOIN users u ON u.id = o.user_id JOIN services s ON s.id = o.service_id LEFT JOIN providers pr ON pr.id = o.provider_id WHERE ' . implode(' AND ', $where) . ' ORDER BY o.id DESC', $params, 25);
        $counts = array_column(DB::all('SELECT status, COUNT(*) n FROM orders GROUP BY status'), 'n', 'status');
        $this->render('admin/orders/index', ['p' => $p, 'counts' => $counts]);
    }

    public function show(string $id): void
    {
        $o = DB::row('SELECT o.*, u.email, u.name user_name, s.name service_name, s.provider_service_id, pr.name provider_name FROM orders o JOIN users u ON u.id = o.user_id JOIN services s ON s.id = o.service_id LEFT JOIN providers pr ON pr.id = o.provider_id WHERE o.id = ?', [(int) $id]);
        if (!$o) {
            abort(404);
        }
        $refunds = DB::all('SELECT * FROM refunds WHERE order_id = ?', [$o['id']]);
        $logs = DB::all("SELECT * FROM activity_logs WHERE entity_type = 'order' AND entity_id = ? ORDER BY id DESC LIMIT 30", [$o['id']]);
        $this->render('admin/orders/show', ['o' => $o, 'refunds' => $refunds, 'logs' => $logs, 'statuses' => self::STATUSES]);
    }

    public function action(string $id): void
    {
        $o = DB::row('SELECT * FROM orders WHERE id = ?', [(int) $id]);
        if (!$o) {
            abort(404);
        }
        $act = Request::str('act');
        switch ($act) {
            case 'status':
                $st = Request::str('status');
                if (!in_array($st, ['pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled'], true)) {
                    $this->fail(__('validation.in', ['field' => __('fields.status')]));
                }
                $upd = ['status' => $st];
                if (Request::str('provider_order_id') !== '') {
                    $upd['provider_order_id'] = mb_substr(Request::str('provider_order_id'), 0, 80);
                }
                if (Request::str('start_count') !== '') {
                    $upd['start_count'] = Request::int('start_count');
                }
                if (Request::str('remains') !== '') {
                    $upd['remains'] = max(0, Request::int('remains'));
                }
                DB::update('orders', $upd, 'id = :id', ['id' => $o['id']]);
                if ($st === 'canceled') {
                    OrderService::refund((int) $o['id'], null, 'Canceled by staff', AdminAuth::id());
                    DB::update('orders', ['status' => 'canceled'], 'id = :id', ['id' => $o['id']]);
                }
                if ($st === 'completed' || $st === 'canceled') {
                    Notifier::user((int) $o['user_id'], $st === 'completed' ? 'order_completed' : 'order_canceled', ['id' => $o['id']], '/orders/' . $o['id']);
                }
                ActivityLog::log('admin.order.status', 'order', (int) $o['id'], $upd);
                break;
            case 'resend':
                if (!in_array($o['status'], ['pending', 'awaiting_provider'], true)) {
                    $this->fail(__('admin.order_not_resendable'));
                }
                if ($o['status'] === 'awaiting_provider' && !Request::bool('confirm_not_created')) {
                    $this->fail(__('admin.confirm_provider_check'));
                }
                DB::update('orders', ['status' => 'pending'], 'id = :id', ['id' => $o['id']]);
                OrderService::sendToProvider((int) $o['id']);
                ActivityLog::log('admin.order.resend', 'order', (int) $o['id']);
                break;
            case 'refund':
                $amount = Request::str('amount') === '' ? null : Request::float('amount');
                $done = OrderService::refund((int) $o['id'], $amount, Request::str('reason') ?: 'Staff refund', AdminAuth::id());
                if ($done <= 0) {
                    $this->fail(__('refund.not_refundable'));
                }
                Notifier::user((int) $o['user_id'], 'refunded', ['id' => $o['id'], 'amount' => money($done)], '/orders/' . $o['id'], 'info');
                break;
            case 'sync':
                if ($o['provider_order_id'] && $o['provider_id']) {
                    $prov = DB::row('SELECT * FROM providers WHERE id = ?', [$o['provider_id']]);
                    $res = ProviderFactory::make($prov)->status([$o['provider_order_id']]);
                    if ($res->success && isset($res->data[$o['provider_order_id']])) {
                        OrderService::applyProviderStatus($o, $res->data[$o['provider_order_id']]);
                    } else {
                        $this->fail(__('admin.provider_error', ['error' => (string) $res->error]));
                    }
                }
                break;
            default:
                abort(400);
        }
        flash('success', __('admin.saved'));
        $this->go('/orders/' . $o['id']);
    }

    public function sync(): void
    {
        $n = OrderService::syncStatuses();
        flash('success', __('admin.synced', ['n' => $n]));
        $this->go('/orders');
    }

    public function refunds(): void
    {
        $st = in_array(Request::str('status'), ['pending', 'approved', 'rejected'], true) ? Request::str('status') : 'pending';
        $p = DB::paginate('SELECT r.*, u.email, o.charge, o.refunded_amount, o.status order_status FROM refunds r JOIN users u ON u.id = r.user_id JOIN orders o ON o.id = r.order_id WHERE r.status = ? ORDER BY r.id DESC', [$st], 25);
        $this->render('admin/orders/refunds', ['p' => $p, 'status' => $st]);
    }

    public function resolveRefund(string $id): void
    {
        $r = DB::row("SELECT * FROM refunds WHERE id = ? AND status = 'pending'", [(int) $id]);
        if (!$r) {
            abort(404);
        }
        $note = mb_substr(Request::str('note'), 0, 500);
        if (Request::str('decision') === 'approve') {
            $amount = Request::str('amount') === '' ? null : Request::float('amount');
            $done = OrderService::refund((int) $r['order_id'], $amount, 'Refund request #' . $r['id'], AdminAuth::id());
            DB::update('refunds', ['status' => 'approved', 'amount' => $done, 'admin_id' => AdminAuth::id(), 'admin_note' => $note, 'resolved_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $r['id']]);
            Notifier::user((int) $r['user_id'], 'refunded', ['id' => $r['order_id'], 'amount' => money($done)], '/orders/' . $r['order_id'], 'success');
        } else {
            DB::update('refunds', ['status' => 'rejected', 'admin_id' => AdminAuth::id(), 'admin_note' => $note, 'resolved_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $r['id']]);
            Notifier::user((int) $r['user_id'], 'refund_rejected', ['id' => $r['order_id'], 'note' => $note], '/orders/' . $r['order_id'], 'warning');
        }
        ActivityLog::log('admin.refund.' . Request::str('decision'), 'refund', (int) $r['id']);
        flash('success', __('admin.saved'));
        $this->go('/refunds');
    }
}
