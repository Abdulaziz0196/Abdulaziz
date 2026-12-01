<?php
declare(strict_types=1);

require dirname(__DIR__) . '/app/bootstrap.php';

use Hunter\Core\{Config, Request, Router};

// Security headers
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://my.click.uz https://checkout.paycom.uz https://test.paycom.uz");
if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
    header('Strict-Transport-Security: max-age=31536000');
}

$request = new Request();

set_exception_handler(static function (Throwable $e) use ($request): void {
    error_log('Unhandled: ' . $e::class . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
    }
    if (Config::get('debug', false)) {
        echo '<pre>' . htmlspecialchars((string) $e) . '</pre>';
        return;
    }
    echo view('errors/error', ['code' => 500, 'title' => t('err.500')], 'bare');
});

if (!Config::installed() && !str_starts_with($request->path, '/install')) {
    redirect('/install');
}
if (Config::installed() && str_starts_with($request->path, '/install')) {
    redirect('/');
}

$router = new Router();
(require HH_ROOT . '/app/routes.php')($router);
echo $router->dispatch($request);
