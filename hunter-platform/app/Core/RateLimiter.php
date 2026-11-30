<?php
declare(strict_types=1);

namespace App\Core;

/** Fixed-window rate limiter backed by the rate_limits table. */
final class RateLimiter
{
    /** Register a hit. Returns false when the limit is exceeded. */
    public static function hit(string $key, int $max, int $decaySeconds): bool
    {
        $hash = hash('sha256', $key);
        $now = date('Y-m-d H:i:s');
        $row = DB::row('SELECT hits, reset_at FROM rate_limits WHERE rl_key = ?', [$hash]);
        if (!$row || $row['reset_at'] <= $now) {
            DB::query('REPLACE INTO rate_limits (rl_key, hits, reset_at) VALUES (?, 1, ?)', [$hash, date('Y-m-d H:i:s', time() + $decaySeconds)]);
            if (random_int(1, 50) === 1) {
                DB::query('DELETE FROM rate_limits WHERE reset_at < ?', [$now]);
            }
            return true;
        }
        DB::query('UPDATE rate_limits SET hits = hits + 1 WHERE rl_key = ?', [$hash]);
        return ((int) $row['hits'] + 1) <= $max;
    }

    public static function tooMany(string $key, int $max): bool
    {
        $row = DB::row('SELECT hits, reset_at FROM rate_limits WHERE rl_key = ?', [hash('sha256', $key)]);
        return $row && $row['reset_at'] > date('Y-m-d H:i:s') && (int) $row['hits'] >= $max;
    }

    public static function availableIn(string $key): int
    {
        $r = DB::value('SELECT reset_at FROM rate_limits WHERE rl_key = ?', [hash('sha256', $key)]);
        return $r ? max(0, strtotime((string) $r) - time()) : 0;
    }

    public static function clear(string $key): void
    {
        DB::query('DELETE FROM rate_limits WHERE rl_key = ?', [hash('sha256', $key)]);
    }
}
