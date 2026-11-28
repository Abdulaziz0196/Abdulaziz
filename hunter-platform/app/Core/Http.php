<?php
declare(strict_types=1);

namespace App\Core;

/** Small cURL client used by provider / payment / provisioning integrations. */
final class Http
{
    /**
     * @return array{status:int, body:string, error:?string, json:mixed}
     */
    public static function request(string $method, string $url, array|string|null $body = null, array $headers = [], int $timeout = 30): array
    {
        if (!function_exists('curl_init')) {
            return ['status' => 0, 'body' => '', 'error' => 'cURL extension missing', 'json' => null];
        }
        $ch = curl_init();
        $opts = [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => min(10, $timeout),
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT => 'HunterPlatform/1.0',
            CURLOPT_CUSTOMREQUEST => strtoupper($method),
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP,
        ];
        if ($body !== null) {
            $opts[CURLOPT_POSTFIELDS] = is_array($body) ? http_build_query($body) : $body;
        }
        $h = [];
        foreach ($headers as $k => $v) {
            $h[] = is_int($k) ? $v : "$k: $v";
        }
        $opts[CURLOPT_HTTPHEADER] = $h;
        curl_setopt_array($ch, $opts);
        $resp = curl_exec($ch);
        $err = curl_errno($ch) ? curl_error($ch) : null;
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $bodyStr = is_string($resp) ? $resp : '';
        $json = json_decode($bodyStr, true);
        return ['status' => $status, 'body' => $bodyStr, 'error' => $err, 'json' => $json];
    }

    public static function post(string $url, array|string $body, array $headers = [], int $timeout = 30): array
    {
        return self::request('POST', $url, $body, $headers, $timeout);
    }

    public static function get(string $url, array $headers = [], int $timeout = 30): array
    {
        return self::request('GET', $url, null, $headers, $timeout);
    }
}
