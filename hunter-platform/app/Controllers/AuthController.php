<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\ActivityLog;
use App\Core\Auth;
use App\Core\DB;
use App\Core\Lang;
use App\Core\Mailer;
use App\Core\RateLimiter;
use App\Core\Request;
use App\Core\Session;
use App\Core\Settings;
use App\Services\Notifier;

final class AuthController extends Controller
{
    public function loginForm(): void
    {
        $this->render('auth/login', [], 'layouts/auth');
    }

    public function login(): void
    {
        $d = $this->validate(['email' => 'required|email', 'password' => 'required|max:200']);
        [$ok, $err] = Auth::attempt($d['email'], (string) $_POST['password']);
        if (!$ok) {
            $this->fail((string) $err);
        }
        flash('success', __('auth.welcome_back'));
        $to = Session::pull('intended');
        redirect(is_string($to) && str_starts_with($to, '/') && !str_starts_with($to, '//') ? $to : url('/dashboard'));
    }

    public function registerForm(): void
    {
        if (Settings::get('registration_enabled', '1') !== '1') {
            flash('warning', __('auth.registration_closed'));
            redirect(url('/login'));
        }
        $this->render('auth/register', [], 'layouts/auth');
    }

    public function register(): void
    {
        if (Settings::get('registration_enabled', '1') !== '1') {
            redirect(url('/login'));
        }
        if (!RateLimiter::hit('register:' . Request::ip(), 5, 3600)) {
            $this->fail(__('errors.429'));
        }
        if (Request::str('website') !== '') { // honeypot
            redirect(url('/'));
        }
        $d = $this->validate([
            'name' => 'required|min:2|max:120',
            'email' => 'required|email|max:190',
            'phone' => 'phone',
            'password' => 'required|password|max:200|confirmed',
        ]);
        if (!Request::bool('agree')) {
            $this->fail(__('auth.must_agree'));
        }
        $email = mb_strtolower($d['email']);
        if (DB::value('SELECT 1 FROM users WHERE email = ?', [$email])) {
            with_input(['email' => __('auth.email_taken')]);
            $this->fail(__('auth.email_taken'));
        }
        $id = DB::insert('users', [
            'name' => strip_tags($d['name']),
            'email' => $email,
            'phone' => $d['phone'] ?: null,
            'password_hash' => password_hash((string) $_POST['password'], PASSWORD_DEFAULT),
            'lang' => Lang::locale(),
        ]);
        ActivityLog::log('auth.registered', 'user', $id, [], 'user', $id);
        $user = DB::row('SELECT * FROM users WHERE id = ?', [$id]);
        Auth::login($user);
        Notifier::user($id, 'welcome', ['name' => $user['name']], '/dashboard', 'success');
        Mailer::sendTemplate($email, Lang::locale(), 'welcome', ['name' => $user['name'], 'link' => url('/dashboard')]);
        flash('success', __('auth.registered'));
        redirect(url('/dashboard'));
    }

    public function logout(): void
    {
        Auth::logout();
        flash('success', __('auth.logged_out'));
        redirect(url('/'));
    }

    public function forgotForm(): void
    {
        $this->render('auth/forgot', [], 'layouts/auth');
    }

    public function forgot(): void
    {
        $d = $this->validate(['email' => 'required|email']);
        if (RateLimiter::hit('forgot:' . Request::ip(), 5, 3600)) {
            $user = DB::row('SELECT * FROM users WHERE email = ? AND status = \'active\'', [mb_strtolower($d['email'])]);
            if ($user) {
                $token = bin2hex(random_bytes(32));
                DB::query('DELETE FROM password_resets WHERE user_id = ?', [$user['id']]);
                DB::insert('password_resets', ['user_id' => $user['id'], 'token_hash' => hash('sha256', $token), 'expires_at' => date('Y-m-d H:i:s', time() + 3600)]);
                Mailer::sendTemplate($user['email'], $user['lang'] ?: 'uz', 'reset', ['name' => $user['name'], 'link' => url('/reset-password/' . $token)]);
                ActivityLog::log('auth.reset_requested', 'user', (int) $user['id'], [], 'guest');
            }
        }
        // Same answer whether or not the email exists (no account enumeration).
        flash('success', __('auth.reset_sent'));
        redirect(url('/login'));
    }

    private function findReset(string $token): ?array
    {
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
            return null;
        }
        return DB::row('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', [hash('sha256', $token), date('Y-m-d H:i:s')]);
    }

    public function resetForm(string $token): void
    {
        if (!$this->findReset($token)) {
            flash('error', __('auth.reset_invalid'));
            redirect(url('/forgot-password'));
        }
        $this->render('auth/reset', ['token' => $token], 'layouts/auth');
    }

    public function reset(string $token): void
    {
        $row = $this->findReset($token);
        if (!$row) {
            flash('error', __('auth.reset_invalid'));
            redirect(url('/forgot-password'));
        }
        $this->validate(['password' => 'required|password|max:200|confirmed']);
        DB::update('users', ['password_hash' => password_hash((string) $_POST['password'], PASSWORD_DEFAULT)], 'id = :id', ['id' => $row['user_id']]);
        DB::update('password_resets', ['used_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $row['id']]);
        DB::delete('user_sessions', 'user_id = ?', [$row['user_id']]); // log out everywhere
        ActivityLog::log('auth.password_reset', 'user', (int) $row['user_id'], [], 'user', (int) $row['user_id']);
        flash('success', __('auth.reset_done'));
        redirect(url('/login'));
    }
}
