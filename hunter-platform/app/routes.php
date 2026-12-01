<?php
declare(strict_types=1);

use App\Controllers\Admin;
use App\Controllers\AuthController;
use App\Controllers\DomainController;
use App\Controllers\HomeController;
use App\Controllers\HostingController;
use App\Controllers\PageController;
use App\Controllers\SmmController;
use App\Controllers\SystemController;
use App\Controllers\User;
use App\Core\Router;

/** @var Router $r */

// ---------- Public website ----------
$r->get('/', [HomeController::class, 'index']);
$r->get('/nakrutka', [SmmController::class, 'nakrutka']);
$r->get('/smm', [SmmController::class, 'catalog']);
$r->get('/hosting', [HostingController::class, 'shared']);
$r->get('/vps', [HostingController::class, 'vps']);
$r->get('/vds', [HostingController::class, 'vds']);
$r->get('/domains', [DomainController::class, 'index']);
$r->get('/domains/check', [DomainController::class, 'check']);
$r->get('/pricing', [PageController::class, 'pricing']);
$r->get('/about', [PageController::class, 'about']);
$r->get('/contact', [PageController::class, 'contact']);
$r->post('/contact', [PageController::class, 'contactSend']);
$r->get('/faq', [PageController::class, 'faq']);
$r->get('/privacy', [PageController::class, 'privacy']);
$r->get('/terms', [PageController::class, 'terms']);
$r->get('/lang/{code}', [PageController::class, 'lang']);

// ---------- Authentication ----------
$r->get('/login', [AuthController::class, 'loginForm'], ['guest']);
$r->post('/login', [AuthController::class, 'login'], ['guest']);
$r->get('/register', [AuthController::class, 'registerForm'], ['guest']);
$r->post('/register', [AuthController::class, 'register'], ['guest']);
$r->post('/logout', [AuthController::class, 'logout']);
$r->get('/forgot-password', [AuthController::class, 'forgotForm'], ['guest']);
$r->post('/forgot-password', [AuthController::class, 'forgot'], ['guest']);
$r->get('/reset-password/{token}', [AuthController::class, 'resetForm'], ['guest']);
$r->post('/reset-password/{token}', [AuthController::class, 'reset'], ['guest']);

// ---------- Customer area ----------
$r->group('', ['auth'], static function (Router $r): void {
    $r->get('/dashboard', [User\DashboardController::class, 'index']);

    $r->get('/order', [User\OrderController::class, 'create']);
    $r->post('/order', [User\OrderController::class, 'store']);
    $r->get('/order/quote', [User\OrderController::class, 'quote']);
    $r->get('/orders', [User\OrderController::class, 'index']);
    $r->get('/orders/{id}', [User\OrderController::class, 'show']);
    $r->post('/orders/{id}/refund', [User\OrderController::class, 'refund']);
    $r->get('/favorites', [User\OrderController::class, 'favorites']);
    $r->post('/favorites/{id}', [User\OrderController::class, 'toggleFavorite']);

    $r->get('/wallet', [User\WalletController::class, 'index']);
    $r->post('/wallet/deposit', [User\WalletController::class, 'deposit']);
    $r->get('/wallet/payment/{id}', [User\WalletController::class, 'payment']);
    $r->post('/wallet/payment/{id}/proof', [User\WalletController::class, 'proof']);
    $r->post('/wallet/payment/{id}/cancel', [User\WalletController::class, 'cancel']);
    $r->get('/transactions', [User\WalletController::class, 'transactions']);
    $r->get('/receipts/{uuid}', [User\WalletController::class, 'receipt']);

    $r->get('/hosting/order/{id}', [HostingController::class, 'orderForm']);
    $r->post('/hosting/order/{id}', [HostingController::class, 'order']);
    $r->post('/domains/order', [DomainController::class, 'order']);

    $r->get('/services', [User\ServicesController::class, 'index']);
    $r->get('/services/hosting/{id}', [User\ServicesController::class, 'hosting']);
    $r->get('/services/domains/{id}', [User\ServicesController::class, 'domain']);
    $r->post('/services/domains/{id}/nameservers', [User\ServicesController::class, 'nameservers']);
    $r->post('/services/renew/{id}', [User\ServicesController::class, 'renew']);
    $r->post('/services/auto-renew/{id}', [User\ServicesController::class, 'autoRenew']);

    $r->get('/tickets', [User\TicketController::class, 'index']);
    $r->get('/tickets/new', [User\TicketController::class, 'create']);
    $r->post('/tickets', [User\TicketController::class, 'store']);
    $r->get('/tickets/{id}', [User\TicketController::class, 'show']);
    $r->post('/tickets/{id}/reply', [User\TicketController::class, 'reply']);
    $r->post('/tickets/{id}/close', [User\TicketController::class, 'close']);

    $r->get('/notifications', [User\NotificationController::class, 'index']);
    $r->post('/notifications/read-all', [User\NotificationController::class, 'readAll']);

    $r->get('/profile', [User\ProfileController::class, 'index']);
    $r->post('/profile', [User\ProfileController::class, 'update']);
    $r->post('/profile/password', [User\ProfileController::class, 'password']);
    $r->post('/profile/sessions/{id}/revoke', [User\ProfileController::class, 'revokeSession']);
    $r->post('/profile/sessions/revoke-others', [User\ProfileController::class, 'revokeOthers']);
});

// Private uploaded files (receipts, ticket attachments) — access checked in controller
$r->get('/files', [SystemController::class, 'file']);

// ---------- Payment webhooks (no CSRF; verified by signature/auth) ----------
$r->post('/webhook/click/prepare', [SystemController::class, 'clickPrepare'], ['nocsrf']);
$r->post('/webhook/click/complete', [SystemController::class, 'clickComplete'], ['nocsrf']);
$r->post('/webhook/payme', [SystemController::class, 'payme'], ['nocsrf']);
$r->get('/cron/run', [SystemController::class, 'cron']);

// ---------- Admin panel ----------
$r->group(config('app.admin_path', 'admin'), [], static function (Router $r): void {
    $r->get('/login', [Admin\AuthController::class, 'loginForm'], ['admin.guest']);
    $r->post('/login', [Admin\AuthController::class, 'login'], ['admin.guest']);
    $r->post('/logout', [Admin\AuthController::class, 'logout']);

    $r->group('', ['admin'], static function (Router $r): void {
        $r->get('/', [Admin\DashboardController::class, 'index'], ['perm:dashboard']);
        $r->get('/profile', [Admin\AuthController::class, 'profile']);
        $r->post('/profile', [Admin\AuthController::class, 'updateProfile']);

        $r->get('/users', [Admin\UsersController::class, 'index'], ['perm:users.view']);
        $r->get('/users/{id}', [Admin\UsersController::class, 'show'], ['perm:users.view']);
        $r->post('/users/{id}', [Admin\UsersController::class, 'update'], ['perm:users']);
        $r->post('/users/{id}/balance', [Admin\UsersController::class, 'balance'], ['perm:users.balance']);

        $r->get('/orders', [Admin\OrdersController::class, 'index'], ['perm:orders']);
        $r->get('/orders/{id}', [Admin\OrdersController::class, 'show'], ['perm:orders']);
        $r->post('/orders/{id}/action', [Admin\OrdersController::class, 'action'], ['perm:orders']);
        $r->post('/orders/sync', [Admin\OrdersController::class, 'sync'], ['perm:orders']);
        $r->get('/refunds', [Admin\OrdersController::class, 'refunds'], ['perm:refunds']);
        $r->post('/refunds/{id}', [Admin\OrdersController::class, 'resolveRefund'], ['perm:refunds']);

        $r->get('/payments', [Admin\PaymentsController::class, 'index'], ['perm:payments']);
        $r->get('/payments/{id}', [Admin\PaymentsController::class, 'show'], ['perm:payments']);
        $r->post('/payments/{id}/action', [Admin\PaymentsController::class, 'action'], ['perm:payments']);
        $r->get('/transactions', [Admin\PaymentsController::class, 'transactions'], ['perm:transactions']);

        $r->get('/hosting-accounts', [Admin\HostingController::class, 'index'], ['perm:hosting']);
        $r->get('/hosting-accounts/{id}', [Admin\HostingController::class, 'show'], ['perm:hosting']);
        $r->post('/hosting-accounts/{id}/action', [Admin\HostingController::class, 'action'], ['perm:hosting']);
        $r->get('/domains', [Admin\HostingController::class, 'domains'], ['perm:domains']);
        $r->get('/domains/{id}', [Admin\HostingController::class, 'domain'], ['perm:domains']);
        $r->post('/domains/{id}/action', [Admin\HostingController::class, 'domainAction'], ['perm:domains']);

        $r->post('/providers/{id}/check', [Admin\ProvidersController::class, 'check'], ['perm:providers']);
        $r->get('/providers/{id}/import', [Admin\ProvidersController::class, 'importForm'], ['perm:providers']);
        $r->post('/providers/{id}/import', [Admin\ProvidersController::class, 'import'], ['perm:providers']);

        $r->get('/tickets', [Admin\TicketsController::class, 'index'], ['perm:tickets']);
        $r->get('/tickets/{id}', [Admin\TicketsController::class, 'show'], ['perm:tickets']);
        $r->post('/tickets/{id}/reply', [Admin\TicketsController::class, 'reply'], ['perm:tickets']);
        $r->get('/messages', [Admin\TicketsController::class, 'messages'], ['perm:tickets']);

        $r->get('/notifications', [Admin\SystemController::class, 'notifications'], ['perm:notifications']);
        $r->post('/notifications', [Admin\SystemController::class, 'sendNotification'], ['perm:notifications']);
        $r->get('/languages', [Admin\SystemController::class, 'languages'], ['perm:languages']);
        $r->post('/languages', [Admin\SystemController::class, 'saveLanguages'], ['perm:languages']);
        $r->get('/settings', [Admin\SystemController::class, 'settings'], ['perm:settings']);
        $r->post('/settings', [Admin\SystemController::class, 'saveSettings'], ['perm:settings']);
        $r->get('/logs', [Admin\SystemController::class, 'logs'], ['perm:logs']);
        $r->get('/menu', [Admin\DashboardController::class, 'menu']);

        // Generic CRUD resources (see App\Controllers\Admin\Resources)
        foreach (array_keys(Admin\Resources::all()) as $res) {
            $r->get('/' . $res, [Admin\CrudController::class, 'index_' . $res]);
            $r->get('/' . $res . '/create', [Admin\CrudController::class, 'create_' . $res]);
            $r->post('/' . $res, [Admin\CrudController::class, 'store_' . $res]);
            $r->get('/' . $res . '/{id}/edit', [Admin\CrudController::class, 'edit_' . $res]);
            $r->post('/' . $res . '/{id}', [Admin\CrudController::class, 'update_' . $res]);
            $r->post('/' . $res . '/{id}/delete', [Admin\CrudController::class, 'destroy_' . $res]);
            $r->post('/' . $res . '/{id}/toggle', [Admin\CrudController::class, 'toggle_' . $res]);
        }
    });
});
