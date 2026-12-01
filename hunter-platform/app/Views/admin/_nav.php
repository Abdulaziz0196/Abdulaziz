<?php
/** Admin navigation definition: [path, icon, label key, permission, badge] */
$adminNav = [
    'admin.group.main' => [
        ['/', 'grid', 'admin.nav.dashboard', 'dashboard'],
        ['/users', 'users', 'admin.nav.users', 'users.view'],
        ['/orders', 'list', 'admin.nav.orders', 'orders', (int) \App\Core\DB::value("SELECT COUNT(*) FROM orders WHERE status IN ('pending','awaiting_provider')")],
        ['/refunds', 'undo', 'admin.nav.refunds', 'refunds', (int) \App\Core\DB::value("SELECT COUNT(*) FROM refunds WHERE status = 'pending'")],
        ['/tickets', 'message', 'admin.nav.tickets', 'tickets', (int) \App\Core\DB::value("SELECT COUNT(*) FROM support_tickets WHERE status IN ('open','customer_reply')")],
    ],
    'admin.group.smm' => [
        ['/services', 'zap', 'admin.nav.services', 'services'],
        ['/categories', 'layers', 'admin.nav.categories', 'categories'],
        ['/providers', 'link', 'admin.nav.providers', 'providers'],
    ],
    'admin.group.hosting' => [
        ['/hosting-accounts', 'server', 'admin.nav.hosting_accounts', 'hosting', (int) \App\Core\DB::value("SELECT COUNT(*) FROM hosting_accounts WHERE status = 'pending'")],
        ['/plans', 'layers', 'admin.nav.plans', 'hosting'],
        ['/servers', 'database', 'admin.nav.servers', 'servers'],
        ['/domains', 'globe', 'admin.nav.domains', 'domains', (int) \App\Core\DB::value("SELECT COUNT(*) FROM domains WHERE status IN ('pending','transferring')")],
        ['/tlds', 'tag', 'admin.nav.tlds', 'domains'],
    ],
    'admin.group.finance' => [
        ['/payments', 'card', 'admin.nav.payments', 'payments', (int) \App\Core\DB::value("SELECT COUNT(*) FROM payments WHERE status = 'processing' AND gateway IN ('uzcard','usdt')")],
        ['/transactions', 'receipt', 'admin.nav.transactions', 'transactions'],
        ['/coupons', 'gift', 'admin.nav.coupons', 'coupons'],
        ['/discounts', 'percent', 'admin.nav.discounts', 'discounts'],
    ],
    'admin.group.system' => [
        ['/notifications', 'bell', 'admin.nav.notifications', 'notifications'],
        ['/messages', 'mail', 'admin.nav.messages', 'tickets', (int) \App\Core\DB::value('SELECT COUNT(*) FROM contact_messages WHERE is_read = 0')],
        ['/languages', 'globe', 'admin.nav.languages', 'languages'],
        ['/settings', 'sliders', 'admin.nav.settings', 'settings'],
        ['/admins', 'shield', 'admin.nav.admins', 'admins'],
        ['/roles', 'key', 'admin.nav.roles', 'admins'],
        ['/logs', 'activity', 'admin.nav.logs', 'logs'],
    ],
];
$adminPathNow = substr(\App\Core\Request::path(), strlen('/' . config('app.admin_path', 'admin'))) ?: '/';
$isActiveAdmin = static fn (string $p): bool => $p === '/' ? $adminPathNow === '/' : str_starts_with($adminPathNow, $p);
