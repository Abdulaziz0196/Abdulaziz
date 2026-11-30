<?php
declare(strict_types=1);

namespace App;

use App\Core\AdminAuth;
use App\Core\Auth;
use App\Core\Lang;
use App\Core\Request;
use App\Core\Router;
use App\Core\Session;
use App\Core\Settings;
use App\Core\View;

final class App
{
    public static function run(): void
    {
        if (!hunter_installed()) {
            header('Location: ' . rtrim(Request::basePath(), '/') . '/install.php');
            exit;
        }
        if (config('app.force_https') && !Request::isHttps() && PHP_SAPI !== 'cli-server') {
            header('Location: https://' . ($_SERVER['HTTP_HOST'] ?? '') . ($_SERVER['REQUEST_URI'] ?? '/'), true, 301);
            exit;
        }
        self::securityHeaders();
        Session::start();
        Lang::init();
        if (isset($_GET['lang']) && Lang::locale() === $_GET['lang']) {
            Session::put('lang', Lang::locale());
        }

        $path = Request::path();
        $adminPrefix = '/' . config('app.admin_path', 'admin');
        $isAdmin = $path === $adminPrefix || str_starts_with($path, $adminPrefix . '/');
        $isSystem = str_starts_with($path, '/webhook/') || str_starts_with($path, '/cron/');
        View::share('isAdminArea', $isAdmin);

        if (!$isAdmin && !$isSystem && Settings::get('maintenance_mode') === '1' && !AdminAuth::check()) {
            http_response_code(503);
            echo View::render('errors/503', [], 'layouts/minimal');
            return;
        }

        $r = new Router();
        require APP_PATH . '/routes.php';
        $r->dispatch(Request::method(), $path);
    }

    private static function securityHeaders(): void
    {
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: SAMEORIGIN');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
        header("Content-Security-Policy: default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; form-action 'self' https://my.click.uz https://checkout.paycom.uz https://checkout.test.paycom.uz; base-uri 'self'");
        if (Request::isHttps()) {
            header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        }
    }
}
