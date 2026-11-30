<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\AdminAuth;
use App\Core\DB;
use App\Core\Request;
use App\Services\Payment\PaymentService;
use App\Services\Payment\UsdtGateway;

final class PaymentsController extends AdminController
{
    public function index(): void
    {
        $where = ['1=1'];
        $params = [];
        if (in_array($s = Request::str('status'), ['pending', 'processing', 'paid', 'failed', 'canceled', 'expired'], true)) {
            $where[] = 'p.status = ?';
            $params[] = $s;
        }
        if (array_key_exists($g = Request::str('gateway'), PaymentService::gateways())) {
            $where[] = 'p.gateway = ?';
            $params[] = $g;
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(p.id = ? OR p.uuid = ? OR u.email LIKE ? OR p.gateway_transaction_id = ?)';
            array_push($params, (int) $q, $q, "%$q%", $q);
        }
        $p = DB::paginate('SELECT p.*, u.email FROM payments p JOIN users u ON u.id = p.user_id WHERE ' . implode(' AND ', $where) . ' ORDER BY (p.status = \'processing\') DESC, p.id DESC', $params, 25);
        $this->render('admin/payments/index', ['p' => $p]);
    }

    public function show(string $id): void
    {
        $p = DB::row('SELECT p.*, u.email, u.name user_name FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = ?', [(int) $id]);
        if (!$p) {
            abort(404);
        }
        $callbacks = DB::all('SELECT * FROM payment_callbacks WHERE payment_id = ? ORDER BY id DESC LIMIT 20', [$p['id']]);
        $this->render('admin/payments/show', ['p' => $p, 'data' => json_decode((string) $p['gateway_data'], true) ?: [], 'callbacks' => $callbacks]);
    }

    public function action(string $id): void
    {
        $p = PaymentService::find((int) $id);
        if (!$p) {
            abort(404);
        }
        $act = Request::str('act');
        if ($act === 'approve') {
            // Manual verification is only allowed for manual gateways.
            if (!in_array($p['gateway'], ['uzcard', 'usdt'], true)) {
                $this->fail(__('admin.manual_only'));
            }
            if (!Request::bool('confirm')) {
                $this->fail(__('admin.confirm_received'));
            }
            $ok = PaymentService::complete((int) $p['id'], $p['gateway_transaction_id'] ?: null, 'admin_verified', AdminAuth::id(), ['admin_note' => Request::str('note')]);
            flash($ok ? 'success' : 'error', __($ok ? 'admin.payment_approved' : 'admin.payment_not_payable'));
        } elseif ($act === 'reject') {
            PaymentService::fail((int) $p['id'], 'failed', Request::str('note') ?: 'Rejected', AdminAuth::id());
            flash('success', __('admin.payment_rejected'));
        } elseif ($act === 'verify_usdt' && $p['gateway'] === 'usdt' && $p['gateway_transaction_id']) {
            $data = json_decode((string) $p['gateway_data'], true) ?: [];
            $v = (new UsdtGateway())->verify((string) $p['gateway_transaction_id'], (float) ($data['usdt_amount'] ?? 0));
            if ($v['verified']) {
                PaymentService::complete((int) $p['id'], (string) $p['gateway_transaction_id'], 'trongrid', AdminAuth::id(), ['verification' => $v['message']]);
                flash('success', $v['message']);
            } else {
                flash('error', $v['message']);
            }
        }
        $this->go('/payments/' . $p['id']);
    }

    public function transactions(): void
    {
        $where = ['1=1'];
        $params = [];
        if (preg_match('/^[a-z]+$/', $t = Request::str('type'))) {
            $where[] = 't.type = ?';
            $params[] = $t;
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(t.uuid = ? OR u.email LIKE ? OR t.user_id = ?)';
            array_push($params, $q, "%$q%", (int) $q);
        }
        $p = DB::paginate('SELECT t.*, u.email FROM transactions t JOIN users u ON u.id = t.user_id WHERE ' . implode(' AND ', $where) . ' ORDER BY t.id DESC', $params, 30);
        $this->render('admin/payments/transactions', ['p' => $p]);
    }
}
