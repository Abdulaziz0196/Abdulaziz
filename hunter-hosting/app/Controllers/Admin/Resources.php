<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

/** Declarative definitions for the generic admin CRUD screens. */
final class Resources
{
    public static function all(): array
    {
        $bool = ['type' => 'bool'];
        return [
            'plans' => [
                'table' => 'plans', 'title' => 'admin.plans', 'icon' => 'tag', 'order' => 'type, sort_order, id',
                'list' => ['name', 'type', 'price_month', 'is_active'],
                'fields' => [
                    'type' => ['type' => 'select', 'options' => ['hosting' => 'type.hosting', 'vps' => 'type.vps', 'dedicated' => 'type.dedicated', 'ssl' => 'type.ssl', 'email' => 'type.email'], 'required' => true],
                    'slug' => ['type' => 'text', 'required' => true, 'pattern' => '/^[a-z0-9-]{2,60}$/'],
                    'name' => ['type' => 'text', 'required' => true, 'max' => 100],
                    'desc_uz' => ['type' => 'text', 'max' => 255], 'desc_ru' => ['type' => 'text', 'max' => 255], 'desc_en' => ['type' => 'text', 'max' => 255],
                    'disk_gb' => ['type' => 'int'], 'disk_type' => ['type' => 'select', 'options' => ['SSD' => 'SSD', 'NVMe' => 'NVMe', 'HDD' => 'HDD']],
                    'sites' => ['type' => 'int', 'help' => 'help.unlimited'], 'dbs' => ['type' => 'int', 'help' => 'help.unlimited'], 'mailboxes' => ['type' => 'int', 'help' => 'help.unlimited'],
                    'cpu' => ['type' => 'int'], 'ram_mb' => ['type' => 'int'], 'bandwidth_gb' => ['type' => 'int', 'help' => 'help.unlimited0'],
                    'price_month' => ['type' => 'decimal', 'required' => true, 'help' => 'help.price_month'], 'setup_fee' => ['type' => 'decimal'],
                    'free_domain' => $bool, 'free_ssl' => $bool, 'daily_backup' => $bool, 'is_popular' => $bool, 'is_active' => $bool, 'yearly_only' => $bool,
                    'panel_package' => ['type' => 'text', 'max' => 100, 'help' => 'help.panel_package'],
                    'node_id' => ['type' => 'node', 'help' => 'help.node_id'],
                    'sort_order' => ['type' => 'int'],
                ],
                'defaults' => ['is_active' => 1, 'free_ssl' => 1, 'daily_backup' => 1, 'sites' => 1, 'dbs' => 1, 'mailboxes' => 1, 'disk_type' => 'SSD', 'type' => 'hosting'],
            ],
            'tlds' => [
                'table' => 'tlds', 'title' => 'admin.tlds', 'icon' => 'globe', 'order' => 'sort_order, tld',
                'list' => ['tld', 'price_1y', 'renew_price', 'registrar', 'is_active'],
                'fields' => [
                    'tld' => ['type' => 'text', 'required' => true, 'pattern' => '/^[a-z0-9]{2,20}(\.[a-z0-9]{2,10})?$/'],
                    'price_1y' => ['type' => 'decimal', 'required' => true], 'price_2y' => ['type' => 'decimal', 'required' => true], 'price_3y' => ['type' => 'decimal', 'required' => true],
                    'renew_price' => ['type' => 'decimal', 'required' => true], 'transfer_price' => ['type' => 'decimal'],
                    'registrar' => ['type' => 'select', 'options' => ['manual' => 'Manual', 'namecheap' => 'Namecheap API']],
                    'is_active' => $bool, 'sort_order' => ['type' => 'int'],
                ],
                'defaults' => ['is_active' => 1, 'registrar' => 'manual'],
            ],
            'promos' => [
                'table' => 'promo_codes', 'title' => 'admin.promos', 'icon' => 'tag', 'order' => 'id DESC',
                'list' => ['code', 'kind', 'value', 'used', 'is_active'],
                'fields' => [
                    'code' => ['type' => 'text', 'required' => true, 'pattern' => '/^[A-Za-z0-9_-]{3,40}$/', 'upper' => true],
                    'kind' => ['type' => 'select', 'options' => ['percent' => 'promo.percent', 'fixed' => 'promo.fixed'], 'required' => true],
                    'value' => ['type' => 'decimal', 'required' => true],
                    'max_uses' => ['type' => 'int', 'help' => 'help.max_uses'], 'expires_at' => ['type' => 'datetime'], 'is_active' => $bool,
                ],
                'defaults' => ['is_active' => 1, 'kind' => 'percent'],
            ],
            'nodes' => [
                'table' => 'server_nodes', 'title' => 'admin.nodes', 'icon' => 'server', 'order' => 'id', 'fullOnly' => true,
                'list' => ['name', 'type', 'host', 'is_active'],
                'fields' => [
                    'name' => ['type' => 'text', 'required' => true, 'max' => 100],
                    'type' => ['type' => 'select', 'options' => ['ispmanager' => 'ISPmanager', 'cpanel' => 'cPanel / WHM', 'plesk' => 'Plesk', 'proxmox' => 'Proxmox VE (VPS)', 'manual' => 'Manual'], 'required' => true],
                    'host' => ['type' => 'text', 'max' => 190, 'help' => 'help.host'], 'port' => ['type' => 'int', 'help' => 'help.port'],
                    'username' => ['type' => 'text', 'max' => 100, 'help' => 'help.node_user'],
                    'secret' => ['type' => 'secret', 'column' => 'secret_enc', 'help' => 'help.node_secret'],
                    'ip' => ['type' => 'text', 'max' => 45], 'ns1' => ['type' => 'text', 'max' => 190], 'ns2' => ['type' => 'text', 'max' => 190],
                    'extra' => ['type' => 'textarea', 'help' => 'help.node_extra'], 'max_accounts' => ['type' => 'int', 'help' => 'help.max_accounts'],
                    'verify_ssl' => $bool, 'is_active' => $bool,
                ],
                'defaults' => ['is_active' => 1, 'verify_ssl' => 1, 'type' => 'ispmanager'],
            ],
        ];
    }

    public static function get(string $name): ?array
    {
        return self::all()[$name] ?? null;
    }
}
