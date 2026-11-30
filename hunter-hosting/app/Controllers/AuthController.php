<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\{Auth, Audit, Crypto, DB, I18n, Mailer, RateLimit, Request, Session, Totp};

final class AuthController extends Controller
{
    public function loginForm(Request $r): string
    {
        return $this->renderWithOld('auth/login', ['title' => t('auth.login')], 'public');
    }

    public function login(Request $r): string
    {
        $email = strtolower($r->str('email'));
        $key = 'login:' . $r->ip() . ':' . $email;
        if (RateLimit::blocked($key, 6, 900) || RateLimit::blocked('loginip:' . $r->ip(), 30, 900)) {
            $this->back($r, '/login', 'auth.too_many');
        }
        $user = DB::one('SELECT * FROM users WHERE email = ?', [$email]);
        // Always run a hash verification to keep timing similar for unknown users.
        $hash = $user['password_hash'] ?? '$2y$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012346';
        $ok = password_verify($r->post['password'] ?? '', $hash) && $user && $user['status'] === 'active';
        if (!$ok) {
            RateLimit::hit($key, 6, 900);
            RateLimit::hit('loginip:' . $r->ip(), 30, 900);
            Audit::log('login.failed', 'user', $user ? (int) $user['id'] : null, ['email' => $email]);
            $this->back($r, '/login', 'auth.bad_credentials');
        }
        RateLimit::clear($key);
        if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
            DB::update('users', ['password_hash' => Auth::hashPassword($r->post['password'])], 'id = ?', [$user['id']]);
        }
        if ((int) $user['totp_enabled'] === 1) {
            Session::regenerate();
            Session::set('2fa_uid', (int) $user['id']);
            Session::set('2fa_time', time());
            redirect('/login/2fa');
        }
        Auth::login($user, $r->ip());
        Audit::log('login', 'user', (int) $user['id']);
        return $this->afterLogin($user);
    }

    private function afterLogin(array $user): string
    {
        I18n::set($user['lang']);
        $to = Session::get('intended');
        Session::forget('intended');
        if (is_string($to) && str_starts_with($to, '/') && !str_starts_with($to, '//') && !str_starts_with($to, '/login')) {
            redirect($to);
        }
        redirect(in_array($user['role'], ['admin', 'staff'], true) ? '/admin' : '/account');
    }

    public function twofaForm(Request $r): string
    {
        if (!Session::get('2fa_uid')) {
            redirect('/login');
        }
        return $this->render('auth/twofa', ['title' => t('auth.2fa')]);
    }

    public function twofa(Request $r): string
    {
        $uid = (int) Session::get('2fa_uid');
        if (!$uid || time() - (int) Session::get('2fa_time', 0) > 300) {
            Session::forget('2fa_uid');
            redirect('/login');
        }
        if (!RateLimit::hit('2fa:' . $uid, 8, 900)) {
            $this->back($r, '/login/2fa', 'auth.too_many');
        }
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$uid]);
        $secret = $user ? Crypto::decrypt($user['totp_secret_enc']) : '';
        if (!$user || $secret === '' || !Totp::verify($secret, $r->str('code'))) {
            Audit::log('2fa.failed', 'user', $uid, [], $uid);
            $this->back($r, '/login/2fa', 'auth.2fa_bad');
        }
        RateLimit::clear('2fa:' . $uid);
        Auth::login($user, $r->ip());
        Audit::log('login', 'user', $uid, ['2fa' => true]);
        return $this->afterLogin($user);
    }

    public function registerForm(Request $r): string
    {
        return $this->renderWithOld('auth/register', ['title' => t('auth.register')], 'public');
    }

    public function register(Request $r): string
    {
        if (!RateLimit::hit('register:' . $r->ip(), 8, 3600)) {
            $this->back($r, '/register', 'auth.too_many');
        }
        $name = $r->str('name');
        $email = strtolower($r->str('email'));
        $phone = preg_replace('/[^\d+]/', '', $r->str('phone')) ?? '';
        $pw = (string) ($r->post['password'] ?? '');
        $err = match (true) {
            mb_strlen($name) < 2 || mb_strlen($name) > 100 => 'val.name',
            !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190 => 'val.email',
            $phone !== '' && !preg_match('/^\+?\d{9,15}$/', $phone) => 'val.phone',
            Auth::passwordIssue($pw) !== null => Auth::passwordIssue($pw),
            $pw !== (string) ($r->post['password_confirm'] ?? '') => 'val.password_match',
            empty($r->post['terms']) => 'val.terms',
            default => null,
        };
        if ($err) {
            $this->back($r, '/register', $err);
        }
        if (DB::one('SELECT id FROM users WHERE email = ?', [$email])) {
            $this->back($r, '/register', 'val.email_taken');
        }
        $token = bin2hex(random_bytes(32));
        $id = DB::insert('users', [
            'name' => $name, 'email' => $email, 'phone' => $phone ?: null, 'password_hash' => Auth::hashPassword($pw),
            'role' => 'customer', 'lang' => I18n::lang(), 'verify_token_hash' => hash('sha256', $token), 'created_at' => now(),
        ]);
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$id]);
        Mailer::toUser($user, 'mail.verify.subject', 'verify', ['link' => abs_url('verify/' . $token)]);
        Audit::log('register', 'user', $id, [], $id);
        Auth::login($user, $r->ip());
        flash('success', t('auth.registered'));
        return $this->afterLogin($user);
    }

    public function verify(Request $r): string
    {
        $token = (string) ($r->params['token'] ?? '');
        $u = DB::one('SELECT id FROM users WHERE verify_token_hash = ? AND email_verified_at IS NULL', [hash('sha256', $token)]);
        if ($u) {
            DB::update('users', ['email_verified_at' => now(), 'verify_token_hash' => null], 'id = ?', [$u['id']]);
            flash('success', t('auth.verified'));
        } else {
            flash('error', t('auth.verify_invalid'));
        }
        redirect(Auth::check() ? '/account' : '/login');
    }

    public function resendVerification(Request $r): string
    {
        $user = $this->user();
        if (!$user['email_verified_at'] && RateLimit::hit('resend:' . $user['id'], 3, 3600)) {
            $token = bin2hex(random_bytes(32));
            DB::update('users', ['verify_token_hash' => hash('sha256', $token)], 'id = ?', [$user['id']]);
            Mailer::toUser($user, 'mail.verify.subject', 'verify', ['link' => abs_url('verify/' . $token)]);
            flash('success', t('auth.verify_sent'));
        }
        redirect('/account');
    }

    public function logout(Request $r): string
    {
        Audit::log('logout', 'user', Auth::id());
        Auth::logout();
        redirect('/');
    }

    public function forgotForm(Request $r): string
    {
        return $this->render('auth/forgot', ['title' => t('auth.forgot')]);
    }

    public function forgot(Request $r): string
    {
        $email = strtolower($r->str('email'));
        if (RateLimit::hit('forgot:' . $r->ip(), 5, 3600)) {
            $user = DB::one("SELECT * FROM users WHERE email = ? AND status = 'active'", [$email]);
            if ($user) {
                $token = bin2hex(random_bytes(32));
                DB::insert('password_resets', [
                    'user_id' => $user['id'], 'token_hash' => hash('sha256', $token),
                    'expires_at' => date('Y-m-d H:i:s', time() + 3600), 'created_at' => now(),
                ]);
                Mailer::toUser($user, 'mail.reset.subject', 'reset', ['link' => abs_url('reset/' . $token)]);
            }
        }
        // Same answer whether or not the e-mail exists (prevents account enumeration).
        flash('success', t('auth.reset_sent'));
        redirect('/login');
    }

    public function resetForm(Request $r): string
    {
        $row = $this->resetRow((string) $r->params['token']);
        if (!$row) {
            flash('error', t('auth.reset_invalid'));
            redirect('/forgot');
        }
        return $this->render('auth/reset', ['token' => $r->params['token'], 'title' => t('auth.reset')]);
    }

    private function resetRow(string $token): ?array
    {
        return DB::one('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', [hash('sha256', $token), now()]);
    }

    public function reset(Request $r): string
    {
        $token = (string) $r->params['token'];
        $row = $this->resetRow($token);
        if (!$row) {
            flash('error', t('auth.reset_invalid'));
            redirect('/forgot');
        }
        $pw = (string) ($r->post['password'] ?? '');
        if ($e = Auth::passwordIssue($pw)) {
            $this->back($r, '/reset/' . $token, $e);
        }
        if ($pw !== (string) ($r->post['password_confirm'] ?? '')) {
            $this->back($r, '/reset/' . $token, 'val.password_match');
        }
        DB::tx(function () use ($row, $pw) {
            DB::update('users', ['password_hash' => Auth::hashPassword($pw)], 'id = ?', [$row['user_id']]);
            DB::update('password_resets', ['used_at' => now()], 'user_id = ?', [$row['user_id']]);
        });
        Audit::log('password.reset', 'user', (int) $row['user_id'], [], (int) $row['user_id']);
        flash('success', t('auth.reset_done'));
        redirect('/login');
    }
}
