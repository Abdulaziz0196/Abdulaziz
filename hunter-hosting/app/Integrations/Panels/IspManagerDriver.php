<?php
declare(strict_types=1);
namespace Hunter\Integrations\Panels;

use Hunter\Core\{Crypto, Http};
use Hunter\Integrations\{AbstractDriver, IntegrationException};

/**
 * ISPmanager 5/6 API driver (https://host:1500/ispmgr).
 * NOTE: written against the public ISPmanager API docs; must be verified against a live panel.
 */
final class IspManagerDriver extends AbstractDriver
{
    private function call(string $func, array $params = []): array
    {
        $this->requireConfigured();
        $params = ['func' => $func, 'out' => 'json', 'authinfo' => $this->node['username'] . ':' . $this->secret] + $params;
        $r = Http::request('POST', $this->baseUrl(1500) . '/ispmgr', ['body' => $params, 'verify_ssl' => $this->verify()]);
        if ($r['error'] !== '' || $r['status'] === 0) {
            $this->fail('ISPmanager connection failed: ' . $r['error']);
        }
        $d = json_decode($r['body'], true);
        if (!is_array($d)) {
            $this->fail('ISPmanager returned an invalid response (HTTP ' . $r['status'] . ')');
        }
        $err = $d['doc']['error'] ?? null;
        if ($err) {
            $msg = is_array($err) ? ($err['msg']['$'] ?? $err['$type'] ?? json_encode($err)) : (string) $err;
            $this->fail('ISPmanager error: ' . $msg);
        }
        return $d;
    }

    public function test(): array
    {
        try {
            $this->call('usrparam');
            return ['ok' => true, 'message' => 'Connected to ISPmanager'];
        } catch (\Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }

    public function create(array $svc, array $plan, array $user): array
    {
        $login = self::makeUsername($svc['domain'] ?: $user['name'], (int) $svc['id']);
        $pass = Crypto::password(16);
        $this->call('user.edit', [
            'sok' => 'ok', 'name' => $login, 'passwd' => $pass, 'confirm' => $pass,
            'preset' => $plan['panel_package'] ?: 'default', 'fullname' => $user['name'], 'email' => $user['email'],
        ]);
        if ($svc['domain'] !== '') {
            $this->call('webdomain.edit', [
                'sok' => 'ok', 'domain' => $svc['domain'], 'owner' => $login, 'email' => $user['email'],
                'ip' => $this->node['ip'],
            ]);
        }
        return ['remote_user' => $login, 'remote_pass' => $pass, 'remote_id' => $login, 'ip' => $this->node['ip'],
            'panel_url' => $this->baseUrl(1500) . '/'];
    }

    public function suspend(array $svc): void { $this->call('user.suspend', ['elid' => $svc['remote_user'], 'sok' => 'ok']); }
    public function unsuspend(array $svc): void { $this->call('user.resume', ['elid' => $svc['remote_user'], 'sok' => 'ok']); }
    public function terminate(array $svc): void { $this->call('user.delete', ['elid' => $svc['remote_user'], 'sok' => 'ok']); }

    public function setPassword(array $svc, string $password): void
    {
        $this->call('user.edit', ['elid' => $svc['remote_user'], 'sok' => 'ok', 'passwd' => $password, 'confirm' => $password]);
    }
}
