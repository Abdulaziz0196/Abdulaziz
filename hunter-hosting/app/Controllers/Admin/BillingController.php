<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{Audit, DB, Request};
use Hunter\Services\Billing;

final class BillingController extends AdminBase
{
    public function invoices(Request $r): string
    {
        $status = $r->str('status');
        $where = in_array($status, ['unpaid', 'paid', 'cancelled'], true) ? 'WHERE i.status = ?' : '';
        $p = $this->paginate("SELECT i.*, u.name AS user_name FROM invoices i JOIN users u ON u.id = i.user_id {$where} ORDER BY i.id DESC", $where ? [$status] : [], $r);
        return $this->admin('invoices', $p + ['status' => $status, 'title' => t('admin.invoices')]);
    }

    public function invoice(Request $r): string
    {
        $inv = DB::one('SELECT i.*, u.name AS user_name, u.email FROM invoices i JOIN users u ON u.id = i.user_id WHERE i.id = ?', [(int) $r->params['id']]);
        if (!$inv) {
            return $this->notFound();
        }
        return $this->admin('invoice', [
            'inv' => $inv, 'payments' => DB::all('SELECT * FROM payments WHERE invoice_id = ? ORDER BY id DESC', [$inv['id']]),
            'items' => $inv['order_id'] ? DB::all('SELECT oi.*, p.name AS plan_name FROM order_items oi LEFT JOIN plans p ON p.id = oi.plan_id WHERE oi.order_id = ?', [$inv['order_id']]) : [],
            'title' => $inv['number'],
        ]);
    }

    public function invoiceAction(Request $r): string
    {
        $inv = DB::one('SELECT * FROM invoices WHERE id = ?', [(int) $r->params['id']]);
        if (!$inv) {
            return $this->notFound();
        }
        $do = $r->str('do');
        if ($do === 'paid' && $inv['status'] === 'unpaid') {
            Billing::markPaid((int) $inv['id'], 'manual', null, null, 'admin:' . ($r->str('note') ?: 'manual'));
            Audit::log('admin.invoice.paid', 'invoice', (int) $inv['id'], ['note' => $r->str('note')]);
        } elseif ($do === 'cancel' && $inv['status'] === 'unpaid') {
            DB::update('invoices', ['status' => 'cancelled'], 'id = ?', [$inv['id']]);
            DB::update('payments', ['status' => 'cancelled'], "invoice_id = ? AND status = 'pending'", [$inv['id']]);
            if ($inv['order_id']) {
                DB::update('orders', ['status' => 'cancelled'], 'id = ?', [$inv['order_id']]);
            }
            Audit::log('admin.invoice.cancel', 'invoice', (int) $inv['id']);
        }
        flash('success', t('common.saved'));
        redirect('/admin/invoices/' . $inv['id']);
    }

    public function payments(Request $r): string
    {
        $status = $r->str('status');
        $where = in_array($status, ['pending', 'completed', 'failed', 'cancelled'], true) ? 'WHERE p.status = ?' : '';
        $p = $this->paginate("SELECT p.*, i.number, u.name AS user_name FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN users u ON u.id = p.user_id {$where} ORDER BY (p.status = 'pending') DESC, p.id DESC", $where ? [$status] : [], $r);
        return $this->admin('payments', $p + ['status' => $status, 'title' => t('admin.payments')]);
    }

    public function paymentAction(Request $r): string
    {
        $p = DB::one('SELECT * FROM payments WHERE id = ?', [(int) $r->params['id']]);
        if (!$p || $p['status'] !== 'pending' || !in_array($p['method'], ['uzcard', 'usdt', 'manual'], true)) {
            redirect('/admin/payments');
        }
        if ($r->str('do') === 'confirm') {
            Billing::markPaid((int) $p['invoice_id'], $p['method'], $p['provider_txn'], $p['raw'], $p['reference']);
            Audit::log('admin.payment.confirm', 'payment', (int) $p['id']);
        } elseif ($r->str('do') === 'reject') {
            DB::update('payments', ['status' => 'failed'], 'id = ?', [$p['id']]);
            Audit::log('admin.payment.reject', 'payment', (int) $p['id']);
        }
        flash('success', t('common.saved'));
        redirect('/admin/payments');
    }
}
