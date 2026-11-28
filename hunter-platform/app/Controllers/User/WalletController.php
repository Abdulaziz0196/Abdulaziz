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
use App\Core\Upload;
use App\Services\Payment\PaymentService;
use App\Services\Payment\UsdtGateway;

final class WalletController extends Controller
{
    protected string $layout = 'layouts/app';

    public function index(): void
    {
        $gateways = PaymentService::enabled();
        $payments = DB::paginate('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC', [Auth::id()], 10);
        $this->render('user/wallet', ['gateways' => $gateways, 'p' => $payments, 'user' => Auth::user()]);
    }

    public function deposit(): void
    {
        if (!RateLimiter::hit('deposit:' . Auth::id(), 10, 600)) {
            $this->fail(__('errors.429'));
        }
        $min = (float) Settings::get('min_deposit', 5000);
        $max = (float) Settings::get('max_deposit', 50000000);
        $d = $this->validate(['gateway' => 'required|alpha_dash', 'amount' => 'required|numeric|min:' . $min . '|max:' . $max]);
        if (!PaymentService::isEnabled($d['gateway'])) {
            $this->fail(__('wallet.gateway_unavailable'));
        }
        $amount = round(Request::float('amount'), 2);
        $extra = [];
        if ($d['gateway'] === 'usdt') {
            $extra['usdt_amount'] = UsdtGateway::usdtAmount($amount);
            $extra['usdt_rate'] = (float) Settings::get('usdt_rate');
        }
        $id = PaymentService::create((int) Auth::id(), $d['gateway'], $amount, $extra);
        $payment = PaymentService::find($id);
        $start = PaymentService::gateway($d['gateway'])->start($payment);
        if ($start['type'] === 'redirect') {
            redirect($start['url']);
        }
        redirect(url('/wallet/payment/' . $id));
    }

    private function own(string $id): array
    {
        $p = DB::row('SELECT * FROM payments WHERE id = ? AND user_id = ?', [(int) $id, Auth::id()]);
        if (!$p) {
            abort(404);
        }
        return $p;
    }

    public function payment(string $id): void
    {
        $p = $this->own($id);
        $gw = PaymentService::gateway($p['gateway']);
        $redirect = null;
        if ($gw && $p['status'] === 'pending' && PaymentService::isEnabled($p['gateway'])) {
            $s = $gw->start($p);
            $redirect = $s['type'] === 'redirect' ? $s['url'] : null;
        }
        $this->render('user/payment', ['p' => $p, 'gw' => $gw, 'data' => json_decode((string) $p['gateway_data'], true) ?: [], 'redirect' => $redirect]);
    }

    /** Customer submits proof for manual (card) or USDT payments. */
    public function proof(string $id): void
    {
        $p = $this->own($id);
        if ($p['status'] !== 'pending' || !in_array($p['gateway'], ['uzcard', 'usdt'], true)) {
            $this->fail(__('wallet.cannot_submit'));
        }
        $data = json_decode((string) $p['gateway_data'], true) ?: [];
        if ($p['gateway'] === 'uzcard') {
            $d = $this->validate(['sender_card' => 'required|max:30', 'paid_at' => 'max:40']);
            [$file, $err] = Upload::store('receipt');
            if ($err) {
                $this->fail($err);
            }
            if (!$file) {
                $this->fail(__('wallet.receipt_required'));
            }
            $data['sender_card'] = preg_replace('/[^0-9* ]/', '', $d['sender_card']);
            $data['paid_at'] = strip_tags((string) $d['paid_at']);
            DB::update('payments', ['status' => 'processing', 'receipt_file' => $file, 'gateway_data' => json_encode($data)], 'id = :id', ['id' => $p['id']]);
            ActivityLog::log('payment.proof_submitted', 'payment', (int) $p['id']);
            flash('success', __('wallet.proof_received'));
            redirect(url('/wallet/payment/' . $p['id']));
        }

        // USDT
        $d = $this->validate(['tx_hash' => 'required|alpha_dash|min:64|max:64']);
        $hash = strtolower($d['tx_hash']);
        if (DB::value("SELECT 1 FROM payments WHERE gateway = 'usdt' AND gateway_transaction_id = ?", [$hash])) {
            $this->fail(__('wallet.tx_used'));
        }
        $data['tx_hash'] = $hash;
        DB::update('payments', ['status' => 'processing', 'gateway_transaction_id' => $hash, 'gateway_data' => json_encode($data)], 'id = :id AND status = \'pending\'', ['id' => $p['id']]);
        $v = (new UsdtGateway())->verify($hash, (float) ($data['usdt_amount'] ?? 0));
        if ($v['verified']) {
            PaymentService::complete((int) $p['id'], $hash, 'trongrid', null, ['verification' => $v['message']]);
            flash('success', __('wallet.deposit_credited'));
        } else {
            $data['verification'] = $v['message'];
            DB::update('payments', ['gateway_data' => json_encode($data)], 'id = :id', ['id' => $p['id']]);
            flash('info', __('wallet.usdt_pending'));
        }
        redirect(url('/wallet/payment/' . $p['id']));
    }

    public function cancel(string $id): void
    {
        $p = $this->own($id);
        if ($p['status'] === 'pending' && (int) $p['gateway_state'] !== 1) {
            PaymentService::fail((int) $p['id'], 'canceled', 'Canceled by customer');
            flash('success', __('wallet.canceled'));
        }
        redirect(url('/wallet'));
    }

    public function transactions(): void
    {
        $type = Request::str('type');
        $params = [Auth::id()];
        $where = 'user_id = ?';
        if ($type !== '' && preg_match('/^[a-z]+$/', $type)) {
            $where .= ' AND type = ?';
            $params[] = $type;
        }
        $p = DB::paginate('SELECT * FROM transactions WHERE ' . $where . ' ORDER BY id DESC', $params, 20);
        $this->render('user/transactions', ['p' => $p, 'type' => $type]);
    }

    /** Printable receipt for a payment or ledger transaction (by UUID). */
    public function receipt(string $uuid): void
    {
        $payment = DB::row('SELECT * FROM payments WHERE uuid = ? AND user_id = ?', [$uuid, Auth::id()]);
        $tx = $payment ? null : DB::row('SELECT * FROM transactions WHERE uuid = ? AND user_id = ?', [$uuid, Auth::id()]);
        if (!$payment && !$tx) {
            abort(404);
        }
        $this->render('user/receipt', ['payment' => $payment, 'tx' => $tx, 'user' => Auth::user()], 'layouts/print');
    }
}
