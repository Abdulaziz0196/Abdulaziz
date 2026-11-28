<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\DB;

final class DashboardController extends AdminController
{
    public function index(): void
    {
        $today = date('Y-m-d 00:00:00');
        $stats = [
            'users' => (int) DB::value('SELECT COUNT(*) FROM users'),
            'users_today' => (int) DB::value('SELECT COUNT(*) FROM users WHERE created_at >= ?', [$today]),
            'orders' => (int) DB::value('SELECT COUNT(*) FROM orders'),
            'orders_today' => (int) DB::value('SELECT COUNT(*) FROM orders WHERE created_at >= ?', [$today]),
            'revenue' => (float) DB::value("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'paid'"),
            'revenue_month' => (float) DB::value("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'paid' AND paid_at >= ?", [date('Y-m-01 00:00:00')]),
            'balance' => (float) DB::value('SELECT COALESCE(SUM(balance),0) FROM users'),
            'pending_payments' => (int) DB::value("SELECT COUNT(*) FROM payments WHERE status = 'processing' AND gateway IN ('uzcard','usdt')"),
            'hosting_active' => (int) DB::value("SELECT COUNT(*) FROM hosting_accounts WHERE status = 'active'"),
            'hosting_pending' => (int) DB::value("SELECT COUNT(*) FROM hosting_accounts WHERE status = 'pending'"),
            'domains' => (int) DB::value("SELECT COUNT(*) FROM domains WHERE status IN ('active','pending','transferring')"),
            'domains_pending' => (int) DB::value("SELECT COUNT(*) FROM domains WHERE status IN ('pending','transferring')"),
            'tickets_open' => (int) DB::value("SELECT COUNT(*) FROM support_tickets WHERE status IN ('open','customer_reply')"),
            'orders_attention' => (int) DB::value("SELECT COUNT(*) FROM orders WHERE status IN ('pending','awaiting_provider')"),
            'refunds_pending' => (int) DB::value("SELECT COUNT(*) FROM refunds WHERE status = 'pending'"),
            'smm_spent' => (float) DB::value("SELECT COALESCE(SUM(charge - refunded_amount),0) FROM orders WHERE status NOT IN ('failed','refunded','canceled')"),
        ];
        // Revenue chart: last 14 days
        $rows = DB::all("SELECT DATE(paid_at) d, SUM(amount) s FROM payments WHERE status = 'paid' AND paid_at >= ? GROUP BY DATE(paid_at)", [date('Y-m-d', strtotime('-13 days'))]);
        $map = array_column($rows, 's', 'd');
        $ordersRows = DB::all('SELECT DATE(created_at) d, COUNT(*) n FROM orders WHERE created_at >= ? GROUP BY DATE(created_at)', [date('Y-m-d', strtotime('-13 days'))]);
        $omap = array_column($ordersRows, 'n', 'd');
        $chart = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-$i days"));
            $chart[] = ['label' => date('d.m', strtotime($d)), 'value' => (float) ($map[$d] ?? 0), 'orders' => (int) ($omap[$d] ?? 0)];
        }
        $recent = DB::all('SELECT o.*, u.email, s.name service_name FROM orders o JOIN users u ON u.id = o.user_id JOIN services s ON s.id = o.service_id ORDER BY o.id DESC LIMIT 8');
        $payments = DB::all('SELECT p.*, u.email FROM payments p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 6');
        $this->render('admin/dashboard', compact('stats', 'chart', 'recent', 'payments'));
    }

    public function menu(): void
    {
        $this->render('admin/menu');
    }
}
