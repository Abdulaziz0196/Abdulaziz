<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\DB;
use App\Services\Smm\ProviderFactory;

/**
 * Declarative definitions for simple admin CRUD screens.
 * Field types: text, email, number, textarea, select, checkbox, lang, lang_textarea,
 *              secret (encrypted, blank = keep), password (hashed, blank = keep), datetime, perms
 */
final class Resources
{
    public const PERMISSIONS = [
        'dashboard', 'users', 'users.view', 'users.balance', 'orders', 'refunds', 'services', 'categories', 'providers',
        'hosting', 'servers', 'domains', 'payments', 'transactions', 'coupons', 'discounts', 'tickets',
        'notifications', 'languages', 'settings', 'admins', 'logs',
    ];

    private static ?array $cache = null;

    public static function get(string $name): ?array
    {
        return self::all()[$name] ?? null;
    }

    private static function opts(string $sql): \Closure
    {
        return static function () use ($sql): array {
            $out = [];
            foreach (DB::all($sql) as $r) {
                $out[(string) $r['id']] = tr($r['label']);
            }
            return $out;
        };
    }

    public static function all(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }
        $platforms = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram', 'other' => 'Other'];
        $bool = static fn ($v) => $v ? '<span class="badge badge-success">' . e(__('common.yes')) . '</span>' : '<span class="badge badge-muted">' . e(__('common.no')) . '</span>';
        $ml = static fn ($v) => e(tr($v));
        $m = static fn ($v) => money($v);

        return self::$cache = [
            'categories' => [
                'table' => 'categories', 'perm' => 'categories', 'title' => 'admin.nav.categories', 'icon' => 'layers',
                'order' => 'sort_order, id', 'search' => ['slug', 'name'], 'filters' => ['platform'],
                'list' => ['id' => '#', 'name' => ['fields.name', $ml], 'platform' => ['fields.platform', fn ($v) => e($platforms[$v] ?? $v)], 'sort_order' => 'fields.sort_order', 'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'platform' => ['type' => 'select', 'options' => $platforms, 'rules' => 'required'],
                    'slug' => ['type' => 'text', 'rules' => 'required|slug|max:120'],
                    'name' => ['type' => 'lang', 'rules' => 'required'],
                    'description' => ['type' => 'lang_textarea'],
                    'sort_order' => ['type' => 'number', 'rules' => 'integer', 'default' => 0],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'services' => [
                'table' => 'services', 'perm' => 'services', 'title' => 'admin.nav.services', 'icon' => 'zap',
                'order' => 'category_id, sort_order, id', 'search' => ['name', 'provider_service_id'], 'filters' => ['category_id', 'provider_id'],
                'list' => [
                    'id' => '#', 'name' => ['fields.name', static function ($v, $row) {
                        $pl = (string) DB::value('SELECT platform FROM categories WHERE id = ?', [$row['category_id']]);
                        return '<span class="row" style="gap:10px;min-width:0"><span class="icon-box sm ' . e($pl) . '">' . platform_icon($pl) . '</span><span class="truncate">' . e(tr($v)) . '</span></span>';
                    }],
                    'category_id' => ['fields.category', fn ($v) => e(tr(DB::value('SELECT name FROM categories WHERE id = ?', [$v])))],
                    'rate_per_1000' => ['fields.rate_per_1000', $m],
                    'provider_id' => ['fields.provider', fn ($v, $row) => $v ? e((string) DB::value('SELECT name FROM providers WHERE id = ?', [$v])) . ' #' . e($row['provider_service_id']) : '<span class="badge badge-warning">' . e(__('admin.manual')) . '</span>'],
                    'is_active' => ['fields.is_active', $bool],
                ],
                'fields' => [
                    'category_id' => ['type' => 'select', 'options' => self::opts('SELECT id, name AS label FROM categories ORDER BY sort_order'), 'rules' => 'required|integer'],
                    'name' => ['type' => 'lang', 'rules' => 'required'],
                    'description' => ['type' => 'lang_textarea'],
                    'rate_per_1000' => ['type' => 'number', 'step' => '0.0001', 'rules' => 'required|numeric|min:0'],
                    'min_qty' => ['type' => 'number', 'rules' => 'required|integer|min:1', 'default' => 10],
                    'max_qty' => ['type' => 'number', 'rules' => 'required|integer|min:1', 'default' => 10000],
                    'link_type' => ['type' => 'select', 'options' => ['any' => 'Any', 'profile' => 'Profile', 'post' => 'Post', 'video' => 'Video', 'channel' => 'Channel'], 'rules' => 'required'],
                    'provider_id' => ['type' => 'select', 'options' => self::opts('SELECT id, name AS label FROM providers ORDER BY name'), 'empty' => 'admin.manual_processing', 'nullable' => true],
                    'provider_service_id' => ['type' => 'text', 'rules' => 'max:60', 'nullable' => true, 'help' => 'admin.help.provider_service_id'],
                    'provider_rate' => ['type' => 'number', 'step' => '0.0001', 'rules' => 'numeric', 'nullable' => true],
                    'avg_time' => ['type' => 'text', 'rules' => 'max:60', 'nullable' => true],
                    'refill' => ['type' => 'checkbox'],
                    'cancel' => ['type' => 'checkbox'],
                    'sort_order' => ['type' => 'number', 'rules' => 'integer', 'default' => 0],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'providers' => [
                'table' => 'providers', 'perm' => 'providers', 'title' => 'admin.nav.providers', 'icon' => 'link',
                'order' => 'id', 'search' => ['name', 'api_url'],
                'list' => [
                    'id' => '#', 'name' => 'fields.name', 'api_url' => 'fields.api_url',
                    'balance' => ['fields.balance', fn ($v, $r) => $v === null ? '—' : e(number_format((float) $v, 2) . ' ' . $r['currency'])],
                    'api_key' => ['fields.api_key', fn ($v) => $v ? '<span class="badge badge-success">' . e(__('admin.configured')) . '</span>' : '<span class="badge badge-danger">' . e(__('admin.requires_config')) . '</span>'],
                    'is_active' => ['fields.is_active', $bool],
                ],
                'row_actions' => [
                    ['label' => 'admin.check_balance', 'icon' => 'refresh', 'post' => '/providers/{id}/check'],
                    ['label' => 'admin.import_services', 'icon' => 'download', 'href' => '/providers/{id}/import'],
                ],
                'fields' => [
                    'name' => ['type' => 'text', 'rules' => 'required|max:120'],
                    'driver' => ['type' => 'select', 'options' => ProviderFactory::DRIVERS, 'rules' => 'required'],
                    'api_url' => ['type' => 'text', 'rules' => 'required|url|max:255', 'placeholder' => 'https://provider.com/api/v2'],
                    'api_key' => ['type' => 'secret', 'help' => 'admin.help.secret'],
                    'rate_multiplier' => ['type' => 'number', 'step' => '0.0001', 'rules' => 'required|numeric|min:0', 'default' => 1, 'help' => 'admin.help.rate_multiplier'],
                    'notes' => ['type' => 'textarea', 'nullable' => true],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'plans' => [
                'table' => 'hosting_plans', 'perm' => 'hosting', 'title' => 'admin.nav.plans', 'icon' => 'server',
                'order' => 'type, sort_order', 'search' => ['slug', 'name'], 'filters' => ['type'],
                'list' => ['id' => '#', 'name' => ['fields.name', $ml], 'type' => ['fields.type', fn ($v) => strtoupper(e($v))], 'disk_gb' => ['fields.disk_gb', fn ($v) => (int) $v . ' GB'], 'price_monthly' => ['fields.price_monthly', $m], 'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'type' => ['type' => 'select', 'options' => ['shared' => 'PHP Shared Hosting', 'vps' => 'VPS', 'vds' => 'VDS'], 'rules' => 'required'],
                    'slug' => ['type' => 'text', 'rules' => 'required|slug|max:120'],
                    'name' => ['type' => 'lang', 'rules' => 'required'],
                    'description' => ['type' => 'lang_textarea'],
                    'disk_gb' => ['type' => 'number', 'rules' => 'required|integer|min:1'],
                    'bandwidth_gb' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 0, 'help' => 'admin.help.zero_unlimited'],
                    'ram_mb' => ['type' => 'number', 'rules' => 'integer|min:0', 'nullable' => true],
                    'cpu_cores' => ['type' => 'number', 'rules' => 'integer|min:0', 'nullable' => true],
                    'php_versions' => ['type' => 'text', 'rules' => 'max:120', 'nullable' => true, 'placeholder' => '8.1, 8.2, 8.3'],
                    'mysql_databases' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 1, 'help' => 'admin.help.zero_unlimited'],
                    'websites' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 1, 'help' => 'admin.help.zero_unlimited'],
                    'email_accounts' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 0],
                    'ssl_included' => ['type' => 'checkbox', 'default' => 1],
                    'os_options' => ['type' => 'text', 'rules' => 'max:255', 'nullable' => true, 'help' => 'admin.help.os_options'],
                    'price_monthly' => ['type' => 'number', 'step' => '0.01', 'rules' => 'required|numeric|min:0'],
                    'price_quarterly' => ['type' => 'number', 'step' => '0.01', 'rules' => 'numeric|min:0', 'nullable' => true],
                    'price_semiannual' => ['type' => 'number', 'step' => '0.01', 'rules' => 'numeric|min:0', 'nullable' => true],
                    'price_annual' => ['type' => 'number', 'step' => '0.01', 'rules' => 'numeric|min:0', 'nullable' => true],
                    'server_id' => ['type' => 'select', 'options' => self::opts('SELECT id, name AS label FROM servers ORDER BY name'), 'empty' => 'admin.none', 'nullable' => true],
                    'provision_package' => ['type' => 'text', 'rules' => 'max:120', 'nullable' => true, 'help' => 'admin.help.package'],
                    'is_featured' => ['type' => 'checkbox'],
                    'sort_order' => ['type' => 'number', 'rules' => 'integer', 'default' => 0],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'servers' => [
                'table' => 'servers', 'perm' => 'servers', 'title' => 'admin.nav.servers', 'icon' => 'database',
                'order' => 'id', 'search' => ['name', 'hostname', 'ip_address'],
                'list' => ['id' => '#', 'name' => 'fields.name', 'hostname' => 'fields.hostname', 'driver' => ['fields.driver', fn ($v) => strtoupper(e($v))],
                    'accounts' => ['admin.accounts', static function ($v, $r) {
                        $n = (int) DB::value("SELECT COUNT(*) FROM hosting_accounts WHERE server_id = ? AND status IN ('active','suspended')", [$r['id']]);
                        $max = (int) $r['max_accounts'];
                        $pct = $max > 0 ? min(100, (int) round($n / $max * 100)) : 0;
                        $cls = $pct >= 90 ? 'full' : ($pct >= 70 ? 'warn' : '');
                        return '<span class="row" style="gap:8px"><span class="usage ' . $cls . '" style="width:90px"><span style="width:' . ($max > 0 ? $pct : 4) . '%"></span></span><span class="tiny">' . $n . ($max ? ' / ' . $max : '') . '</span></span>';
                    }],
                    'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'name' => ['type' => 'text', 'rules' => 'required|max:120'],
                    'driver' => ['type' => 'select', 'options' => ['manual' => 'Manual (staff provisioning)', 'whm' => 'cPanel / WHM API'], 'rules' => 'required'],
                    'hostname' => ['type' => 'text', 'rules' => 'required|max:190'],
                    'ip_address' => ['type' => 'text', 'rules' => 'max:45', 'nullable' => true],
                    'port' => ['type' => 'number', 'rules' => 'integer', 'nullable' => true, 'placeholder' => '2087'],
                    'api_username' => ['type' => 'text', 'rules' => 'max:120', 'nullable' => true],
                    'api_token' => ['type' => 'secret', 'help' => 'admin.help.secret'],
                    'nameserver1' => ['type' => 'text', 'rules' => 'max:190', 'nullable' => true],
                    'nameserver2' => ['type' => 'text', 'rules' => 'max:190', 'nullable' => true],
                    'max_accounts' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 0, 'help' => 'admin.help.zero_unlimited'],
                    'location' => ['type' => 'text', 'rules' => 'max:120', 'nullable' => true],
                    'notes' => ['type' => 'textarea', 'nullable' => true],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'tlds' => [
                'table' => 'domain_tlds', 'perm' => 'domains', 'title' => 'admin.nav.tlds', 'icon' => 'globe',
                'order' => 'sort_order, id', 'search' => ['tld'],
                'list' => ['id' => '#', 'tld' => ['fields.tld', fn ($v) => '.' . e($v)], 'register_price' => ['fields.register_price', $m], 'renew_price' => ['fields.renew_price', $m], 'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'tld' => ['type' => 'text', 'rules' => 'required|max:30', 'placeholder' => 'uz'],
                    'register_price' => ['type' => 'number', 'step' => '0.01', 'rules' => 'required|numeric|min:0'],
                    'renew_price' => ['type' => 'number', 'step' => '0.01', 'rules' => 'required|numeric|min:0'],
                    'transfer_price' => ['type' => 'number', 'step' => '0.01', 'rules' => 'numeric|min:0', 'nullable' => true],
                    'whois_server' => ['type' => 'text', 'rules' => 'max:120', 'nullable' => true],
                    'is_featured' => ['type' => 'checkbox'],
                    'sort_order' => ['type' => 'number', 'rules' => 'integer', 'default' => 0],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'coupons' => [
                'table' => 'coupons', 'perm' => 'coupons', 'title' => 'admin.nav.coupons', 'icon' => 'gift',
                'order' => 'id DESC', 'search' => ['code'],
                'list' => ['id' => '#', 'code' => 'fields.code', 'value' => ['fields.value', fn ($v, $r) => $r['type'] === 'percent' ? (float) $v . '%' : money($v)], 'applies_to' => 'fields.applies_to', 'used_count' => ['fields.used_count', fn ($v, $r) => (int) $v . ($r['max_uses'] ? ' / ' . (int) $r['max_uses'] : '')], 'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'code' => ['type' => 'text', 'rules' => 'required|alpha_dash|max:40', 'transform' => 'upper'],
                    'type' => ['type' => 'select', 'options' => ['percent' => '%', 'fixed' => 'Fixed amount'], 'rules' => 'required'],
                    'value' => ['type' => 'number', 'step' => '0.01', 'rules' => 'required|numeric|min:0'],
                    'applies_to' => ['type' => 'select', 'options' => ['all' => 'All', 'smm' => 'SMM', 'hosting' => 'Hosting / VPS', 'domain' => 'Domains'], 'rules' => 'required'],
                    'min_amount' => ['type' => 'number', 'step' => '0.01', 'rules' => 'numeric|min:0', 'default' => 0],
                    'max_uses' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 0, 'help' => 'admin.help.zero_unlimited'],
                    'per_user_limit' => ['type' => 'number', 'rules' => 'integer|min:0', 'default' => 1, 'help' => 'admin.help.zero_unlimited'],
                    'starts_at' => ['type' => 'datetime', 'nullable' => true],
                    'expires_at' => ['type' => 'datetime', 'nullable' => true],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'discounts' => [
                'table' => 'discount_rules', 'perm' => 'discounts', 'title' => 'admin.nav.discounts', 'icon' => 'percent',
                'order' => 'id DESC', 'search' => ['name'],
                'list' => ['id' => '#', 'name' => 'fields.name', 'scope' => 'fields.scope', 'percent' => ['fields.percent', fn ($v) => (float) $v . '%'], 'min_amount' => ['fields.min_amount', $m], 'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'name' => ['type' => 'text', 'rules' => 'required|max:120'],
                    'scope' => ['type' => 'select', 'options' => ['all' => 'All', 'smm' => 'SMM', 'hosting' => 'Hosting / VPS', 'domain' => 'Domains'], 'rules' => 'required'],
                    'category_id' => ['type' => 'select', 'options' => self::opts('SELECT id, name AS label FROM categories ORDER BY sort_order'), 'empty' => 'admin.all_categories', 'nullable' => true],
                    'min_amount' => ['type' => 'number', 'step' => '0.01', 'rules' => 'numeric|min:0', 'default' => 0],
                    'percent' => ['type' => 'number', 'step' => '0.01', 'rules' => 'required|numeric|min:0|max:90'],
                    'starts_at' => ['type' => 'datetime', 'nullable' => true],
                    'ends_at' => ['type' => 'datetime', 'nullable' => true],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'admins' => [
                'table' => 'admins', 'perm' => 'admins', 'title' => 'admin.nav.admins', 'icon' => 'shield',
                'order' => 'id', 'search' => ['name', 'email'],
                'list' => ['id' => '#', 'name' => 'fields.name', 'email' => 'fields.email', 'role_id' => ['fields.role', fn ($v) => e((string) DB::value('SELECT name FROM roles WHERE id = ?', [$v]))], 'last_login_at' => ['fields.last_login_at', fn ($v) => fmt_date($v)], 'is_active' => ['fields.is_active', $bool]],
                'fields' => [
                    'name' => ['type' => 'text', 'rules' => 'required|max:120'],
                    'email' => ['type' => 'email', 'rules' => 'required|email', 'transform' => 'lower'],
                    'role_id' => ['type' => 'select', 'options' => self::opts('SELECT id, name AS label FROM roles ORDER BY id'), 'rules' => 'required|integer'],
                    'password_hash' => ['type' => 'password', 'label' => 'fields.password', 'help' => 'admin.help.password'],
                    'is_active' => ['type' => 'checkbox', 'default' => 1],
                ],
            ],
            'roles' => [
                'table' => 'roles', 'perm' => 'admins', 'title' => 'admin.nav.roles', 'icon' => 'key',
                'order' => 'id', 'search' => ['name'],
                'list' => ['id' => '#', 'name' => 'fields.name', 'slug' => 'fields.slug', 'permissions' => ['fields.permissions', fn ($v) => e(implode(', ', json_decode((string) $v, true) ?: []))]],
                'fields' => [
                    'name' => ['type' => 'text', 'rules' => 'required|max:100'],
                    'slug' => ['type' => 'text', 'rules' => 'required|slug|max:50'],
                    'permissions' => ['type' => 'perms'],
                ],
            ],
        ];
    }
}
