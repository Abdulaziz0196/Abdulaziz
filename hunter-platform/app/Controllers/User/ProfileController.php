<?php
declare(strict_types=1);

namespace App\Controllers\User;

use App\Controllers\Controller;
use App\Core\ActivityLog;
use App\Core\Auth;
use App\Core\DB;
use App\Core\Request;
use App\Core\Session;

final class ProfileController extends Controller
{
    protected string $layout = 'layouts/app';

    public function index(): void
    {
        $sessions = DB::all('SELECT * FROM user_sessions WHERE user_id = ? ORDER BY last_activity DESC', [Auth::id()]);
        $this->render('user/profile', ['u' => Auth::user(), 'sessions' => $sessions, 'current' => Session::get('user_sess')]);
    }

    public function update(): void
    {
        $d = $this->validate(['name' => 'required|min:2|max:120', 'phone' => 'phone', 'lang' => 'required|in:uz,ru,en']);
        DB::update('users', ['name' => strip_tags($d['name']), 'phone' => $d['phone'] ?: null, 'lang' => $d['lang'], 'email_notifications' => Request::bool('email_notifications') ? 1 : 0], 'id = :id', ['id' => Auth::id()]);
        Session::put('lang', $d['lang']);
        ActivityLog::log('profile.updated', 'user', Auth::id());
        flash('success', __('profile.saved'));
        redirect(url('/profile'));
    }

    public function password(): void
    {
        $this->validate(['current_password' => 'required', 'password' => 'required|password|max:200|confirmed']);
        $u = Auth::user();
        if (!password_verify((string) $_POST['current_password'], $u['password_hash'])) {
            $this->fail(__('profile.wrong_password'));
        }
        DB::update('users', ['password_hash' => password_hash((string) $_POST['password'], PASSWORD_DEFAULT)], 'id = :id', ['id' => $u['id']]);
        // Sign out every other device after a password change
        DB::delete('user_sessions', 'user_id = ? AND session_hash <> ?', [$u['id'], Session::get('user_sess')]);
        ActivityLog::log('profile.password_changed', 'user', (int) $u['id']);
        flash('success', __('profile.password_changed'));
        redirect(url('/profile'));
    }

    public function revokeSession(string $id): void
    {
        DB::delete('user_sessions', 'id = ? AND user_id = ? AND session_hash <> ?', [(int) $id, Auth::id(), Session::get('user_sess')]);
        flash('success', __('profile.session_revoked'));
        redirect(url('/profile#sessions'));
    }

    public function revokeOthers(): void
    {
        DB::delete('user_sessions', 'user_id = ? AND session_hash <> ?', [Auth::id(), Session::get('user_sess')]);
        ActivityLog::log('profile.sessions_revoked', 'user', Auth::id());
        flash('success', __('profile.sessions_revoked'));
        redirect(url('/profile#sessions'));
    }
}
