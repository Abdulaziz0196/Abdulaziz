<?php
declare(strict_types=1);

namespace App\Services\Domain;

/** Real WHOIS lookup over TCP/43. Returns 'available' | 'taken' | 'unknown'. */
final class WhoisChecker
{
    private const FREE_PATTERNS = [
        'no match', 'not found', 'no data found', 'no entries found', 'status: free', 'status: available',
        'is available', 'no object found', 'domain not found', 'nothing found', 'not registered', 'no information available',
    ];

    public static function check(string $domain, ?string $server): string
    {
        if (!$server) {
            return 'unknown';
        }
        $fp = @fsockopen($server, 43, $errno, $errstr, 6);
        if (!$fp) {
            return 'unknown';
        }
        stream_set_timeout($fp, 6);
        fwrite($fp, $domain . "\r\n");
        $resp = '';
        while (!feof($fp) && strlen($resp) < 65536) {
            $chunk = fgets($fp, 1024);
            if ($chunk === false) {
                break;
            }
            $resp .= $chunk;
        }
        fclose($fp);
        if (trim($resp) === '') {
            return 'unknown';
        }
        $low = strtolower($resp);
        foreach (self::FREE_PATTERNS as $p) {
            if (str_contains($low, $p)) {
                return 'available';
            }
        }
        if (str_contains($low, 'limit exceeded') || str_contains($low, 'quota')) {
            return 'unknown';
        }
        return 'taken';
    }
}
