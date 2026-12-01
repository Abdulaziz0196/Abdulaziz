<?php
declare(strict_types=1);

use Hunter\Core\Router;
use Hunter\Controllers\{PublicController, AuthController, OrderController, AccountController, WebhookController, InstallController};
use Hunter\Controllers\Admin\{DashboardController, CrudController, UsersController, BillingController, ServicesController, SupportController, SettingsController};

return static function (Router $r): void {
    // Installer (only available until installation is complete)
    $r->get('/install', [InstallController::class, 'requirements']);
    $r->get('/install/database', [InstallController::class, 'databaseForm']);
    $r->post('/install/database', [InstallController::class, 'database']);
    $r->get('/install/admin', [InstallController::class, 'adminForm']);
    $r->post('/install/admin', [InstallController::class, 'run']);
    $r->get('/install/done', [InstallController::class, 'done']);

    // Public site
    $r->get('/', [PublicController::class, 'home']);
    $r->get('/{type:hosting|vps|dedicated|ssl|email}', [PublicController::class, 'products']);
    $r->get('/domains', [PublicController::class, 'domains']);
    $r->get('/api/domain-check', [PublicController::class, 'domainCheck']);
    $r->get('/api/promo', [OrderController::class, 'promo']);
    $r->get('/page/{slug}', [PublicController::class, 'page']);
    $r->get('/lang/{code:[a-z]+}', [PublicController::class, 'lang']);

    // Auth
    $r->get('/login', [AuthController::class, 'loginForm'], ['guest' => true]);
    $r->post('/login', [AuthController::class, 'login'], ['guest' => true]);
    $r->get('/login/2fa', [AuthController::class, 'twofaForm']);
    $r->post('/login/2fa', [AuthController::class, 'twofa']);
    $r->get('/register', [AuthController::class, 'registerForm'], ['guest' => true]);
    $r->post('/register', [AuthController::class, 'register'], ['guest' => true]);
    $r->post('/logout', [AuthController::class, 'logout']);
    $r->get('/forgot', [AuthController::class, 'forgotForm'], ['guest' => true]);
    $r->post('/forgot', [AuthController::class, 'forgot'], ['guest' => true]);
    $r->get('/reset/{token:[a-f0-9]+}', [AuthController::class, 'resetForm']);
    $r->post('/reset/{token:[a-f0-9]+}', [AuthController::class, 'reset']);
    $r->get('/verify/{token:[a-f0-9]+}', [AuthController::class, 'verify']);
    $r->post('/account/resend-verification', [AuthController::class, 'resendVerification'], ['auth' => true]);

    // Ordering & invoices
    $r->get('/order/{slug:[a-z0-9-]+}', [OrderController::class, 'show']);
    $r->post('/order', [OrderController::class, 'submit'], ['auth' => true]);
    $r->get('/invoice/{number:[A-Za-z0-9]+}', [OrderController::class, 'invoice'], ['auth' => true]);
    $r->post('/invoice/{number:[A-Za-z0-9]+}/pay', [OrderController::class, 'pay'], ['auth' => true]);
    $r->post('/invoice/{number:[A-Za-z0-9]+}/report', [OrderController::class, 'submitManual'], ['auth' => true]);

    // Payment gateway callbacks (authenticated by signature / Basic auth, no CSRF)
    $r->post('/pay/click', [WebhookController::class, 'click'], ['csrf' => false]);
    $r->post('/pay/payme', [WebhookController::class, 'payme'], ['csrf' => false]);

    // Customer area
    $a = ['auth' => true];
    $r->get('/account', [AccountController::class, 'dashboard'], $a);
    $r->get('/account/services', [AccountController::class, 'services'], $a);
    $r->get('/account/services/{id:\d+}', [AccountController::class, 'serviceShow'], $a);
    $r->post('/account/services/{id:\d+}', [AccountController::class, 'serviceAction'], $a);
    $r->get('/account/domains', [AccountController::class, 'domains'], $a);
    $r->get('/account/domains/{id:\d+}', [AccountController::class, 'domainShow'], $a);
    $r->post('/account/domains/{id:\d+}', [AccountController::class, 'domainAction'], $a);
    $r->get('/account/invoices', [AccountController::class, 'invoices'], $a);
    $r->get('/account/balance', [AccountController::class, 'balance'], $a);
    $r->post('/account/balance', [AccountController::class, 'topup'], $a);
    $r->get('/account/tickets', [AccountController::class, 'tickets'], $a);
    $r->get('/account/tickets/new', [AccountController::class, 'ticketNew'], $a);
    $r->post('/account/tickets/new', [AccountController::class, 'ticketCreate'], $a);
    $r->get('/account/tickets/{id:\d+}', [AccountController::class, 'ticketShow'], $a);
    $r->post('/account/tickets/{id:\d+}', [AccountController::class, 'ticketReply'], $a);
    $r->get('/account/profile', [AccountController::class, 'profile'], $a);
    $r->post('/account/profile', [AccountController::class, 'profileUpdate'], $a);
    $r->post('/account/password', [AccountController::class, 'passwordUpdate'], $a);
    $r->post('/account/2fa', [AccountController::class, 'totp'], $a);

    // Admin (staff + admin)
    $s = ['admin' => true];
    $f = ['fullAdmin' => true];
    $r->get('/admin', [DashboardController::class, 'index'], $s);
    $r->get('/admin/users', [UsersController::class, 'index'], $s);
    $r->get('/admin/users/{id:\d+}', [UsersController::class, 'show'], $s);
    $r->post('/admin/users/{id:\d+}', [UsersController::class, 'update'], $f);
    $r->get('/admin/invoices', [BillingController::class, 'invoices'], $s);
    $r->get('/admin/invoices/{id:\d+}', [BillingController::class, 'invoice'], $s);
    $r->post('/admin/invoices/{id:\d+}', [BillingController::class, 'invoiceAction'], $f);
    $r->get('/admin/payments', [BillingController::class, 'payments'], $s);
    $r->post('/admin/payments/{id:\d+}', [BillingController::class, 'paymentAction'], $f);
    $r->get('/admin/services', [ServicesController::class, 'index'], $s);
    $r->get('/admin/services/{id:\d+}', [ServicesController::class, 'show'], $s);
    $r->post('/admin/services/{id:\d+}', [ServicesController::class, 'update'], $s);
    $r->get('/admin/domains', [ServicesController::class, 'domains'], $s);
    $r->get('/admin/domains/{id:\d+}', [ServicesController::class, 'domain'], $s);
    $r->post('/admin/domains/{id:\d+}', [ServicesController::class, 'domainUpdate'], $s);
    $r->get('/admin/tasks', [ServicesController::class, 'tasks'], $s);
    $r->post('/admin/tasks/{id:\d+}', [ServicesController::class, 'taskAction'], $s);
    $r->get('/admin/tickets', [SupportController::class, 'index'], $s);
    $r->get('/admin/tickets/{id:\d+}', [SupportController::class, 'show'], $s);
    $r->post('/admin/tickets/{id:\d+}', [SupportController::class, 'reply'], $s);
    $r->get('/admin/settings', [SettingsController::class, 'redirect'], $f);
    $r->get('/admin/settings/{group:[a-z]+}', [SettingsController::class, 'index'], $f);
    $r->post('/admin/settings/{group:[a-z]+}', [SettingsController::class, 'save'], $f);
    $r->get('/admin/logs', [SettingsController::class, 'logs'], $f);
    // Generic CRUD: plans, tlds, promos, nodes
    $res = '{res:plans|tlds|promos|nodes}';
    $r->get("/admin/{$res}", [CrudController::class, 'index'], $s);
    $r->get("/admin/{$res}/new", [CrudController::class, 'form'], $s);
    $r->post("/admin/{$res}/new", [CrudController::class, 'save'], $f);
    $r->get("/admin/{$res}/{id:\d+}/edit", [CrudController::class, 'form'], $s);
    $r->post("/admin/{$res}/{id:\d+}/edit", [CrudController::class, 'save'], $f);
    $r->post("/admin/{$res}/{id:\d+}/delete", [CrudController::class, 'delete'], $f);
    $r->post('/admin/nodes/{id:\d+}/test', [CrudController::class, 'testNode'], $f);
};
