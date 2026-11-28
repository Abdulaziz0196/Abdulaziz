<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\DB;

final class HomeController extends Controller
{
    public function index(): void
    {
        $stats = [
            'orders' => (int) DB::value('SELECT COUNT(*) FROM orders'),
            'users' => (int) DB::value('SELECT COUNT(*) FROM users'),
            'services' => (int) DB::value('SELECT COUNT(*) FROM services WHERE is_active = 1'),
            'sites' => (int) DB::value("SELECT COUNT(*) FROM hosting_accounts WHERE status = 'active'"),
        ];
        $platforms = DB::all("SELECT c.platform, COUNT(s.id) n, MIN(s.rate_per_1000) min_rate FROM categories c LEFT JOIN services s ON s.category_id = c.id AND s.is_active = 1 WHERE c.is_active = 1 GROUP BY c.platform");
        $plans = DB::all("SELECT * FROM hosting_plans WHERE is_active = 1 AND type = 'shared' ORDER BY sort_order LIMIT 3");
        $tlds = DB::all('SELECT * FROM domain_tlds WHERE is_active = 1 ORDER BY is_featured DESC, sort_order LIMIT 6');
        $popular = DB::all('SELECT s.*, c.platform FROM services s JOIN categories c ON c.id = s.category_id WHERE s.is_active = 1 AND c.is_active = 1 ORDER BY (SELECT COUNT(*) FROM orders o WHERE o.service_id = s.id) DESC, s.sort_order LIMIT 6');
        $this->render('public/home', compact('stats', 'platforms', 'plans', 'tlds', 'popular'));
    }
}
