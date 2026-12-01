<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\Crypto;
use App\Core\DB;
use App\Core\Request;
use App\Services\Domain\DomainService;
use App\Services\Hosting\HostingService;
use App\Services\Notifier;
use App\Services\Wallet;

final class HostingController extends AdminController
{
    public function index(): void
    {
        $where = ['1=1'];
        $params = [];
        if (in_array($s = Request::str('status'), ['pending', 'active', 'suspended', 'terminated', 'failed'], true)) {
            $where[] = 'a.status = ?';
            $params[] = $s;
        }
        if (in_array($t = Request::str('type'), ['shared', 'vps', 'vds'], true)) {
            $where[] = 'a.type = ?';
            $params[] = $t;
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(a.domain LIKE ? OR a.username LIKE ? OR u.email LIKE ? OR a.id = ?)';
            array_push($params, "%$q%", "%$q%", "%$q%", (int) $q);
        }
        $p = DB::paginate('SELECT a.*, u.email, p.name plan_name, s.expires_at FROM hosting_accounts a JOIN users u ON u.id = a.user_id LEFT JOIN hosting_plans p ON p.id = a.plan_id JOIN subscriptions s ON s.id = a.subscription_id WHERE ' . implode(' AND ', $where) . ' ORDER BY (a.status = \'pending\') DESC, a.id DESC', $params, 25);
        $summary = [
            'servers' => (int) DB::value('SELECT COUNT(*) FROM servers WHERE is_active = 1'),
            'domains' => (int) DB::value("SELECT COUNT(*) FROM domains WHERE status IN ('active','pending','transferring')"),
            'clients' => (int) DB::value("SELECT COUNT(DISTINCT user_id) FROM hosting_accounts WHERE status IN ('active','pending','suspended')"),
        ];
        $servers = DB::all("SELECT s.*, (SELECT COUNT(*) FROM hosting_accounts a WHERE a.server_id = s.id AND a.status IN ('active','suspended')) AS used FROM servers s ORDER BY s.is_active DESC, s.id LIMIT 6");
        $this->render('admin/hosting/index', ['p' => $p, 'summary' => $summary, 'servers' => $servers]);
    }

    public function show(string $id): void
    {
        $a = DB::row('SELECT a.*, u.email, u.name user_name, p.name plan_name, s.expires_at, s.starts_at, s.status sub_status, s.price, s.period_months, sv.name server_name, sv.driver FROM hosting_accounts a JOIN users u ON u.id = a.user_id LEFT JOIN hosting_plans p ON p.id = a.plan_id JOIN subscriptions s ON s.id = a.subscription_id LEFT JOIN servers sv ON sv.id = a.server_id WHERE a.id = ?', [(int) $id]);
        if (!$a) {
            abort(404);
        }
        $servers = DB::all('SELECT id, name FROM servers WHERE is_active = 1');
        $this->render('admin/hosting/show', ['a' => $a, 'servers' => $servers]);
    }

    public function action(string $id): void
    {
        $a = DB::row('SELECT * FROM hosting_accounts WHERE id = ?', [(int) $id]);
        if (!$a) {
            abort(404);
        }
        switch (Request::str('act')) {
            case 'update':
                DB::update('hosting_accounts', [
                    'server_id' => Request::int('server_id') ?: null,
                    'username' => mb_substr(Request::str('username'), 0, 60) ?: null,
                    'domain' => mb_substr(Request::str('domain'), 0, 190) ?: null,
                    'ip_address' => mb_substr(Request::str('ip_address'), 0, 45) ?: null,
                    'control_panel_url' => filter_var(Request::str('control_panel_url'), FILTER_VALIDATE_URL) ?: null,
                    'provision_ref' => mb_substr(Request::str('provision_ref'), 0, 190) ?: null,
                ], 'id = :id', ['id' => $a['id']]);
                break;
            case 'provision':
                $res = HostingService::provision((int) $a['id']);
                flash($res->status === 'created' ? 'success' : 'warning', strtoupper($res->status) . ': ' . $res->message);
                $this->go('/hosting-accounts/' . $a['id']);
            case 'activate':
                // Staff confirms the account exists on the server.
                if (!Request::bool('confirm')) {
                    $this->fail(__('admin.confirm_created'));
                }
                HostingService::activate((int) $a['id'], Request::str('ip_address') ?: null);
                HostingService::log((int) $a['id'], 'Activated manually by staff');
                Notifier::user((int) $a['user_id'], 'hosting_active', ['domain' => (string) $a['domain']], '/services/hosting/' . $a['id'], 'success', true);
                break;
            case 'suspend':
            case 'unsuspend':
            case 'terminate':
                $act = Request::str('act');
                $server = $a['server_id'] ? DB::row('SELECT * FROM servers WHERE id = ?', [$a['server_id']]) : null;
                if ($server) {
                    $prov = HostingService::provisioner($server);
                    $res = match ($act) {
                        'suspend' => $prov->suspend($a, $server, 'Suspended by staff'),
                        'unsuspend' => $prov->unsuspend($a, $server),
                        default => $prov->terminate($a, $server),
                    };
                    HostingService::log((int) $a['id'], strtoupper($act) . ' ' . $res->status . ': ' . $res->message);
                }
                $map = ['suspend' => 'suspended', 'unsuspend' => 'active', 'terminate' => 'terminated'];
                DB::update('hosting_accounts', ['status' => $map[$act]], 'id = :id', ['id' => $a['id']]);
                DB::update('subscriptions', ['status' => $act === 'terminate' ? 'canceled' : ($act === 'suspend' ? 'suspended' : 'active')], 'id = :id', ['id' => $a['subscription_id']]);
                break;
            case 'fail_refund':
                // Provisioning impossible: refund the customer and cancel.
                $paid = (float) DB::value("SELECT COALESCE(-SUM(amount),0) FROM transactions WHERE reference_type = 'hosting_account' AND reference_id = ?", [$a['id']]);
                if ($a['status'] === 'pending' || $a['status'] === 'failed') {
                    if ($paid > 0) {
                        Wallet::credit((int) $a['user_id'], $paid, 'refund', 'hosting_account', (int) $a['id'], 'Refund hosting #' . $a['id'], \App\Core\AdminAuth::id());
                    }
                    DB::update('hosting_accounts', ['status' => 'terminated'], 'id = :id', ['id' => $a['id']]);
                    DB::update('subscriptions', ['status' => 'canceled'], 'id = :id', ['id' => $a['subscription_id']]);
                    Notifier::user((int) $a['user_id'], 'service_refunded', ['amount' => money($paid)], '/services', 'warning');
                }
                break;
            default:
                abort(400);
        }
        ActivityLog::log('admin.hosting.' . Request::str('act'), 'hosting_account', (int) $a['id']);
        flash('success', __('admin.saved'));
        $this->go('/hosting-accounts/' . $a['id']);
    }

    public function domains(): void
    {
        $where = ['1=1'];
        $params = [];
        if (in_array($s = Request::str('status'), ['pending', 'active', 'expired', 'transferring', 'canceled', 'failed'], true)) {
            $where[] = 'd.status = ?';
            $params[] = $s;
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(d.name LIKE ? OR u.email LIKE ?)';
            array_push($params, "%$q%", "%$q%");
        }
        $p = DB::paginate('SELECT d.*, u.email FROM domains d JOIN users u ON u.id = d.user_id WHERE ' . implode(' AND ', $where) . ' ORDER BY (d.status IN (\'pending\',\'transferring\')) DESC, d.id DESC', $params, 25);
        $this->render('admin/hosting/domains', ['p' => $p]);
    }

    public function domain(string $id): void
    {
        $d = DB::row('SELECT d.*, u.email, u.name user_name, s.period_months, s.status sub_status FROM domains d JOIN users u ON u.id = d.user_id JOIN subscriptions s ON s.id = d.subscription_id WHERE d.id = ?', [(int) $id]);
        if (!$d) {
            abort(404);
        }
        $d['epp_plain'] = Crypto::decrypt($d['epp_code']);
        $this->render('admin/hosting/domain', ['d' => $d]);
    }

    public function domainAction(string $id): void
    {
        $d = DB::row('SELECT * FROM domains WHERE id = ?', [(int) $id]);
        if (!$d) {
            abort(404);
        }
        switch (Request::str('act')) {
            case 'activate':
                if (!Request::bool('confirm')) {
                    $this->fail(__('admin.confirm_registered'));
                }
                if (($exp = Request::str('expires_at')) !== '' && strtotime($exp)) {
                    DB::update('domains', ['expires_at' => date('Y-m-d H:i:s', strtotime($exp))], 'id = :id', ['id' => $d['id']]);
                }
                DB::update('domains', ['registrar_ref' => mb_substr(Request::str('registrar_ref'), 0, 120) ?: null], 'id = :id', ['id' => $d['id']]);
                DomainService::activate((int) $d['id']);
                break;
            case 'update':
                $exp = Request::str('expires_at');
                DB::update('domains', [
                    'nameservers' => mb_substr(preg_replace('/[^a-z0-9.,\-]/', '', strtolower(Request::str('nameservers'))), 0, 500),
                    'registrar_ref' => mb_substr(Request::str('registrar_ref'), 0, 120) ?: null,
                    'expires_at' => $exp !== '' && strtotime($exp) ? date('Y-m-d H:i:s', strtotime($exp)) : $d['expires_at'],
                ], 'id = :id', ['id' => $d['id']]);
                if ($exp !== '' && strtotime($exp)) {
                    DB::update('subscriptions', ['expires_at' => date('Y-m-d H:i:s', strtotime($exp))], 'id = :id', ['id' => $d['subscription_id']]);
                }
                break;
            case 'fail_refund':
                if (in_array($d['status'], ['pending', 'transferring', 'failed'], true)) {
                    $paid = (float) DB::value("SELECT COALESCE(-SUM(amount),0) FROM transactions WHERE reference_type = 'domain' AND reference_id = ?", [$d['id']]);
                    if ($paid > 0) {
                        Wallet::credit((int) $d['user_id'], $paid, 'refund', 'domain', (int) $d['id'], 'Refund domain ' . $d['name'], \App\Core\AdminAuth::id());
                    }
                    DB::update('domains', ['status' => 'failed'], 'id = :id', ['id' => $d['id']]);
                    DB::update('subscriptions', ['status' => 'canceled'], 'id = :id', ['id' => $d['subscription_id']]);
                    Notifier::user((int) $d['user_id'], 'service_refunded', ['amount' => money($paid)], '/services?tab=domains', 'warning');
                }
                break;
            default:
                abort(400);
        }
        ActivityLog::log('admin.domain.' . Request::str('act'), 'domain', (int) $d['id']);
        flash('success', __('admin.saved'));
        $this->go('/domains/' . $d['id']);
    }
}
