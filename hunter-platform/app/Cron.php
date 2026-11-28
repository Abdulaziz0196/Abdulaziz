<?php
declare(strict_types=1);

namespace App;

use App\Core\DB;
use App\Services\Smm\OrderService;
use App\Services\SubscriptionService;

/** Scheduled jobs (run every 5–10 minutes). */
final class Cron
{
    public static function run(): array
    {
        $lock = fopen(STORAGE_PATH . '/cache/cron.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) {
            return ['skipped' => 'already running'];
        }
        $out = [];
        try {
            // Retry orders that were never sent (e.g. provider added after the order)
            foreach (DB::all("SELECT id FROM orders WHERE status = 'pending' AND provider_id IS NOT NULL AND created_at > ? LIMIT 50", [date('Y-m-d H:i:s', strtotime('-2 days'))]) as $o) {
                OrderService::sendToProvider((int) $o['id']);
            }
            $out['orders_synced'] = OrderService::syncStatuses();
            $out['subscriptions'] = SubscriptionService::processExpirations();
            // Expire abandoned payments (not Payme transactions in progress)
            $out['payments_expired'] = DB::query("UPDATE payments SET status = 'expired' WHERE status = 'pending' AND (gateway_state IS NULL OR gateway_state <> 1) AND created_at < ?", [date('Y-m-d H:i:s', strtotime('-24 hours'))])->rowCount();
            DB::query('DELETE FROM rate_limits WHERE reset_at < ?', [date('Y-m-d H:i:s')]);
            DB::query('DELETE FROM user_sessions WHERE last_activity < ?', [date('Y-m-d H:i:s', strtotime('-30 days'))]);
            DB::query('DELETE FROM password_resets WHERE expires_at < ?', [date('Y-m-d H:i:s', strtotime('-1 day'))]);
            \App\Core\Settings::set('cron_last_run', date('Y-m-d H:i:s'));
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
        return $out;
    }
}
