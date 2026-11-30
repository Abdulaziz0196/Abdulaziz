<?php
declare(strict_types=1);
namespace Hunter\Integrations\Panels;

use Hunter\Core\{Crypto, Http};
use Hunter\Integrations\AbstractDriver;

/**
 * cPanel & WHM API 1 driver. Node username = WHM user (e.g. root), secret = WHM API token.
 * NOTE: must be verified against a live WHM server.
 */
final class CpanelDriver extends AbstractDriver
{
    private function call(string $fn, array $params = []): array
    {
        $this->requireConfigured();
        $url = $this->baseUrl(2087) . '/json-api/' . $fn;
        $r = Http::request('POST', $url, [
            'headers' => ['Authorization: whm ' . $this->node['username'] . ':' . $this->secret],
            'body' => ['api.version' => 1] + $params,
            'verify_ssl' => $this->verify(),
        ]);
        if ($r['error'] !== '' || $r['status'] === 0) {
            $this->fail('WHM connection failed: ' . $r['error']);
        }
        $d = json_decode($r['body'], true);
        if (!is_array($d)) {
            $this->fail('WHM returned an invalid response (HTTP ' . $r['status'] . ')');
        }
        if (($d['metadata']['result'] ?? 0) !== 1) {
            $this->fail('WHM error: ' . ($d['metadata']['reason'] ?? 'unknown'));
        }
        return $d;
    }

    public function test(): array
    {
        try {
            $this->call('version');
            return ['ok' => true, 'message' => 'Connected to WHM'];
        } catch (\Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }

    public function create(array $svc, array $plan, array $user): array
    {
        $login = self::makeUsername($svc['domain'] ?: $user['name'], (int) $svc['id']);
        $pass = Crypto::password(16);
        $domain = $svc['domain'] !== '' ? $svc['domain'] : $login . '.' . ($this->node['host']);
        $this->call('createacct', [
            'username' => $login, 'domain' => $domain, 'plan' => $plan['panel_package'] ?: 'default',
            'password' => $pass, 'contactemail' => $user['email'],
        ]);
        return ['remote_user' => $login, 'remote_pass' => $pass, 'remote_id' => $login, 'ip' => $this->node['ip'],
            'panel_url' => 'https://' . $this->node['host'] . ':2083/'];
    }

    public function suspend(array $svc): void { $this->call('suspendacct', ['user' => $svc['remote_user'], 'reason' => 'Hunter Hosting: unpaid/suspended']); }
    public function unsuspend(array $svc): void { $this->call('unsuspendacct', ['user' => $svc['remote_user']]); }
    public function terminate(array $svc): void { $this->call('removeacct', ['user' => $svc['remote_user']]); }
    public function setPassword(array $svc, string $password): void { $this->call('passwd', ['user' => $svc['remote_user'], 'password' => $password]); }

    public function usage(array $svc): array
    {
        $d = $this->call('listaccts', ['search' => $svc['remote_user'], 'searchtype' => 'user']);
        $acct = $d['data']['acct'][0] ?? [];
        return ['disk_mb' => (int) ($acct['diskused'] ?? 0), 'traffic_mb' => 0];
    }
}
