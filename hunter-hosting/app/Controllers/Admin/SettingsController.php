<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{Audit, DB, Mailer, Request, Setting};
use Hunter\Integrations\Payments\{ClickGateway, PaymeGateway};

final class SettingsController extends AdminBase
{
    /** group => [key => [type, label-key]]; type: text|secret|bool|select:a,b|textarea */
    public static function groups(): array
    {
        return [
            'general' => [
                'site_name' => ['text'], 'support_phone' => ['text'], 'support_email' => ['text'], 'support_telegram' => ['text'],
                'ns1' => ['text'], 'ns2' => ['text'], 'period_discounts' => ['text'], 'address' => ['text'],
            ],
            'payments' => [
                'click_service_id' => ['text'], 'click_merchant_id' => ['text'], 'click_secret_key' => ['secret'],
                'payme_merchant_id' => ['text'], 'payme_key' => ['secret'], 'payme_test' => ['bool'],
                'uzcard_number' => ['text'], 'uzcard_holder' => ['text'], 'usdt_wallet' => ['text'], 'usdt_network' => ['text'], 'usdt_rate' => ['text'],
            ],
            'mail' => [
                'mail_from_email' => ['text'], 'mail_from_name' => ['text'], 'smtp_host' => ['text'], 'smtp_port' => ['text'],
                'smtp_encryption' => ['select:tls,ssl,none'], 'smtp_user' => ['text'], 'smtp_pass' => ['secret'],
            ],
            'registrar' => [
                'namecheap_api_user' => ['text'], 'namecheap_username' => ['text'], 'namecheap_api_key' => ['secret'],
                'namecheap_client_ip' => ['text'], 'namecheap_sandbox' => ['bool'],
                'registrant_address' => ['text'], 'registrant_city' => ['text'], 'registrant_state' => ['text'], 'registrant_zip' => ['text'], 'registrant_country' => ['text'],
            ],
            'billing' => [
                'invoice_days_before' => ['text'], 'suspend_after_days' => ['text'], 'terminate_after_days' => ['text'],
            ],
        ];
    }

    public function redirect(Request $r): string
    {
        redirect('/admin/settings/general');
    }

    public function index(Request $r): string
    {
        $group = $r->params['group'] ?? 'general';
        $groups = self::groups();
        if (!isset($groups[$group])) {
            return $this->notFound();
        }
        $values = [];
        foreach ($groups[$group] as $k => [$type]) {
            $values[$k] = $type === 'secret' ? '' : Setting::get($k);
        }
        $secretSet = [];
        foreach ($groups[$group] as $k => [$type]) {
            if ($type === 'secret') {
                $secretSet[$k] = Setting::has($k);
            }
        }
        $status = [
            'click' => ClickGateway::configured(), 'payme' => PaymeGateway::configured(),
            'uzcard' => Setting::has('uzcard_number'), 'usdt' => Setting::has('usdt_wallet'),
            'smtp' => Setting::has('smtp_host'), 'namecheap' => Setting::has('namecheap_api_key'),
        ];
        return $this->renderWithOld('admin/settings', [
            'group' => $group, 'groups' => $groups, 'fields' => $groups[$group], 'values' => $values, 'secretSet' => $secretSet, 'status' => $status,
            'title' => t('admin.settings'),
        ], 'admin');
    }

    public function save(Request $r): string
    {
        $group = $r->params['group'] ?? 'general';
        $groups = self::groups();
        if (!isset($groups[$group])) {
            return $this->notFound();
        }
        $self = '/admin/settings/' . $group;
        foreach ($groups[$group] as $k => [$type]) {
            $v = $r->post[$k] ?? '';
            $v = is_scalar($v) ? trim((string) $v) : '';
            if ($type === 'bool') {
                Setting::set($k, empty($r->post[$k]) ? '0' : '1');
            } elseif ($type === 'secret') {
                if ($v === '-') {
                    Setting::set($k, '', true);
                } elseif ($v !== '') {
                    Setting::set($k, $v, true);
                }
            } elseif (str_starts_with($type, 'select:')) {
                if (in_array($v, explode(',', substr($type, 7)), true)) {
                    Setting::set($k, $v);
                }
            } else {
                if ($k === 'period_discounts' && $v !== '') {
                    $map = [];
                    foreach (explode(',', $v) as $pair) {
                        [$m, $d] = array_pad(explode(':', trim($pair)), 2, '');
                        if (!ctype_digit($m) || !ctype_digit($d) || (int) $m < 1 || (int) $d > 90) {
                            $this->back($r, $self, 'admin.invalid_field', ['f' => t('s.period_discounts')]);
                        }
                        $map[(int) $m] = (int) $d;
                    }
                    Setting::set($k, json_encode($map));
                    continue;
                }
                if (in_array($k, ['usdt_rate', 'invoice_days_before', 'suspend_after_days', 'terminate_after_days', 'smtp_port'], true) && $v !== '' && !ctype_digit($v) && !is_numeric($v)) {
                    $this->back($r, $self, 'admin.invalid_field', ['f' => t('s.' . $k)]);
                }
                Setting::set($k, mb_substr($v, 0, 500));
            }
        }
        Audit::log('admin.settings.' . $group, 'settings');
        if ($group === 'mail' && !empty($r->post['send_test'])) {
            $ok = Mailer::send(\Hunter\Core\Auth::user()['email'], 'Hunter Hosting test', '<p>SMTP test OK ✔</p>');
            flash($ok ? 'success' : 'error', $ok ? t('admin.mail_test_ok') : t('admin.mail_test_fail'));
            redirect($self);
        }
        flash('success', t('common.saved'));
        redirect($self);
    }

    public function logs(Request $r): string
    {
        $p = $this->paginate('SELECT a.*, u.email FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC', [], $r, 50);
        return $this->admin('logs', $p + ['title' => t('admin.logs')]);
    }
}
