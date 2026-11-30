<?php
declare(strict_types=1);

namespace App\Controllers\User;

use App\Controllers\Controller;
use App\Core\Auth;
use App\Core\DB;

final class DashboardController extends Controller
{
    protected string $layout = 'layouts/app';

    public function index(): void
    {
        $u = Auth::user();
        $uid = (int) $u['id'];
        $stats = [
            'orders' => (int) DB::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$uid]),
            'active_orders' => (int) DB::value("SELECT COUNT(*) FROM orders WHERE user_id = ? AND status IN ('pending','awaiting_provider','processing','in_progress')", [$uid]),
            'spent' => (float) DB::value("SELECT COALESCE(-SUM(amount),0) FROM transactions WHERE user_id = ? AND amount < 0 AND type IN ('order','hosting','domain','vps','renewal')", [$uid]),
            'services' => (int) DB::value("SELECT COUNT(*) FROM subscriptions WHERE user_id = ? AND status IN ('active','pending')", [$uid]),
            'tickets' => (int) DB::value("SELECT COUNT(*) FROM support_tickets WHERE user_id = ? AND status <> 'closed'", [$uid]),
            'favorites' => (int) DB::value('SELECT COUNT(*) FROM favorites WHERE user_id = ?', [$uid]),
            'receipts' => (int) DB::value("SELECT COUNT(*) FROM payments WHERE user_id = ? AND status = 'paid'", [$uid]),
        ];
        $orders = DB::all('SELECT o.*, s.name service_name, c.platform FROM orders o JOIN services s ON s.id = o.service_id JOIN categories c ON c.id = s.category_id WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 5', [$uid]);
        $expiring = DB::all("SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' AND expires_at <= ? ORDER BY expires_at LIMIT 3", [$uid, date('Y-m-d H:i:s', strtotime('+14 days'))]);
        $favorites = DB::all('SELECT s.*, c.platform FROM favorites f JOIN services s ON s.id = f.service_id JOIN categories c ON c.id = s.category_id WHERE f.user_id = ? AND s.is_active = 1 LIMIT 4', [$uid]);
        $this->render('user/dashboard', compact('u', 'stats', 'orders', 'expiring', 'favorites'));
    }
}
