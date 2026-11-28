<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{Audit, Crypto, DB, Request};
use Hunter\Services\Provisioner;

final class ServicesController extends AdminBase
{
    private const SERVICE_STATUS = ['pending', 'awaiting_setup', 'active', 'suspended', 'terminated', 'cancelled'];

    public function index(Request $r): string
    {
        $status = $r->str('status');
        $where = in_array($status, self::SERVICE_STATUS, true) ? 'WHERE s.status = ?' : '';
        $p = $this->paginate("SELECT s.*, p.name AS plan_name, p.type AS plan_type, u.name AS user_name FROM services s JOIN plans p ON p.id = s.plan_id JOIN users u ON u.id = s.user_id {$where} ORDER BY s.id DESC", $where ? [$status] : [], $r);
        return $this->admin('services', $p + ['status' => $status, 'statuses' => self::SERVICE_STATUS, 'title' => t('admin.services')]);
    }

    public function show(Request $r): string
    {
        $s = DB::one('SELECT s.*, p.name AS plan_name, p.type AS plan_type, u.name AS user_name, u.email FROM services s JOIN plans p ON p.id = s.plan_id JOIN users u ON u.id = s.user_id WHERE s.id = ?', [(int) $r->params['id']]);
        if (!$s) {
            return $this->notFound();
        }
        return $this->renderWithOld('admin/service', [
            's' => $s, 'nodes' => DB::all('SELECT id, name, type FROM server_nodes ORDER BY name'), 'statuses' => self::SERVICE_STATUS,
            'tasks' => DB::all("SELECT * FROM tasks WHERE ref_type = 'service' AND ref_id = ? ORDER BY id DESC", [$s['id']]), 'title' => '#' . $s['id'] . ' ' . $s['plan_name'],
        ], 'admin');
    }

    public function update(Request $r): string
    {
        $id = (int) $r->params['id'];
        $s = DB::one('SELECT * FROM services WHERE id = ?', [$id]);
        if (!$s) {
            return $this->notFound();
        }
        $self = '/admin/services/' . $id;
        $do = $r->str('do');
        switch ($do) {
            case 'save':
                $status = $r->str('status');
                if (!in_array($status, self::SERVICE_STATUS, true)) {
                    $this->back($r, $self, 'admin.invalid_field', ['f' => t('f.status')]);
                }
                $data = [
                    'status' => $status, 'domain' => substr($r->str('domain'), 0, 190), 'node_id' => $r->int('node_id') ?: null,
                    'remote_user' => $r->str('remote_user') ?: null, 'ip' => $r->str('ip') ?: null, 'panel_url' => $r->str('panel_url') ?: null,
                    'next_due_at' => $r->str('next_due_at') !== '' ? date('Y-m-d H:i:s', (int) strtotime($r->str('next_due_at'))) : null,
                    'note' => $r->str('note') ?: null,
                ];
                if ($r->str('remote_pass') !== '') {
                    $data['remote_pass_enc'] = Crypto::encrypt($r->str('remote_pass'));
                }
                if ($status === 'active' && !$s['activated_at']) {
                    $data['activated_at'] = now();
                }
                DB::update('services', $data, 'id = ?', [$id]);
                Audit::log('admin.service.save', 'service', $id);
                break;
            case 'provision':
                $tid = Provisioner::enqueue('create_service', 'service', $id);
                $res = Provisioner::run($tid);
                flash($res['status'] === 'done' ? 'success' : 'info', $res['status'] . ': ' . $res['message']);
                redirect($self);
            case 'suspend':
            case 'unsuspend':
            case 'terminate':
                DB::update('services', ['status' => $do === 'unsuspend' ? 'active' : ($do === 'suspend' ? 'suspended' : 'terminated')], 'id = ?', [$id]);
                $tid = Provisioner::enqueue($do . '_service', 'service', $id);
                $res = Provisioner::run($tid);
                Audit::log('admin.service.' . $do, 'service', $id);
                flash($res['status'] === 'done' ? 'success' : 'info', $res['status'] . ': ' . $res['message']);
                redirect($self);
        }
        flash('success', t('common.saved'));
        redirect($self);
    }

    // ---------- domains ----------
    public function domains(Request $r): string
    {
        $p = $this->paginate('SELECT d.*, u.name AS user_name FROM domains d JOIN users u ON u.id = d.user_id ORDER BY d.id DESC', [], $r);
        return $this->admin('domains', $p + ['title' => t('admin.domains')]);
    }

    public function domain(Request $r): string
    {
        $d = DB::one('SELECT d.*, u.name AS user_name FROM domains d JOIN users u ON u.id = d.user_id WHERE d.id = ?', [(int) $r->params['id']]);
        if (!$d) {
            return $this->notFound();
        }
        return $this->admin('domain', [
            'd' => $d, 'ns' => json_decode((string) $d['nameservers'], true) ?: [], 'epp' => Crypto::decrypt($d['epp_enc']),
            'tasks' => DB::all("SELECT * FROM tasks WHERE ref_type = 'domain' AND ref_id = ? ORDER BY id DESC", [$d['id']]), 'title' => $d['name'],
        ]);
    }

    public function domainUpdate(Request $r): string
    {
        $id = (int) $r->params['id'];
        $d = DB::one('SELECT * FROM domains WHERE id = ?', [$id]);
        if (!$d) {
            return $this->notFound();
        }
        $status = $r->str('status');
        if (!in_array($status, ['pending', 'active', 'expired', 'cancelled'], true)) {
            $status = $d['status'];
        }
        $ns = array_values(array_filter(array_map('trim', preg_split('/[\s,]+/', $r->str('nameservers')) ?: [])));
        $data = [
            'status' => $status, 'registrar' => substr($r->str('registrar') ?: 'manual', 0, 30), 'nameservers' => $ns ? json_encode($ns) : null,
            'registered_at' => $r->str('registered_at') !== '' ? date('Y-m-d H:i:s', (int) strtotime($r->str('registered_at'))) : null,
            'expires_at' => $r->str('expires_at') !== '' ? date('Y-m-d H:i:s', (int) strtotime($r->str('expires_at'))) : null,
            'note' => $r->str('note') ?: null,
        ];
        if ($r->str('epp') !== '') {
            $data['epp_enc'] = Crypto::encrypt($r->str('epp'));
        }
        DB::update('domains', $data, 'id = ?', [$id]);
        Audit::log('admin.domain.save', 'domain', $id);
        flash('success', t('common.saved'));
        redirect('/admin/domains/' . $id);
    }

    // ---------- task queue ----------
    public function tasks(Request $r): string
    {
        $status = $r->str('status');
        $where = in_array($status, ['pending', 'done', 'failed', 'awaiting_credentials', 'manual'], true) ? 'WHERE status = ?' : '';
        $p = $this->paginate("SELECT * FROM tasks {$where} ORDER BY (status IN ('awaiting_credentials','manual','failed')) DESC, id DESC", $where ? [$status] : [], $r);
        return $this->admin('tasks', $p + ['status' => $status, 'title' => t('admin.tasks')]);
    }

    public function taskAction(Request $r): string
    {
        $id = (int) $r->params['id'];
        $task = DB::one('SELECT * FROM tasks WHERE id = ?', [$id]);
        if ($task) {
            if ($r->str('do') === 'run') {
                DB::update('tasks', ['status' => 'pending', 'attempts' => 0], 'id = ? AND status <> ?', [$id, 'done']);
                $res = Provisioner::run($id);
                flash($res['status'] === 'done' ? 'success' : 'info', $res['status'] . ': ' . $res['message']);
            } elseif ($r->str('do') === 'done') {
                Provisioner::completeManually($id);
                flash('success', t('common.saved'));
            }
        }
        redirect('/admin/tasks');
    }
}
