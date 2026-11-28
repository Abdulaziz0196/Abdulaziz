<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Auth;
use App\Core\DB;
use App\Core\Request;

final class SmmController extends Controller
{
    public const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'telegram', 'other'];

    public function nakrutka(): void
    {
        $platforms = [];
        foreach (self::PLATFORMS as $p) {
            $platforms[$p] = DB::all('SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id AND s.is_active = 1) AS n, (SELECT MIN(rate_per_1000) FROM services s WHERE s.category_id = c.id AND s.is_active = 1) AS min_rate FROM categories c WHERE c.is_active = 1 AND c.platform = ? ORDER BY c.sort_order', [$p]);
        }
        $this->render('public/nakrutka', compact('platforms'));
    }

    public function catalog(): void
    {
        $platform = Request::str('platform');
        $q = mb_substr(Request::str('q'), 0, 80);
        $cat = Request::int('category');
        $where = ['s.is_active = 1', 'c.is_active = 1'];
        $params = [];
        if (in_array($platform, self::PLATFORMS, true)) {
            $where[] = 'c.platform = ?';
            $params[] = $platform;
        }
        if ($cat > 0) {
            $where[] = 'c.id = ?';
            $params[] = $cat;
        }
        if ($q !== '') {
            $where[] = '(s.name LIKE ? OR s.id = ?)';
            $params[] = '%' . $q . '%';
            $params[] = (int) $q;
        }
        $services = DB::all('SELECT s.*, c.platform, c.name AS category_name, c.id AS cat_id FROM services s JOIN categories c ON c.id = s.category_id WHERE ' . implode(' AND ', $where) . ' ORDER BY c.sort_order, s.sort_order, s.id', $params);
        $grouped = [];
        foreach ($services as $s) {
            $grouped[$s['cat_id']]['name'] = $s['category_name'];
            $grouped[$s['cat_id']]['platform'] = $s['platform'];
            $grouped[$s['cat_id']]['items'][] = $s;
        }
        $favorites = Auth::check() ? array_map('intval', array_column(DB::all('SELECT service_id FROM favorites WHERE user_id = ?', [Auth::id()]), 'service_id')) : [];
        $this->render('public/smm', compact('grouped', 'platform', 'q', 'favorites'));
    }
}
