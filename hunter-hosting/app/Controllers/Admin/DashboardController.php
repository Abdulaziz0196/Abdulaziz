<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{DB, Request};

final class DashboardController extends AdminBase
{
    public function index(Request $r): string
    {
        $v = static fn(string $sql, array $p = []) => (float) (DB::val($sql, $p) ?? 0);
        $stats = [
            'revenue_today' => $v("SELECT SUM(amount) FROM payments WHERE status='completed' AND method <> 'balance' AND completed_at >= CURDATE()"),
            'revenue_30' => $v("SELECT SUM(amount) FROM payments WHERE status='completed' AND method <> 'balance' AND completed_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)"),
            'users' => $v("SELECT COUNT(*) FROM users WHERE role = 'customer'"),
            'services' => $v("SELECT COUNT(*) FROM services WHERE status = 'active'"),
            'domains' => $v("SELECT COUNT(*) FROM domains WHERE status = 'active'"),
            'orders' => $v("SELECT COUNT(*) FROM orders WHERE status = 'paid'"),
        ];
        $attention = [
            'tasks' => (int) DB::val("SELECT COUNT(*) FROM tasks WHERE status IN ('awaiting_credentials','manual','failed')"),
            'payments' => (int) DB::val("SELECT COUNT(*) FROM payments WHERE status = 'pending' AND method IN ('uzcard','usdt')"),
            'tickets' => (int) DB::val("SELECT COUNT(*) FROM tickets WHERE status IN ('open','customer_reply')"),
            'unpaid' => (int) DB::val("SELECT COUNT(*) FROM invoices WHERE status = 'unpaid' AND due_at < NOW()"),
        ];
        $rows = DB::all("SELECT DATE(completed_at) d, SUM(amount) s FROM payments WHERE status='completed' AND method <> 'balance' AND completed_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY) GROUP BY DATE(completed_at)");
        $byDay = array_column($rows, 's', 'd');
        $series = [];
        for ($i = 29; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-{$i} days"));
            $series[$d] = (float) ($byDay[$d] ?? 0);
        }
        $recent = DB::all('SELECT i.*, u.name AS user_name FROM invoices i JOIN users u ON u.id = i.user_id ORDER BY i.id DESC LIMIT 8');
        $mail = (bool) \Hunter\Core\Setting::has('smtp_host');
        $nodes = (int) DB::val("SELECT COUNT(*) FROM server_nodes WHERE is_active = 1 AND secret_enc IS NOT NULL");
        return $this->admin('dashboard', [
            'stats' => $stats, 'attention' => $attention, 'series' => $series, 'recent' => $recent, 'title' => t('admin.dashboard'),
            'readiness' => [
                'payments' => \Hunter\Integrations\Payments\ClickGateway::configured() || \Hunter\Integrations\Payments\PaymeGateway::configured() || \Hunter\Core\Setting::has('uzcard_number') || \Hunter\Core\Setting::has('usdt_wallet'),
                'nodes' => $nodes > 0, 'mail' => $mail,
                'tlds' => (int) DB::val("SELECT COUNT(*) FROM tlds WHERE is_active=1") > 0,
                'plans' => (int) DB::val("SELECT COUNT(*) FROM plans WHERE is_active=1") > 0,
                'cron' => \Hunter\Core\Setting::has('cron_last_run') && time() - (int) strtotime(\Hunter\Core\Setting::get('cron_last_run')) < 3600 * 3,
            ],
        ]);
    }
}
