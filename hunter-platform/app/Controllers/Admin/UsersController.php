<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\AdminAuth;
use App\Core\DB;
use App\Core\Request;
use App\Services\InsufficientBalance;
use App\Services\Notifier;
use App\Services\Wallet;

final class UsersController extends AdminController
{
    public function index(): void
    {
        $where = ['1=1'];
        $params = [];
        if (($q = Request::str('q')) !== '') {
            $where[] = '(email LIKE ? OR name LIKE ? OR phone LIKE ? OR id = ?)';
            array_push($params, "%$q%", "%$q%", "%$q%", (int) $q);
        }
        if (in_array($s = Request::str('status'), ['active', 'blocked'], true)) {
            $where[] = 'status = ?';
            $params[] = $s;
        }
        $p = DB::paginate('SELECT u.*, (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) orders FROM users u WHERE ' . implode(' AND ', $where) . ' ORDER BY u.id DESC', $params, 25);
        $this->render('admin/users/index', ['p' => $p]);
    }

    public function show(string $id): void
    {
        $u = DB::row('SELECT * FROM users WHERE id = ?', [(int) $id]);
        if (!$u) {
            abort(404);
        }
        $uid = (int) $u['id'];
        $data = [
            'u' => $u,
            'orders' => DB::all('SELECT o.*, s.name service_name FROM orders o JOIN services s ON s.id = o.service_id WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 10', [$uid]),
            'tx' => DB::all('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 15', [$uid]),
            'payments' => DB::all('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 10', [$uid]),
            'subs' => DB::all('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 10', [$uid]),
            'sessions' => DB::all('SELECT * FROM user_sessions WHERE user_id = ? ORDER BY last_activity DESC', [$uid]),
            'totals' => [
                'deposited' => (float) DB::value('SELECT COALESCE(SUM(amount),0) FROM deposits WHERE user_id = ?', [$uid]),
                'spent' => (float) DB::value("SELECT COALESCE(-SUM(amount),0) FROM transactions WHERE user_id = ? AND amount < 0 AND type IN ('order','hosting','domain','vps','renewal')", [$uid]),
            ],
        ];
        $this->render('admin/users/show', $data);
    }

    public function update(string $id): void
    {
        $u = DB::row('SELECT * FROM users WHERE id = ?', [(int) $id]);
        if (!$u) {
            abort(404);
        }
        $d = $this->validate(['name' => 'required|max:120', 'email' => 'required|email', 'phone' => 'phone', 'status' => 'required|in:active,blocked', 'discount_percent' => 'numeric|min:0|max:90', 'lang' => 'required|in:uz,ru,en']);
        $email = mb_strtolower($d['email']);
        if (DB::value('SELECT 1 FROM users WHERE email = ? AND id <> ?', [$email, $u['id']])) {
            $this->fail(__('auth.email_taken'));
        }
        $upd = ['name' => strip_tags($d['name']), 'email' => $email, 'phone' => $d['phone'] ?: null, 'status' => $d['status'], 'discount_percent' => (float) $d['discount_percent'], 'lang' => $d['lang']];
        if (($_POST['password'] ?? '') !== '') {
            $this->validate(['password' => 'password']);
            $upd['password_hash'] = password_hash((string) $_POST['password'], PASSWORD_DEFAULT);
        }
        DB::update('users', $upd, 'id = :id', ['id' => $u['id']]);
        if ($d['status'] === 'blocked' || isset($upd['password_hash']) || Request::bool('logout_all')) {
            DB::delete('user_sessions', 'user_id = ?', [$u['id']]);
        }
        ActivityLog::log('admin.user.updated', 'user', (int) $u['id'], array_diff_key($upd, ['password_hash' => 1]));
        flash('success', __('admin.saved'));
        $this->go('/users/' . $u['id']);
    }

    public function balance(string $id): void
    {
        $d = $this->validate(['amount' => 'required|numeric|min:0.01', 'direction' => 'required|in:credit,debit', 'note' => 'required|min:3|max:200']);
        $uid = (int) $id;
        $amt = round(Request::float('amount'), 2);
        try {
            if ($d['direction'] === 'credit') {
                Wallet::credit($uid, $amt, 'adjustment', 'admin', AdminAuth::id(), 'Admin: ' . $d['note'], AdminAuth::id());
                Notifier::user($uid, 'balance_added', ['amount' => money($amt)], '/transactions', 'success');
            } else {
                Wallet::debit($uid, $amt, 'adjustment', 'admin', AdminAuth::id(), 'Admin: ' . $d['note'], AdminAuth::id());
            }
        } catch (InsufficientBalance $e) {
            $this->fail($e->getMessage());
        }
        ActivityLog::log('admin.user.balance_' . $d['direction'], 'user', $uid, ['amount' => $amt, 'note' => $d['note']]);
        flash('success', __('admin.balance_updated'));
        $this->go('/users/' . $uid);
    }
}
