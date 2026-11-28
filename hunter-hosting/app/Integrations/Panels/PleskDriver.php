<?php
declare(strict_types=1);
namespace Hunter\Integrations\Panels;

use Hunter\Core\{Crypto, Http};
use Hunter\Integrations\AbstractDriver;

/**
 * Plesk driver via REST CLI gateway (/api/v2/cli/{command}/call). Node secret = Plesk secret key (X-API-Key).
 * NOTE: must be verified against a live Plesk server.
 */
final class PleskDriver extends AbstractDriver
{
    public function configured(): bool
    {
        return $this->node['host'] !== '' && $this->secret !== '';
    }

    private function cli(string $command, array $params): string
    {
        $this->requireConfigured();
        $r = Http::json('POST', $this->baseUrl(8443) . '/api/v2/cli/' . $command . '/call', ['params' => $params],
            ['X-API-Key: ' . $this->secret], $this->verify());
        if ($r['error'] !== '' || $r['status'] === 0) {
            $this->fail('Plesk connection failed: ' . $r['error']);
        }
        $d = $r['data'];
        if (!is_array($d)) {
            $this->fail('Plesk returned an invalid response (HTTP ' . $r['status'] . ')');
        }
        if ((int) ($d['code'] ?? 1) !== 0) {
            $this->fail('Plesk error: ' . trim((string) ($d['stderr'] ?? $d['stdout'] ?? 'unknown')));
        }
        return (string) ($d['stdout'] ?? '');
    }

    public function test(): array
    {
        try {
            $this->cli('server_pref', ['--info']);
            return ['ok' => true, 'message' => 'Connected to Plesk'];
        } catch (\Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }

    public function create(array $svc, array $plan, array $user): array
    {
        $login = self::makeUsername($svc['domain'] ?: $user['name'], (int) $svc['id']);
        $pass = Crypto::password(16);
        $this->cli('customer', ['--create', $login, '-name', $user['name'], '-passwd', $pass, '-email', $user['email']]);
        if ($svc['domain'] !== '') {
            $args = ['--create', $svc['domain'], '-owner', $login, '-login', $login, '-passwd', $pass, '-ip', $this->node['ip']];
            if ($plan['panel_package'] !== '') {
                array_push($args, '-service-plan', $plan['panel_package']);
            }
            $this->cli('subscription', $args);
        }
        return ['remote_user' => $login, 'remote_pass' => $pass, 'remote_id' => $login, 'ip' => $this->node['ip'],
            'panel_url' => $this->baseUrl(8443) . '/'];
    }

    public function suspend(array $svc): void { $this->cli('customer', ['--update', $svc['remote_user'], '-status', 'disabled']); }
    public function unsuspend(array $svc): void { $this->cli('customer', ['--update', $svc['remote_user'], '-status', 'enabled']); }
    public function terminate(array $svc): void { $this->cli('customer', ['--remove', $svc['remote_user']]); }
    public function setPassword(array $svc, string $password): void { $this->cli('customer', ['--update', $svc['remote_user'], '-passwd', $password]); }
}
