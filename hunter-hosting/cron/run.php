<?php
/**
 * Hunter Hosting — scheduled jobs. Run every 15 minutes:
 *   * /15 * * * *  /usr/bin/php /path/to/hunter-hosting/cron/run.php >> /path/to/hunter-hosting/storage/logs/cron.log 2>&1
 * (remove the space in "* /15"). CLI only.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require dirname(__DIR__) . '/app/bootstrap.php';

use Hunter\Core\{DB, Setting, Mailer, Audit};
use Hunter\Services\{Billing, Provisioner};

if (!Hunter\Core\Config::installed()) {
    fwrite(STDERR, "Not installed.\n");
    exit(1);
}

$lock = fopen(HH_ROOT . '/storage/cron.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) {
    echo "Another cron run is active.\n";
    exit(0);
}

$log = static function (string $m): void { echo date('c') . ' ' . $m . "\n"; };
$daysBefore = (int) (Setting::get('invoice_days_before', '7') ?: 7);
$suspendAfter = (int) (Setting::get('suspend_after_days', '3') ?: 3);
$terminateAfter = (int) (Setting::get('terminate_after_days', '14') ?: 14);

// 1) Renewal invoices for services and domains that are close to their due date.
$limit = date('Y-m-d H:i:s', strtotime("+{$daysBefore} days"));
$n = 0;
foreach (DB::all("SELECT * FROM services WHERE status = 'active' AND auto_renew = 1 AND next_due_at IS NOT NULL AND next_due_at <= ?", [$limit]) as $s) {
    $had = DB::one("SELECT id FROM invoices WHERE kind='renewal' AND ref_type='service' AND ref_id = ? AND status='unpaid'", [$s['id']]);
    $inv = Billing::createServiceRenewal($s);
    if ($inv && !$had) {
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$s['user_id']]);
        // Try to pay automatically from balance
        if ($user && (float) $user['balance'] >= (float) $inv['total'] && Billing::payWithBalance($user, $inv)) {
            $log("Service {$s['id']} auto-renewed from balance");
        } elseif ($user) {
            Mailer::toUser($user, 'mail.renew.subject', 'notice', ['text' => t('mail.renew.body', ['number' => $inv['number'], 'amount' => money($inv['total'])], $user['lang'])]);
        }
        $n++;
    }
}
foreach (DB::all("SELECT * FROM domains WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= ?", [date('Y-m-d H:i:s', strtotime('+30 days'))]) as $d) {
    $had = DB::one("SELECT id FROM invoices WHERE kind='renewal' AND ref_type='domain' AND ref_id = ? AND status='unpaid'", [$d['id']]);
    if (!$had && (int) $d['auto_renew'] === 1) {
        $inv = Billing::createDomainRenewal($d);
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$d['user_id']]);
        if ($inv && $user) {
            if ((float) $user['balance'] >= (float) $inv['total']) {
                Billing::payWithBalance($user, $inv);
            } else {
                Mailer::toUser($user, 'mail.renew.subject', 'notice', ['text' => t('mail.renew.body', ['number' => $inv['number'], 'amount' => money($inv['total'])], $user['lang'])]);
            }
            $n++;
        }
    }
}
$log("Renewal invoices created: {$n}");

// 2) Suspend overdue services, terminate long-overdue ones.
$n = 0;
foreach (DB::all("SELECT * FROM services WHERE status = 'active' AND next_due_at IS NOT NULL AND next_due_at < ?", [date('Y-m-d H:i:s', strtotime("-{$suspendAfter} days"))]) as $s) {
    DB::update('services', ['status' => 'suspended'], 'id = ?', [$s['id']]);
    Provisioner::enqueue('suspend_service', 'service', (int) $s['id']);
    Audit::log('cron.suspend', 'service', (int) $s['id'], [], null);
    $n++;
}
foreach (DB::all("SELECT * FROM services WHERE status = 'suspended' AND next_due_at < ?", [date('Y-m-d H:i:s', strtotime("-{$terminateAfter} days"))]) as $s) {
    DB::update('services', ['status' => 'terminated'], 'id = ?', [$s['id']]);
    Provisioner::enqueue('terminate_service', 'service', (int) $s['id']);
    Audit::log('cron.terminate', 'service', (int) $s['id'], [], null);
    $n++;
}
DB::exec("UPDATE domains SET status = 'expired' WHERE status = 'active' AND expires_at < NOW()");
// Cancel stale unpaid order invoices (older than 14 days)
DB::exec("UPDATE invoices SET status = 'cancelled' WHERE status = 'unpaid' AND kind IN ('order','topup') AND created_at < DATE_SUB(NOW(), INTERVAL 14 DAY)");
$log("Suspended/terminated: {$n}");

// 3) Provisioning queue
$done = Provisioner::runPending(25, true);
$log("Tasks processed: {$done}");

// 4) Housekeeping
DB::exec('DELETE FROM rate_limits WHERE window_start < ?', [time() - 86400]);
DB::exec('DELETE FROM password_resets WHERE expires_at < DATE_SUB(NOW(), INTERVAL 1 DAY)');
DB::exec("DELETE FROM audit_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL 365 DAY)");

Setting::set('cron_last_run', now());
$log('Done');
