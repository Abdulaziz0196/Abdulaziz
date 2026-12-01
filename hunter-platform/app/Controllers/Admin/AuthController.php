<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\AdminAuth;
use App\Core\DB;

final class AuthController extends AdminController
{
    public function loginForm(): void
    {
        $this->render('admin/login', [], 'layouts/auth');
    }

    public function login(): void
    {
        $d = $this->validate(['email' => 'required|email', 'password' => 'required|max:200']);
        [$ok, $err] = AdminAuth::attempt($d['email'], (string) $_POST['password']);
        if (!$ok) {
            $this->fail((string) $err);
        }
        $this->go('/');
    }

    public function logout(): void
    {
        ActivityLog::log('admin.logout');
        AdminAuth::logout();
        $this->go('/login');
    }

    public function profile(): void
    {
        $this->render('admin/profile', ['a' => AdminAuth::admin()]);
    }

    public function updateProfile(): void
    {
        $a = AdminAuth::admin();
        $d = $this->validate(['name' => 'required|max:120', 'current_password' => 'required']);
        if (!password_verify((string) $_POST['current_password'], (string) DB::value('SELECT password_hash FROM admins WHERE id = ?', [$a['id']]))) {
            $this->fail(__('profile.wrong_password'));
        }
        $upd = ['name' => strip_tags($d['name'])];
        if (($_POST['password'] ?? '') !== '') {
            $this->validate(['password' => 'password|confirmed']);
            $upd['password_hash'] = password_hash((string) $_POST['password'], PASSWORD_DEFAULT);
        }
        DB::update('admins', $upd, 'id = :id', ['id' => $a['id']]);
        ActivityLog::log('admin.profile_updated', 'admin', (int) $a['id']);
        flash('success', __('admin.saved'));
        $this->go('/profile');
    }
}
