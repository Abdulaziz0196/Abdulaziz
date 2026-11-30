<?php
declare(strict_types=1);

/*
 * CLI cron entry. Add in cPanel / Sysdc "Cron Jobs" (every 5 minutes):
 *   /usr/local/bin/php /home/USER/hunter-platform/cron/cron.php >/dev/null 2>&1
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}
require __DIR__ . '/../app/bootstrap.php';
if (!hunter_installed()) {
    fwrite(STDERR, "Not installed\n");
    exit(1);
}
App\Core\Lang::setLocale('en');
echo json_encode(App\Cron::run()) . PHP_EOL;
