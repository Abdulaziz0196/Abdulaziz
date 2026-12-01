<?php
declare(strict_types=1);

namespace App\Services\Smm;

use App\Core\Http;

/**
 * Driver for the de-facto standard "SMM panel API v2"
 * (POST key=...&action=add|status|services|balance|refill|cancel).
 * Used by most panels (PerfectPanel based and compatible).
 */
final class SmmV2Provider implements ProviderInterface
{
    public function __construct(private string $apiUrl, private string $apiKey)
    {
    }

    private function call(array $params, int $timeout = 30): array
    {
        $res = Http::post($this->apiUrl, array_merge(['key' => $this->apiKey], $params), ['Accept' => 'application/json'], $timeout);
        return $res;
    }

    public function addOrder(string $serviceId, string $link, int $quantity): ProviderResult
    {
        if ($this->apiKey === '' || $this->apiUrl === '') {
            return ProviderResult::rejected('Provider not configured (missing API URL/key)');
        }
        $r = $this->call(['action' => 'add', 'service' => $serviceId, 'link' => $link, 'quantity' => $quantity], 40);
        if ($r['error'] !== null || $r['status'] === 0) {
            // Network failure: we do not know whether the provider created the order.
            return ProviderResult::unknown('Network error: ' . $r['error'], $r['body']);
        }
        $j = $r['json'];
        if (is_array($j) && isset($j['order']) && $j['order'] !== '' && $j['order'] !== null) {
            return ProviderResult::ok(['order' => (string) $j['order']], $r['body']);
        }
        if (is_array($j) && isset($j['error'])) {
            return ProviderResult::rejected((string) $j['error'], $r['body']);
        }
        if ($r['status'] >= 500) {
            return ProviderResult::unknown('Provider HTTP ' . $r['status'], $r['body']);
        }
        return ProviderResult::unknown('Unexpected provider response (HTTP ' . $r['status'] . ')', $r['body']);
    }

    public function status(array $providerOrderIds): ProviderResult
    {
        $ids = array_values(array_filter(array_map('strval', $providerOrderIds)));
        if (!$ids) {
            return ProviderResult::ok([]);
        }
        $r = $this->call(['action' => 'status', 'orders' => implode(',', array_slice($ids, 0, 100))]);
        if ($r['error'] !== null || !is_array($r['json'])) {
            return ProviderResult::unknown('Status request failed: ' . ($r['error'] ?? 'HTTP ' . $r['status']), $r['body']);
        }
        $j = $r['json'];
        // Single-order format fallback
        if (count($ids) === 1 && isset($j['status'])) {
            $j = [$ids[0] => $j];
        }
        $out = [];
        foreach ($j as $id => $row) {
            if (!is_array($row) || isset($row['error'])) {
                continue;
            }
            $out[(string) $id] = [
                'status' => strtolower(str_replace(' ', '_', (string) ($row['status'] ?? ''))),
                'remains' => isset($row['remains']) ? (int) $row['remains'] : null,
                'start_count' => isset($row['start_count']) && is_numeric($row['start_count']) ? (int) $row['start_count'] : null,
                'charge' => isset($row['charge']) ? (float) $row['charge'] : null,
            ];
        }
        return ProviderResult::ok($out, $r['body']);
    }

    public function services(): ProviderResult
    {
        $r = $this->call(['action' => 'services'], 60);
        if ($r['error'] !== null || !is_array($r['json'])) {
            return ProviderResult::unknown('Services request failed: ' . ($r['error'] ?? 'HTTP ' . $r['status']), mb_substr($r['body'], 0, 500));
        }
        if (isset($r['json']['error'])) {
            return ProviderResult::rejected((string) $r['json']['error']);
        }
        $list = [];
        foreach ($r['json'] as $s) {
            if (!is_array($s) || !isset($s['service'])) {
                continue;
            }
            $list[] = [
                'service' => (string) $s['service'],
                'name' => (string) ($s['name'] ?? ''),
                'category' => (string) ($s['category'] ?? ''),
                'rate' => (float) ($s['rate'] ?? 0),
                'min' => (int) ($s['min'] ?? 1),
                'max' => (int) ($s['max'] ?? 1),
                'refill' => !empty($s['refill']),
                'cancel' => !empty($s['cancel']),
            ];
        }
        return ProviderResult::ok($list);
    }

    public function balance(): ProviderResult
    {
        $r = $this->call(['action' => 'balance'], 20);
        if ($r['error'] !== null || !is_array($r['json'])) {
            return ProviderResult::unknown('Balance request failed: ' . ($r['error'] ?? 'HTTP ' . $r['status']), mb_substr($r['body'], 0, 500));
        }
        if (isset($r['json']['error'])) {
            return ProviderResult::rejected((string) $r['json']['error']);
        }
        return ProviderResult::ok(['balance' => (float) ($r['json']['balance'] ?? 0), 'currency' => (string) ($r['json']['currency'] ?? '')], $r['body']);
    }

    public function refill(string $providerOrderId): ProviderResult
    {
        $r = $this->call(['action' => 'refill', 'order' => $providerOrderId]);
        $j = $r['json'];
        if (is_array($j) && isset($j['refill'])) {
            return ProviderResult::ok(['refill' => (string) $j['refill']], $r['body']);
        }
        return is_array($j) && isset($j['error']) ? ProviderResult::rejected((string) $j['error'], $r['body']) : ProviderResult::unknown('Refill failed', $r['body']);
    }

    public function cancel(string $providerOrderId): ProviderResult
    {
        $r = $this->call(['action' => 'cancel', 'orders' => $providerOrderId]);
        $j = $r['json'];
        if (is_array($j) && isset($j[0]['cancel']) && !is_array($j[0]['cancel'])) {
            return ProviderResult::ok(['cancel' => $j[0]['cancel']], $r['body']);
        }
        if (is_array($j) && isset($j[0]['cancel']['error'])) {
            return ProviderResult::rejected((string) $j[0]['cancel']['error'], $r['body']);
        }
        return is_array($j) && isset($j['error']) ? ProviderResult::rejected((string) $j['error'], $r['body']) : ProviderResult::unknown('Cancel failed', $r['body']);
    }
}
