<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\{Config, DB, I18n, Request, Session};
use Hunter\Services\Installer;

final class InstallController extends Controller
{
    private function page(string $step, array $data = []): string
    {
        return $this->render('install/' . $step, $data + ['title' => t('install.title')], 'install');
    }

    public function requirements(Request $r): string
    {
        if ($r->str('lang') !== '') {
            I18n::set($r->str('lang'));
            redirect('/install');
        }
        return $this->page('requirements', ['checks' => Installer::requirements(), 'ok' => Installer::requirementsOk()]);
    }

    public function databaseForm(Request $r): string
    {
        return $this->renderWithOld('install/database', ['title' => t('install.title'), 'db' => Session::get('install_db', [])], 'install');
    }

    public function database(Request $r): string
    {
        if (!Installer::requirementsOk()) {
            redirect('/install');
        }
        $db = [
            'host' => $r->str('host', 'localhost'), 'port' => $r->int('port', 3306) ?: 3306, 'name' => $r->str('name'),
            'user' => $r->str('user'), 'pass' => (string) ($r->post['pass'] ?? ''),
        ];
        if ($db['name'] === '' || $db['user'] === '') {
            $this->back($r, '/install/database', 'install.db_required');
        }
        $err = Installer::testConnection($db['host'], $db['port'], $db['name'], $db['user'], $db['pass']);
        if ($err !== null) {
            flash('error', t('install.db_failed') . ' ' . $err);
            $this->back($r, '/install/database');
        }
        Session::set('install_db', $db);
        redirect('/install/admin');
    }

    public function adminForm(Request $r): string
    {
        if (!Session::get('install_db')) {
            redirect('/install/database');
        }
        $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
        $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        return $this->renderWithOld('install/admin', ['title' => t('install.title'), 'guess_url' => ($https ? 'https://' : 'http://') . $host . base_path_guess($r)], 'install');
    }

    public function run(Request $r): string
    {
        $db = Session::get('install_db');
        if (!$db) {
            redirect('/install/database');
        }
        $name = $r->str('name');
        $email = strtolower($r->str('email'));
        $pw = (string) ($r->post['password'] ?? '');
        $site = $r->str('site_name', 'Hunter Hosting');
        $appUrl = rtrim($r->str('app_url'), '/');
        $err = match (true) {
            mb_strlen($name) < 2 => 'val.name',
            !filter_var($email, FILTER_VALIDATE_EMAIL) => 'val.email',
            strlen($pw) < 10 || !preg_match('/[A-Za-z]/', $pw) || !preg_match('/\d/', $pw) => 'install.password_rule',
            $pw !== (string) ($r->post['password_confirm'] ?? '') => 'val.password_match',
            !preg_match('#^https?://[^\s/]+(/[^\s]*)?$#i', $appUrl) => 'install.url_invalid',
            default => null,
        };
        if ($err) {
            $this->back($r, '/install/admin', $err);
        }
        try {
            $pdo = DB::connect($db['host'], $db['name'], $db['user'], $db['pass'], (int) $db['port']);
            if ((int) $pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'users'")->fetchColumn() > 0
                && (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0 && empty($r->post['overwrite_ok'])) {
                $this->back($r, '/install/admin', 'install.db_not_empty');
            }
            DB::setPdo($pdo);
            $cfg = [
                'db_host' => $db['host'], 'db_port' => (int) $db['port'], 'db_name' => $db['name'], 'db_user' => $db['user'], 'db_pass' => $db['pass'],
                'app_key' => Installer::newKey(), 'app_url' => $appUrl, 'base_path' => rtrim((string) parse_url($appUrl, PHP_URL_PATH), '/'),
                'timezone' => 'Asia/Tashkent', 'default_lang' => I18n::lang(), 'debug' => false, 'trust_proxy' => !empty($r->post['trust_proxy']),
                'cron_key' => bin2hex(random_bytes(16)),
            ];
            Config::set('app_key', $cfg['app_key']);
            Installer::importSchema($pdo);
            Installer::createAdmin($name, $email, $pw, I18n::lang());
            Installer::seedDefaults($site);
            if (!empty($r->post['demo'])) {
                Installer::seedDemoCatalog();
            }
            Installer::writeConfig($cfg);
            Installer::lock();
        } catch (\Throwable $e) {
            error_log('Install failed: ' . $e->getMessage());
            flash('error', t('install.failed') . ' ' . $e->getMessage());
            $this->back($r, '/install/admin');
        }
        Session::forget('install_db');
        redirect('/install/done');
    }

    public function done(Request $r): string
    {
        return $this->page('done');
    }
}

function base_path_guess(Request $r): string
{
    $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $pos = strpos($uri, '/install');
    return $pos === false ? '' : rtrim(substr($uri, 0, $pos), '/');
}
