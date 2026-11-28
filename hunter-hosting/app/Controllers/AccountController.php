<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\{Audit, Auth, Crypto, DB, I18n, RateLimit, Request, Session, Totp};
use Hunter\Integrations\{AwaitingCredentials, DriverFactory, ManualFulfillment};
use Hunter\Services\{Billing, DomainService, Provisioner};

final class AccountController extends Controller
{
    public function dashboard(Request $r): string
    {
        $u = $this->user();
        $id = (int) $u['id'];
        $stats = [
            'services' => (int) DB::val("SELECT COUNT(*) FROM services WHERE user_id = ? AND status IN ('active','pending','awaiting_setup','suspended')", [$id]),
            'domains' => (int) DB::val("SELECT COUNT(*) FROM domains WHERE user_id = ? AND status <> 'cancelled'", [$id]),
            'tickets' => (int) DB::val("SELECT COUNT(*) FROM tickets WHERE user_id = ? AND status <> 'closed'", [$id]),
            'invoices' => (int) DB::val("SELECT COUNT(*) FROM invoices WHERE user_id = ? AND status = 'unpaid'", [$id]),
        ];
        $services = DB::all('SELECT s.*, p.name AS plan_name, p.type AS plan_type FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 5', [$id]);
        return $this->render('account/dashboard', ['stats' => $stats, 'services' => $services, 'title' => t('acc.dashboard')], 'account');
    }

    // ---------- services ----------
    public function services(Request $r): string
    {
        $rows = DB::all('SELECT s.*, p.name AS plan_name, p.type AS plan_type FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.user_id = ? ORDER BY s.id DESC', [Auth::id()]);
        return $this->render('account/services', ['services' => $rows, 'title' => t('acc.services')], 'account');
    }

    private function ownService(Request $r): array
    {
        $s = DB::one('SELECT s.*, p.name AS plan_name, p.type AS plan_type, p.disk_gb, p.bandwidth_gb, p.cpu, p.ram_mb FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.id = ? AND s.user_id = ?', [(int) $r->params['id'], Auth::id()]);
        if (!$s) {
            http_response_code(404);
            echo $this->notFound();
            exit;
        }
        return $s;
    }

    public function serviceShow(Request $r): string
    {
        $s = $this->ownService($r);
        $tasks = DB::all("SELECT * FROM tasks WHERE ref_type = 'service' AND ref_id = ? ORDER BY id DESC LIMIT 5", [$s['id']]);
        $node = $s['node_id'] ? DB::one('SELECT ns1, ns2 FROM server_nodes WHERE id = ?', [$s['node_id']]) : null;
        return $this->render('account/service', [
            'svc' => $s, 'tasks' => $tasks, 'node' => $node, 'os' => OrderController::VPS_OS, 'title' => $s['plan_name'] . ' ' . $s['domain'],
            'cfg' => json_decode((string) $s['config'], true) ?: [],
        ], 'account');
    }

    public function serviceAction(Request $r): string
    {
        $s = $this->ownService($r);
        $self = '/account/services/' . $s['id'];
        $do = $r->str('do');
        $driverNode = $s['node_id'] ? DB::one('SELECT * FROM server_nodes WHERE id = ?', [$s['node_id']]) : null;

        switch ($do) {
            case 'renew':
                $inv = Billing::createServiceRenewal($s);
                redirect('/invoice/' . $inv['number']);
            case 'autorenew':
                DB::update('services', ['auto_renew' => empty($s['auto_renew']) ? 1 : 0], 'id = ?', [$s['id']]);
                flash('success', t('common.saved'));
                break;
            case 'reveal':
                if ($s['status'] === 'active' && $s['remote_pass_enc'] && RateLimit::hit('reveal:' . $s['id'], 10, 3600)) {
                    Audit::log('service.reveal_password', 'service', (int) $s['id']);
                    Session::set('reveal_' . $s['id'], Crypto::decrypt($s['remote_pass_enc']));
                }
                break;
            case 'sync':
            case 'password':
            case 'power':
                if (!in_array($s['status'], ['active'], true) || !$driverNode) {
                    flash('error', t('svc.not_ready'));
                    break;
                }
                if (!RateLimit::hit('svcact:' . $s['id'], 20, 3600)) {
                    flash('error', t('err.rate'));
                    break;
                }
                $this->remoteAction($s, $driverNode, $do, $r);
                break;
            case 'reinstall':
                $os = $r->str('os');
                if ($s['plan_type'] === 'vps' && isset(OrderController::VPS_OS[$os]) && $s['status'] === 'active') {
                    $tid = Provisioner::enqueue('vps_reinstall', 'service', (int) $s['id'], ['os' => $os]);
                    Provisioner::run($tid);
                    Audit::log('service.reinstall_request', 'service', (int) $s['id'], ['os' => $os]);
                    flash('success', t('svc.reinstall_sent'));
                }
                break;
            case 'cancel':
                $tk = DB::insert('tickets', ['user_id' => Auth::id(), 'subject' => 'Cancellation request: ' . $s['plan_name'] . ' ' . $s['domain'] . ' #' . $s['id'], 'department' => 'billing', 'priority' => 'normal', 'status' => 'open', 'created_at' => now(), 'updated_at' => now()]);
                DB::insert('ticket_messages', ['ticket_id' => $tk, 'user_id' => Auth::id(), 'is_staff' => 0, 'body' => 'I would like to cancel service #' . $s['id'] . ' at the end of the paid period.', 'created_at' => now()]);
                DB::update('services', ['auto_renew' => 0], 'id = ?', [$s['id']]);
                flash('success', t('svc.cancel_sent'));
                redirect('/account/tickets/' . $tk);
        }
        redirect($self);
    }

    private function remoteAction(array $s, array $node, string $do, Request $r): void
    {
        $driver = DriverFactory::make($node);
        try {
            if ($do === 'sync') {
                $u = $driver->usage($s);
                DB::update('services', ['usage_disk_mb' => $u['disk_mb'], 'usage_traffic_mb' => $u['traffic_mb'], 'usage_synced_at' => now()], 'id = ?', [$s['id']]);
                flash('success', t('svc.synced'));
            } elseif ($do === 'password') {
                $pw = Crypto::password(16);
                $driver->setPassword($s, $pw);
                DB::update('services', ['remote_pass_enc' => Crypto::encrypt($pw)], 'id = ?', [$s['id']]);
                Audit::log('service.password_change', 'service', (int) $s['id']);
                Session::set('reveal_' . $s['id'], $pw);
                flash('success', t('svc.password_changed'));
            } else {
                $action = $r->str('action');
                if ($s['plan_type'] !== 'vps' || !in_array($action, ['start', 'stop', 'reboot'], true)) {
                    return;
                }
                $driver->power($s, $action);
                Audit::log('service.power', 'service', (int) $s['id'], ['action' => $action]);
                flash('success', t('svc.power_ok'));
            }
        } catch (AwaitingCredentials|ManualFulfillment $e) {
            if ($do === 'power') {
                $tid = Provisioner::enqueue('power', 'service', (int) $s['id'], ['action' => $r->str('action')]);
                Provisioner::run($tid);
                flash('success', t('svc.request_queued'));
            } else {
                flash('error', t('svc.integration_pending'));
            }
        } catch (\Throwable $e) {
            error_log('Service action failed: ' . $e->getMessage());
            flash('error', t('svc.action_failed'));
        }
    }

    // ---------- domains ----------
    public function domains(Request $r): string
    {
        $rows = DB::all('SELECT * FROM domains WHERE user_id = ? ORDER BY id DESC', [Auth::id()]);
        return $this->render('account/domains', ['domains' => $rows, 'title' => t('acc.domains')], 'account');
    }

    private function ownDomain(Request $r): array
    {
        $d = DB::one('SELECT * FROM domains WHERE id = ? AND user_id = ?', [(int) $r->params['id'], Auth::id()]);
        if (!$d) {
            http_response_code(404);
            echo $this->notFound();
            exit;
        }
        return $d;
    }

    public function domainShow(Request $r): string
    {
        $d = $this->ownDomain($r);
        return $this->render('account/domain', ['d' => $d, 'ns' => json_decode((string) $d['nameservers'], true) ?: [], 'title' => $d['name']], 'account');
    }

    public function domainAction(Request $r): string
    {
        $d = $this->ownDomain($r);
        $self = '/account/domains/' . $d['id'];
        switch ($r->str('do')) {
            case 'renew':
                $inv = Billing::createDomainRenewal($d);
                if ($inv) {
                    redirect('/invoice/' . $inv['number']);
                }
                flash('error', t('domain.tld_unsupported'));
                break;
            case 'autorenew':
                DB::update('domains', ['auto_renew' => empty($d['auto_renew']) ? 1 : 0], 'id = ?', [$d['id']]);
                flash('success', t('common.saved'));
                break;
            case 'ns':
                if ($d['status'] !== 'active') {
                    break;
                }
                $ns = [];
                foreach (['ns1', 'ns2', 'ns3', 'ns4'] as $k) {
                    $v = strtolower($r->str($k));
                    if ($v !== '') {
                        if (!DomainService::normalize($v)) {
                            $this->back($r, $self, 'domain.ns_invalid');
                        }
                        $ns[] = $v;
                    }
                }
                if (count($ns) < 2) {
                    $this->back($r, $self, 'domain.ns_min');
                }
                $tid = Provisioner::enqueue('set_nameservers', 'domain', (int) $d['id'], ['ns' => $ns]);
                $res = Provisioner::run($tid);
                DB::update('domains', ['nameservers' => json_encode($ns)], 'id = ?', [$d['id']]);
                Audit::log('domain.ns', 'domain', (int) $d['id'], ['ns' => $ns]);
                flash($res['status'] === 'done' ? 'success' : 'info', $res['status'] === 'done' ? t('common.saved') : t('domain.ns_queued'));
                break;
        }
        redirect($self);
    }

    // ---------- invoices & balance ----------
    public function invoices(Request $r): string
    {
        $rows = DB::all('SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC LIMIT 200', [Auth::id()]);
        return $this->render('account/invoices', ['invoices' => $rows, 'title' => t('acc.invoices')], 'account');
    }

    public function balance(Request $r): string
    {
        $rows = DB::all("SELECT * FROM invoices WHERE user_id = ? AND kind = 'topup' ORDER BY id DESC LIMIT 20", [Auth::id()]);
        return $this->renderWithOld('account/balance', ['topups' => $rows, 'title' => t('acc.balance')], 'account');
    }

    public function topup(Request $r): string
    {
        $amount = (float) preg_replace('/[^\d.]/', '', $r->str('amount'));
        if ($amount < 10000 || $amount > 50000000) {
            $this->back($r, '/account/balance', 'balance.range');
        }
        $inv = Billing::createTopup($this->user(), round($amount));
        redirect('/invoice/' . $inv['number']);
    }

    // ---------- support tickets ----------
    public function tickets(Request $r): string
    {
        $rows = DB::all('SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC', [Auth::id()]);
        return $this->render('account/tickets', ['tickets' => $rows, 'title' => t('acc.tickets')], 'account');
    }

    public function ticketNew(Request $r): string
    {
        return $this->renderWithOld('account/ticket_new', ['title' => t('ticket.new')], 'account');
    }

    public function ticketCreate(Request $r): string
    {
        $subject = $r->str('subject');
        $body = $r->str('body');
        $dept = in_array($r->str('department'), ['sales', 'technical', 'billing'], true) ? $r->str('department') : 'technical';
        $prio = in_array($r->str('priority'), ['low', 'normal', 'high'], true) ? $r->str('priority') : 'normal';
        if (mb_strlen($subject) < 3 || mb_strlen($subject) > 180 || mb_strlen($body) < 5 || mb_strlen($body) > 10000) {
            $this->back($r, '/account/tickets/new', 'ticket.invalid');
        }
        if (!RateLimit::hit('ticket:' . Auth::id(), 10, 3600)) {
            $this->back($r, '/account/tickets/new', 'err.rate');
        }
        $id = DB::tx(function () use ($subject, $body, $dept, $prio) {
            $id = DB::insert('tickets', ['user_id' => Auth::id(), 'subject' => $subject, 'department' => $dept, 'priority' => $prio, 'status' => 'open', 'created_at' => now(), 'updated_at' => now()]);
            DB::insert('ticket_messages', ['ticket_id' => $id, 'user_id' => Auth::id(), 'is_staff' => 0, 'body' => $body, 'created_at' => now()]);
            return $id;
        });
        flash('success', t('ticket.created'));
        redirect('/account/tickets/' . $id);
    }

    public function ticketShow(Request $r): string
    {
        $t = DB::one('SELECT * FROM tickets WHERE id = ? AND user_id = ?', [(int) $r->params['id'], Auth::id()]);
        if (!$t) {
            return $this->notFound();
        }
        $msgs = DB::all('SELECT m.*, u.name FROM ticket_messages m JOIN users u ON u.id = m.user_id WHERE m.ticket_id = ? ORDER BY m.id', [$t['id']]);
        return $this->render('account/ticket', ['ticket' => $t, 'messages' => $msgs, 'title' => '#' . $t['id'] . ' ' . $t['subject']], 'account');
    }

    public function ticketReply(Request $r): string
    {
        $t = DB::one('SELECT * FROM tickets WHERE id = ? AND user_id = ?', [(int) $r->params['id'], Auth::id()]);
        if (!$t) {
            return $this->notFound();
        }
        $self = '/account/tickets/' . $t['id'];
        if ($r->str('do') === 'close') {
            DB::update('tickets', ['status' => 'closed', 'updated_at' => now()], 'id = ?', [$t['id']]);
            redirect($self);
        }
        $body = $r->str('body');
        if (mb_strlen($body) < 2 || mb_strlen($body) > 10000 || !RateLimit::hit('treply:' . Auth::id(), 30, 3600)) {
            $this->back($r, $self, 'ticket.invalid');
        }
        DB::insert('ticket_messages', ['ticket_id' => $t['id'], 'user_id' => Auth::id(), 'is_staff' => 0, 'body' => $body, 'created_at' => now()]);
        DB::update('tickets', ['status' => 'customer_reply', 'updated_at' => now()], 'id = ?', [$t['id']]);
        redirect($self);
    }

    // ---------- profile ----------
    public function profile(Request $r): string
    {
        $u = $this->user();
        $secret = null;
        if (!$u['totp_enabled']) {
            $secret = Session::get('totp_pending');
            if (!$secret) {
                $secret = Totp::generateSecret();
                Session::set('totp_pending', $secret);
            }
        }
        return $this->renderWithOld('account/profile', [
            'u' => $u, 'totp_secret' => $secret, 'totp_uri' => $secret ? Totp::uri($secret, $u['email']) : null, 'title' => t('acc.profile'),
        ], 'account');
    }

    public function profileUpdate(Request $r): string
    {
        $u = $this->user();
        $name = $r->str('name');
        $phone = preg_replace('/[^\d+]/', '', $r->str('phone')) ?? '';
        $lang = $r->str('lang');
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
            $this->back($r, '/account/profile', 'val.name');
        }
        if ($phone !== '' && !preg_match('/^\+?\d{9,15}$/', $phone)) {
            $this->back($r, '/account/profile', 'val.phone');
        }
        $lang = isset(I18n::LANGS[$lang]) ? $lang : $u['lang'];
        DB::update('users', ['name' => $name, 'phone' => $phone ?: null, 'lang' => $lang], 'id = ?', [$u['id']]);
        I18n::set($lang);
        flash('success', t('common.saved'));
        redirect('/account/profile');
    }

    public function passwordUpdate(Request $r): string
    {
        $u = $this->user();
        if (!RateLimit::hit('pwchange:' . $u['id'], 5, 900)) {
            $this->back($r, '/account/profile', 'auth.too_many');
        }
        $new = (string) ($r->post['password'] ?? '');
        if (!password_verify((string) ($r->post['current_password'] ?? ''), $u['password_hash'])) {
            $this->back($r, '/account/profile', 'auth.bad_current');
        }
        if ($e = Auth::passwordIssue($new)) {
            $this->back($r, '/account/profile', $e);
        }
        if ($new !== (string) ($r->post['password_confirm'] ?? '')) {
            $this->back($r, '/account/profile', 'val.password_match');
        }
        DB::update('users', ['password_hash' => Auth::hashPassword($new)], 'id = ?', [$u['id']]);
        Session::regenerate();
        Audit::log('password.change', 'user', (int) $u['id']);
        flash('success', t('common.saved'));
        redirect('/account/profile');
    }

    public function totp(Request $r): string
    {
        $u = $this->user();
        if ($r->str('do') === 'enable') {
            $secret = (string) Session::get('totp_pending');
            if ($secret === '' || !Totp::verify($secret, $r->str('code'))) {
                $this->back($r, '/account/profile', 'auth.2fa_bad');
            }
            DB::update('users', ['totp_secret_enc' => Crypto::encrypt($secret), 'totp_enabled' => 1], 'id = ?', [$u['id']]);
            Session::forget('totp_pending');
            Audit::log('2fa.enable', 'user', (int) $u['id']);
            flash('success', t('auth.2fa_enabled'));
        } elseif ($r->str('do') === 'disable') {
            if (!password_verify((string) ($r->post['current_password'] ?? ''), $u['password_hash'])) {
                $this->back($r, '/account/profile', 'auth.bad_current');
            }
            DB::update('users', ['totp_secret_enc' => null, 'totp_enabled' => 0], 'id = ?', [$u['id']]);
            Audit::log('2fa.disable', 'user', (int) $u['id']);
            flash('success', t('auth.2fa_disabled'));
        }
        redirect('/account/profile');
    }
}
