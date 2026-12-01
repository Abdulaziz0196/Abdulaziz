<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{Audit, Auth, DB, Request};

final class UsersController extends AdminBase
{
    public function index(Request $r): string
    {
        $q = $r->str('q');
        $where = $q !== '' ? 'WHERE name LIKE ? OR email LIKE ? OR phone LIKE ?' : '';
        $params = $q !== '' ? ['%' . $q . '%', '%' . $q . '%', '%' . $q . '%'] : [];
        $p = $this->paginate("SELECT id, name, email, phone, role, status, balance, created_at, last_login_at FROM users {$where} ORDER BY id DESC", $params, $r);
        return $this->admin('users', $p + ['q' => $q, 'title' => t('admin.users')]);
    }

    public function show(Request $r): string
    {
        $u = DB::one('SELECT * FROM users WHERE id = ?', [(int) $r->params['id']]);
        if (!$u) {
            return $this->notFound();
        }
        return $this->admin('user', [
            'u' => $u, 'title' => $u['name'],
            'services' => DB::all('SELECT s.*, p.name AS plan_name FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.user_id = ? ORDER BY s.id DESC', [$u['id']]),
            'invoices' => DB::all('SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC LIMIT 20', [$u['id']]),
            'domains' => DB::all('SELECT * FROM domains WHERE user_id = ? ORDER BY id DESC', [$u['id']]),
        ]);
    }

    public function update(Request $r): string
    {
        $id = (int) $r->params['id'];
        $u = DB::one('SELECT * FROM users WHERE id = ?', [$id]);
        if (!$u) {
            return $this->notFound();
        }
        $self = '/admin/users/' . $id;
        if (!Auth::isFullAdmin()) {
            http_response_code(403);
            return view('errors/error', ['code' => 403, 'title' => t('err.403')]);
        }
        $do = $r->str('do');
        if ($do === 'balance') {
            $amount = (float) $r->str('amount');
            if ($amount == 0.0 || abs($amount) > 100000000 || $r->str('note') === '') {
                $this->back($r, $self, 'admin.invalid_field', ['f' => t('f.amount')]);
            }
            $ok = DB::tx(function () use ($id, $amount) {
                $row = DB::one('SELECT balance FROM users WHERE id = ? FOR UPDATE', [$id]);
                if ((float) $row['balance'] + $amount < 0) {
                    return false;
                }
                DB::exec('UPDATE users SET balance = balance + ? WHERE id = ?', [$amount, $id]);
                return true;
            });
            if (!$ok) {
                $this->back($r, $self, 'pay.balance_low');
            }
            Audit::log('admin.balance', 'user', $id, ['amount' => $amount, 'note' => $r->str('note')]);
        } elseif ($do === 'role' || $do === 'status') {
            if ($id === Auth::id()) {
                $this->back($r, $self, 'admin.self_edit');
            }
            if ($do === 'role' && in_array($r->str('role'), ['customer', 'staff', 'admin'], true)) {
                DB::update('users', ['role' => $r->str('role')], 'id = ?', [$id]);
            }
            if ($do === 'status' && in_array($r->str('status'), ['active', 'blocked'], true)) {
                DB::update('users', ['status' => $r->str('status')], 'id = ?', [$id]);
            }
            Audit::log('admin.user.' . $do, 'user', $id, ['role' => $r->str('role'), 'status' => $r->str('status')]);
        } elseif ($do === 'verify') {
            DB::update('users', ['email_verified_at' => now()], 'id = ?', [$id]);
        } elseif ($do === 'reset2fa') {
            DB::update('users', ['totp_enabled' => 0, 'totp_secret_enc' => null], 'id = ?', [$id]);
            Audit::log('admin.user.reset2fa', 'user', $id);
        }
        flash('success', t('common.saved'));
        redirect($self);
    }
}
