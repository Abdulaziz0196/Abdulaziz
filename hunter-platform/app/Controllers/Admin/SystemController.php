<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\AdminAuth;
use App\Core\DB;
use App\Core\Lang;
use App\Core\Mailer;
use App\Core\Request;
use App\Core\Settings;
use App\Services\Payment\PaymentService;

final class SystemController extends AdminController
{
    public const SETTINGS = [
        'general' => [
            'site_name' => 'text', 'site_tagline' => 'lang', 'default_lang' => ['select', ['uz' => "O'zbekcha", 'ru' => 'Русский', 'en' => 'English']],
            'currency' => 'text', 'currency_symbol' => 'text', 'support_email' => 'text', 'support_phone' => 'text', 'support_telegram' => 'text',
            'address' => 'lang', 'registration_enabled' => 'bool', 'maintenance_mode' => 'bool',
            'min_deposit' => 'number', 'max_deposit' => 'number', 'refund_window_days' => 'number',
            'nameserver1' => 'text', 'nameserver2' => 'text',
        ],
        'payments' => [
            'gateway_click_enabled' => 'bool', 'click_service_id' => 'text', 'click_merchant_id' => 'text', 'click_merchant_user_id' => 'text', 'click_secret_key' => 'secret',
            'gateway_payme_enabled' => 'bool', 'payme_merchant_id' => 'text', 'payme_key' => 'secret', 'payme_account_field' => 'text', 'payme_test_mode' => 'bool',
            'gateway_uzcard_enabled' => 'bool', 'uzcard_card_number' => 'text', 'uzcard_card_holder' => 'text',
            'gateway_usdt_enabled' => 'bool', 'usdt_trc20_address' => 'text', 'usdt_rate' => 'number', 'trongrid_api_key' => 'secret',
        ],
        'mail' => [
            'mail_from' => 'text', 'mail_from_name' => 'text', 'smtp_host' => 'text', 'smtp_port' => 'number', 'smtp_secure' => ['select', ['tls' => 'STARTTLS', 'ssl' => 'SSL', 'none' => 'None']], 'smtp_user' => 'text', 'smtp_pass' => 'secret',
        ],
    ];

    public function settings(): void
    {
        $tab = array_key_exists(Request::str('tab'), self::SETTINGS) ? Request::str('tab') : 'general';
        $gateways = [];
        foreach (PaymentService::gateways() as $code => $g) {
            $gateways[$code] = ['name' => $g->name(), 'missing' => $g->missingConfig(), 'enabled' => PaymentService::isEnabled($code)];
        }
        $this->render('admin/settings', ['tab' => $tab, 'fields' => self::SETTINGS[$tab], 'gateways' => $gateways]);
    }

    public function saveSettings(): void
    {
        $tab = array_key_exists(Request::str('tab'), self::SETTINGS) ? Request::str('tab') : 'general';
        foreach (self::SETTINGS[$tab] as $key => $type) {
            $type = is_array($type) ? $type[0] : $type;
            switch ($type) {
                case 'bool':
                    Settings::set($key, Request::bool($key) ? '1' : '0');
                    break;
                case 'secret':
                    $v = (string) ($_POST[$key] ?? '');
                    if ($v !== '') {
                        Settings::setSecret($key, $v);
                    } elseif (Request::bool($key . '_clear')) {
                        Settings::set($key, '');
                    }
                    break;
                case 'lang':
                    Settings::set($key, lang_input($key));
                    break;
                case 'number':
                    Settings::set($key, (string) Request::float($key));
                    break;
                default:
                    Settings::set($key, mb_substr(strip_tags(Request::str($key)), 0, 500));
            }
        }
        ActivityLog::log('admin.settings.saved', 'settings', null, ['tab' => $tab]);
        if ($tab === 'mail' && Request::bool('send_test')) {
            $ok = Mailer::send((string) AdminAuth::admin()['email'], 'Hunter SMTP test', '<p>SMTP works.</p>');
            flash($ok ? 'success' : 'error', __($ok ? 'admin.mail_ok' : 'admin.mail_failed'));
        }
        flash('success', __('admin.saved'));
        redirect(admin_url('/settings', ['tab' => $tab]));
    }

    public function languages(): void
    {
        $lang = in_array(Request::str('lang'), config('app.locales'), true) ? Request::str('lang') : 'uz';
        $base = Lang::loadFile('en');
        $file = Lang::loadFile($lang);
        $overrides = array_column(DB::all('SELECT t_key, t_value FROM translations WHERE lang = ?', [$lang]), 't_value', 't_key');
        $q = Request::str('q');
        $group = Request::str('group');
        $groups = array_values(array_unique(array_map(static fn ($k) => explode('.', $k)[0], array_keys($base))));
        $rows = [];
        foreach ($base as $k => $en) {
            if ($group !== '' && !str_starts_with($k, $group . '.')) {
                continue;
            }
            $cur = $overrides[$k] ?? $file[$k] ?? '';
            if ($q !== '' && stripos($k . ' ' . $en . ' ' . $cur, $q) === false) {
                continue;
            }
            $rows[] = ['key' => $k, 'en' => $en, 'value' => $cur, 'overridden' => isset($overrides[$k]), 'missing' => !isset($file[$k])];
        }
        $missing = count(array_diff_key($base, $file));
        $this->render('admin/languages', ['lang' => $lang, 'rows' => array_slice($rows, 0, 300), 'total' => count($rows), 'groups' => $groups, 'group' => $group, 'missing' => $missing]);
    }

    public function saveLanguages(): void
    {
        $lang = in_array(Request::str('lang'), config('app.locales'), true) ? Request::str('lang') : 'uz';
        $file = Lang::loadFile($lang);
        $n = 0;
        foreach ((array) ($_POST['t'] ?? []) as $key => $value) {
            $key = (string) $key;
            if (!preg_match('/^[a-z0-9_.]{1,150}$/', $key)) {
                continue;
            }
            $value = trim((string) $value);
            if ($value === '' || $value === ($file[$key] ?? null)) {
                DB::delete('translations', 'lang = ? AND t_key = ?', [$lang, $key]);
            } else {
                DB::query('INSERT INTO translations (lang, t_key, t_value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE t_value = VALUES(t_value)', [$lang, $key, mb_substr($value, 0, 5000)]);
                $n++;
            }
        }
        ActivityLog::log('admin.languages.saved', 'translations', null, ['lang' => $lang, 'overrides' => $n]);
        flash('success', __('admin.saved'));
        back();
    }

    public function notifications(): void
    {
        $p = DB::paginate('SELECT n.*, u.email FROM notifications n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.id DESC', [], 25);
        $this->render('admin/notifications', ['p' => $p]);
    }

    public function sendNotification(): void
    {
        $d = $this->validate(['title' => 'required|max:190', 'body' => 'required|max:5000', 'target' => 'required|in:all,user', 'type' => 'required|in:info,success,warning,danger']);
        $link = Request::str('link');
        $link = $link !== '' && str_starts_with($link, '/') && !str_starts_with($link, '//') ? mb_substr($link, 0, 250) : null;
        $userId = null;
        if ($d['target'] === 'user') {
            $userId = (int) DB::value('SELECT id FROM users WHERE email = ? OR id = ?', [Request::str('user'), Request::int('user')]);
            if (!$userId) {
                $this->fail(__('admin.user_not_found'));
            }
        }
        DB::insert('notifications', ['user_id' => $userId, 'type' => $d['type'], 'title' => strip_tags($d['title']), 'body' => strip_tags($d['body']), 'link' => $link]);
        if ($userId && Request::bool('email')) {
            $u = DB::row('SELECT * FROM users WHERE id = ?', [$userId]);
            Mailer::sendTemplate($u['email'], $u['lang'], 'notification', ['name' => $u['name'], 'title' => $d['title'], 'body' => $d['body'], 'link' => $link ? url($link) : null]);
        }
        ActivityLog::log('admin.notification.sent', 'notification', null, ['target' => $d['target'], 'user' => $userId]);
        flash('success', __('admin.notification_sent'));
        $this->go('/notifications');
    }

    public function logs(): void
    {
        $where = ['1=1'];
        $params = [];
        if (in_array($a = Request::str('actor'), ['user', 'admin', 'system', 'guest'], true)) {
            $where[] = 'l.actor_type = ?';
            $params[] = $a;
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(l.action LIKE ? OR l.ip = ? OR l.details LIKE ?)';
            array_push($params, "%$q%", $q, "%$q%");
        }
        $p = DB::paginate('SELECT l.* FROM activity_logs l WHERE ' . implode(' AND ', $where) . ' ORDER BY l.id DESC', $params, 40);
        $this->render('admin/logs', ['p' => $p]);
    }
}
