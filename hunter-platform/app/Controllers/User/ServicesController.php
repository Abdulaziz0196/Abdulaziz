<?php
declare(strict_types=1);

namespace App\Controllers\User;

use App\Controllers\Controller;
use App\Core\ActivityLog;
use App\Core\Auth;
use App\Core\DB;
use App\Core\Request;
use App\Services\SubscriptionService;

final class ServicesController extends Controller
{
    protected string $layout = 'layouts/app';

    public function index(): void
    {
        $uid = Auth::id();
        $hosting = DB::all('SELECT a.*, p.name plan_name, s.expires_at, s.auto_renew, s.status sub_status, s.id sub_id FROM hosting_accounts a JOIN subscriptions s ON s.id = a.subscription_id LEFT JOIN hosting_plans p ON p.id = a.plan_id WHERE a.user_id = ? ORDER BY a.id DESC', [$uid]);
        $domains = DB::all('SELECT d.*, s.auto_renew, s.id sub_id FROM domains d JOIN subscriptions s ON s.id = d.subscription_id WHERE d.user_id = ? ORDER BY d.id DESC', [$uid]);
        $tab = in_array(Request::str('tab'), ['hosting', 'vps', 'domains'], true) ? Request::str('tab') : 'hosting';
        $this->render('user/services', compact('hosting', 'domains', 'tab'));
    }

    public function hosting(string $id): void
    {
        $a = DB::row('SELECT a.*, p.name plan_name, p.disk_gb, p.bandwidth_gb, p.ram_mb, p.cpu_cores, p.php_versions, p.mysql_databases, p.ssl_included, p.type plan_type, p.price_monthly, p.price_quarterly, p.price_semiannual, p.price_annual,
                s.expires_at, s.starts_at, s.auto_renew, s.status sub_status, s.id sub_id, s.period_months, sv.hostname, sv.nameserver1, sv.nameserver2
            FROM hosting_accounts a JOIN subscriptions s ON s.id = a.subscription_id LEFT JOIN hosting_plans p ON p.id = a.plan_id LEFT JOIN servers sv ON sv.id = a.server_id
            WHERE a.id = ? AND a.user_id = ?', [(int) $id, Auth::id()]);
        if (!$a) {
            abort(404);
        }
        $this->render('user/hosting_show', ['a' => $a]);
    }

    public function domain(string $id): void
    {
        $d = DB::row('SELECT d.*, s.auto_renew, s.id sub_id, s.status sub_status, t.renew_price FROM domains d JOIN subscriptions s ON s.id = d.subscription_id LEFT JOIN domain_tlds t ON t.tld = d.tld WHERE d.id = ? AND d.user_id = ?', [(int) $id, Auth::id()]);
        if (!$d) {
            abort(404);
        }
        $this->render('user/domain_show', ['d' => $d]);
    }

    public function nameservers(string $id): void
    {
        $d = DB::row('SELECT * FROM domains WHERE id = ? AND user_id = ?', [(int) $id, Auth::id()]);
        if (!$d) {
            abort(404);
        }
        $ns = [];
        for ($i = 1; $i <= 4; $i++) {
            $v = strtolower(trim(Request::str('ns' . $i)));
            if ($v === '') {
                continue;
            }
            if (!preg_match('/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $v)) {
                $this->fail(__('domain.ns_invalid', ['ns' => e($v)]));
            }
            $ns[] = $v;
        }
        if (count($ns) < 2) {
            $this->fail(__('domain.ns_min'));
        }
        DB::update('domains', ['nameservers' => implode(',', $ns)], 'id = :id', ['id' => $d['id']]);
        ActivityLog::log('domain.nameservers', 'domain', (int) $d['id'], ['ns' => $ns]);
        flash('success', __('domain.ns_saved'));
        redirect(url('/services/domains/' . $d['id']));
    }

    public function renew(string $id): void
    {
        $err = SubscriptionService::renew((int) $id, (int) Auth::id(), Request::int('months') ?: null);
        if ($err) {
            $this->fail($err);
        }
        flash('success', __('services.renewed'));
        back();
    }

    public function autoRenew(string $id): void
    {
        $sub = DB::row('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?', [(int) $id, Auth::id()]);
        if (!$sub) {
            abort(404);
        }
        DB::update('subscriptions', ['auto_renew' => $sub['auto_renew'] ? 0 : 1], 'id = :id', ['id' => $sub['id']]);
        flash('success', __($sub['auto_renew'] ? 'services.auto_renew_off' : 'services.auto_renew_on'));
        back();
    }
}
