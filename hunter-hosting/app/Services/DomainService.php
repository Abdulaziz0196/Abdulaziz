<?php
declare(strict_types=1);
namespace Hunter\Services;

use Hunter\Core\DB;

final class DomainService
{
    private const WHOIS = [
        'uz' => 'whois.cctld.uz', 'com' => 'whois.verisign-grs.com', 'net' => 'whois.verisign-grs.com',
        'org' => 'whois.publicinterestregistry.org', 'ru' => 'whois.tcinet.ru', 'info' => 'whois.afilias.net',
        'io' => 'whois.nic.io', 'xyz' => 'whois.nic.xyz', 'online' => 'whois.nic.online', 'site' => 'whois.nic.site',
    ];
    private const FREE_PATTERNS = '/(no match|not found|no entries found|no data found|status:\s*free|is free|available|domain not found)/i';

    /** Normalise user input to an ASCII domain or null when invalid. */
    public static function normalize(string $input): ?string
    {
        $d = strtolower(trim($input));
        $d = preg_replace('#^https?://#', '', $d) ?? '';
        $d = preg_replace('#^www\.#', '', $d) ?? '';
        $d = explode('/', $d)[0];
        if ($d === '') {
            return null;
        }
        if (preg_match('/[^\x20-\x7e]/', $d) && function_exists('idn_to_ascii')) {
            $d = idn_to_ascii($d, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: '';
        }
        if (strlen($d) > 253 || !preg_match('/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/', $d)) {
            return null;
        }
        return $d;
    }

    public static function split(string $domain): array
    {
        $p = explode('.', $domain, 2);
        return [$p[0], $p[1] ?? ''];
    }

    /**
     * Preliminary availability check (WHOIS, then DNS). Final confirmation happens at the registrar.
     * @return 'available'|'taken'|'unknown'
     */
    public static function availability(string $domain): string
    {
        if (DB::one("SELECT id FROM domains WHERE name = ? AND status <> 'cancelled'", [$domain])) {
            return 'taken';
        }
        [, $tld] = self::split($domain);
        $server = self::WHOIS[$tld] ?? null;
        if ($server) {
            $resp = self::whois($server, $domain);
            if ($resp !== null) {
                return self::parseWhois($resp);
            }
        }
        $ns = @dns_get_record($domain, DNS_NS);
        if (is_array($ns) && $ns) {
            return 'taken';
        }
        return 'unknown';
    }

    public static function parseWhois(string $resp): string
    {
        $resp = trim($resp);
        if ($resp === '') {
            return 'unknown';
        }
        if (preg_match(self::FREE_PATTERNS, $resp) && !preg_match('/(domain name:|registrar:|creation date|created:|registry domain id)/i', $resp)) {
            return 'available';
        }
        return preg_match('/(domain name:|registrar:|creation date|created:|registry domain id|status:\s*(registered|ok|active|clienttransferprohibited))/i', $resp) ? 'taken' : 'unknown';
    }

    private static function whois(string $server, string $domain): ?string
    {
        $fp = @stream_socket_client("tcp://{$server}:43", $errno, $errstr, 4);
        if (!$fp) {
            return null;
        }
        stream_set_timeout($fp, 5);
        fwrite($fp, $domain . "\r\n");
        $out = '';
        while (!feof($fp) && strlen($out) < 20000) {
            $chunk = fgets($fp, 1024);
            if ($chunk === false) {
                break;
            }
            $out .= $chunk;
        }
        fclose($fp);
        return $out;
    }
}
