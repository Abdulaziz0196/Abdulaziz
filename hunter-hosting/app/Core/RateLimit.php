<?php
declare(strict_types=1);
namespace Hunter\Core;

final class RateLimit
{
    /** Returns true if the action is allowed (and counts it). */
    public static function hit(string $key, int $max, int $windowSec): bool
    {
        $key = substr(hash('sha256', $key), 0, 40);
        $now = time();
        return (bool) DB::tx(function () use ($key, $max, $windowSec, $now) {
            $row = DB::one('SELECT hits, window_start FROM rate_limits WHERE k = ? FOR UPDATE', [$key]);
            if (!$row || $now - (int) $row['window_start'] >= $windowSec) {
                DB::exec('REPLACE INTO rate_limits (k, hits, window_start) VALUES (?, 1, ?)', [$key, $now]);
                return true;
            }
            if ((int) $row['hits'] >= $max) {
                return false;
            }
            DB::exec('UPDATE rate_limits SET hits = hits + 1 WHERE k = ?', [$key]);
            return true;
        });
    }

    public static function blocked(string $key, int $max, int $windowSec): bool
    {
        $key = substr(hash('sha256', $key), 0, 40);
        $row = DB::one('SELECT hits, window_start FROM rate_limits WHERE k = ?', [$key]);
        return $row && time() - (int) $row['window_start'] < $windowSec && (int) $row['hits'] >= $max;
    }

    public static function clear(string $key): void
    {
        DB::exec('DELETE FROM rate_limits WHERE k = ?', [substr(hash('sha256', $key), 0, 40)]);
    }
}
