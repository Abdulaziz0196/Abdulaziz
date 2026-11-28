<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\DB;
use App\Core\Request;
use App\Services\Smm\ProviderFactory;

final class ProvidersController extends AdminController
{
    private function provider(string $id): array
    {
        $p = DB::row('SELECT * FROM providers WHERE id = ?', [(int) $id]);
        if (!$p) {
            abort(404);
        }
        return $p;
    }

    public function check(string $id): void
    {
        $p = $this->provider($id);
        $res = ProviderFactory::make($p)->balance();
        if ($res->success) {
            DB::update('providers', ['balance' => $res->data['balance'], 'currency' => mb_substr($res->data['currency'], 0, 10), 'last_sync_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $p['id']]);
            flash('success', __('admin.provider_ok', ['balance' => number_format($res->data['balance'], 2) . ' ' . $res->data['currency']]));
        } else {
            flash('error', __('admin.provider_error', ['error' => (string) $res->error]));
        }
        $this->go('/providers');
    }

    public function importForm(string $id): void
    {
        $p = $this->provider($id);
        $res = ProviderFactory::make($p)->services();
        $existing = array_column(DB::all('SELECT provider_service_id FROM services WHERE provider_id = ?', [$p['id']]), 'provider_service_id');
        $cats = DB::all('SELECT id, name FROM categories ORDER BY sort_order');
        $this->render('admin/providers/import', ['prov' => $p, 'res' => $res, 'existing' => $existing, 'cats' => $cats]);
    }

    public function import(string $id): void
    {
        $p = $this->provider($id);
        $catId = Request::int('category_id');
        if (!DB::value('SELECT 1 FROM categories WHERE id = ?', [$catId])) {
            $this->fail(__('admin.choose_category'));
        }
        $markup = max(0, Request::float('markup', 30));
        $selected = array_map('strval', (array) ($_POST['services'] ?? []));
        $res = ProviderFactory::make($p)->services();
        if (!$res->success) {
            $this->fail(__('admin.provider_error', ['error' => (string) $res->error]));
        }
        $n = 0;
        foreach ($res->data as $s) {
            if (!in_array($s['service'], $selected, true)) {
                continue;
            }
            if (DB::value('SELECT 1 FROM services WHERE provider_id = ? AND provider_service_id = ?', [$p['id'], $s['service']])) {
                continue;
            }
            $cost = round($s['rate'] * (float) $p['rate_multiplier'], 4);
            $name = json_encode(['uz' => $s['name'], 'ru' => $s['name'], 'en' => $s['name']], JSON_UNESCAPED_UNICODE);
            DB::insert('services', [
                'category_id' => $catId, 'provider_id' => $p['id'], 'provider_service_id' => $s['service'], 'name' => $name,
                'rate_per_1000' => round($cost * (1 + $markup / 100), 2), 'provider_rate' => $cost,
                'min_qty' => max(1, $s['min']), 'max_qty' => max(1, $s['max']), 'refill' => $s['refill'] ? 1 : 0, 'cancel' => $s['cancel'] ? 1 : 0,
                'is_active' => 0, // review before enabling
            ]);
            $n++;
        }
        ActivityLog::log('admin.provider.import', 'provider', (int) $p['id'], ['count' => $n]);
        flash('success', __('admin.imported', ['n' => $n]));
        redirect(admin_url('/services', ['provider_id' => $p['id']]));
    }
}
