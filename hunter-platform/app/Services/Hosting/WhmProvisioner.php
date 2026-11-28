<?php
declare(strict_types=1);

namespace App\Services\Hosting;

use App\Core\Crypto;
use App\Core\Http;

/**
 * cPanel / WHM API 1 (token auth). Server fields: hostname, port (2087), api_username (root/reseller),
 * api_token (WHM API token). Plan field provision_package must equal a WHM package name.
 */
final class WhmProvisioner implements ProvisionerInterface
{
    private function call(array $server, string $fn, array $params): array
    {
        $token = Crypto::decrypt($server['api_token'] ?? null) ?? '';
        if ($token === '' || empty($server['api_username'])) {
            return ['ok' => false, 'definite' => true, 'msg' => 'WHM credentials not configured'];
        }
        $url = sprintf('https://%s:%d/json-api/%s?%s', $server['hostname'], (int) ($server['port'] ?: 2087), $fn, http_build_query(['api.version' => 1] + $params));
        $r = Http::get($url, ['Authorization' => 'whm ' . $server['api_username'] . ':' . $token], 120);
        if ($r['error'] !== null || !is_array($r['json'])) {
            return ['ok' => false, 'definite' => false, 'msg' => 'WHM unreachable: ' . ($r['error'] ?? 'HTTP ' . $r['status'])];
        }
        $meta = $r['json']['metadata'] ?? [];
        return ['ok' => (int) ($meta['result'] ?? 0) === 1, 'definite' => true, 'msg' => (string) ($meta['reason'] ?? ''), 'data' => $r['json']['data'] ?? []];
    }

    public function create(array $account, array $plan, array $server, string $password): ProvisionResult
    {
        $r = $this->call($server, 'createacct', [
            'username' => $account['username'],
            'domain' => $account['domain'],
            'password' => $password,
            'plan' => (string) $plan['provision_package'],
            'contactemail' => $account['email'] ?? '',
        ]);
        if ($r['ok']) {
            return new ProvisionResult('created', $r['msg'], ['ip' => $r['data']['ip'] ?? null]);
        }
        return new ProvisionResult($r['definite'] ? 'error' : 'pending', $r['msg']);
    }

    public function suspend(array $account, array $server, string $reason): ProvisionResult
    {
        $r = $this->call($server, 'suspendacct', ['user' => $account['username'], 'reason' => $reason]);
        return new ProvisionResult($r['ok'] ? 'created' : 'error', $r['msg']);
    }

    public function unsuspend(array $account, array $server): ProvisionResult
    {
        $r = $this->call($server, 'unsuspendacct', ['user' => $account['username']]);
        return new ProvisionResult($r['ok'] ? 'created' : 'error', $r['msg']);
    }

    public function terminate(array $account, array $server): ProvisionResult
    {
        $r = $this->call($server, 'removeacct', ['user' => $account['username']]);
        return new ProvisionResult($r['ok'] ? 'created' : 'error', $r['msg']);
    }
}
