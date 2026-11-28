<?php
declare(strict_types=1);
namespace Hunter\Core;

/** Minimal cURL wrapper used by every external integration. */
final class Http
{
    /**
     * @return array{status:int, body:string, error:string}
     */
    public static function request(string $method, string $url, array $opts = []): array
    {
        if (!function_exists('curl_init')) {
            return ['status' => 0, 'body' => '', 'error' => 'cURL extension is not available'];
        }
        $ch = curl_init($url);
        $headers = $opts['headers'] ?? [];
        $body = $opts['body'] ?? null;
        if (is_array($body)) {
            $body = http_build_query($body);
        }
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => strtoupper($method),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $opts['timeout'] ?? 25,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_SSL_VERIFYPEER => $opts['verify_ssl'] ?? true,
            CURLOPT_SSL_VERIFYHOST => ($opts['verify_ssl'] ?? true) ? 2 : 0,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        return ['status' => $status, 'body' => $resp === false ? '' : (string) $resp, 'error' => $err];
    }

    public static function json(string $method, string $url, ?array $data = null, array $headers = [], bool $verify = true): array
    {
        $headers[] = 'Content-Type: application/json';
        $headers[] = 'Accept: application/json';
        $r = self::request($method, $url, ['headers' => $headers, 'body' => $data === null ? null : json_encode($data), 'verify_ssl' => $verify]);
        $r['data'] = json_decode($r['body'], true);
        return $r;
    }
}
