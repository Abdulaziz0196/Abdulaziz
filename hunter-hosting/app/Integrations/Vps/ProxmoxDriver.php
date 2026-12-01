<?php
declare(strict_types=1);
namespace Hunter\Integrations\Vps;

use Hunter\Core\{Crypto, Http};
use Hunter\Integrations\{AbstractDriver, ManualFulfillment};

/**
 * Proxmox VE driver (API token auth). Node username = "user@realm!tokenid", secret = token secret.
 * Node "extra" JSON: {"pve_node":"pve","bridge":"vmbr0","templates":{"ubuntu-22.04":9000,"debian-12":9001}}
 * NOTE: must be verified against a live Proxmox cluster.
 */
final class ProxmoxDriver extends AbstractDriver
{
    private function api(string $method, string $path, array $params = []): mixed
    {
        $this->requireConfigured();
        $r = Http::request($method, $this->baseUrl(8006) . '/api2/json' . $path, [
            'headers' => ['Authorization: PVEAPIToken=' . $this->node['username'] . '=' . $this->secret],
            'body' => $params ?: null,
            'verify_ssl' => $this->verify(),
        ]);
        if ($r['error'] !== '' || $r['status'] === 0) {
            $this->fail('Proxmox connection failed: ' . $r['error']);
        }
        $d = json_decode($r['body'], true);
        if ($r['status'] >= 400 || !is_array($d)) {
            $this->fail('Proxmox error (HTTP ' . $r['status'] . '): ' . substr($r['body'], 0, 200));
        }
        return $d['data'] ?? null;
    }

    private function pve(): string { return (string) ($this->extra()['pve_node'] ?? 'pve'); }

    public function test(): array
    {
        try {
            $v = $this->api('GET', '/version');
            return ['ok' => true, 'message' => 'Proxmox VE ' . ($v['version'] ?? '')];
        } catch (\Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }

    private function waitTask(string $upid, int $seconds = 90): void
    {
        $end = time() + $seconds;
        while (time() < $end) {
            $s = $this->api('GET', '/nodes/' . $this->pve() . '/tasks/' . rawurlencode($upid) . '/status');
            if (($s['status'] ?? '') === 'stopped') {
                if (($s['exitstatus'] ?? 'OK') !== 'OK') {
                    $this->fail('Proxmox task failed: ' . $s['exitstatus']);
                }
                return;
            }
            sleep(2);
        }
        $this->fail('Proxmox task timeout');
    }

    public function create(array $svc, array $plan, array $user): array
    {
        $cfg = json_decode((string) ($svc['config'] ?? ''), true) ?: [];
        $os = (string) ($cfg['os'] ?? '');
        $tpl = (int) ($this->extra()['templates'][$os] ?? 0);
        if ($tpl <= 0) {
            throw new ManualFulfillment('No Proxmox template configured for OS "' . $os . '".');
        }
        $vmid = (int) $this->api('GET', '/cluster/nextid');
        $pve = $this->pve();
        $pass = Crypto::password(16);
        $upid = (string) $this->api('POST', "/nodes/{$pve}/qemu/{$tpl}/clone", [
            'newid' => $vmid, 'name' => 'hh-' . $svc['id'], 'full' => 1,
        ]);
        $this->waitTask($upid, 120);
        $this->api('POST', "/nodes/{$pve}/qemu/{$vmid}/config", [
            'cores' => max(1, (int) $plan['cpu']), 'memory' => max(512, (int) $plan['ram_mb']),
            'ciuser' => 'root', 'cipassword' => $pass, 'ipconfig0' => 'ip=dhcp',
        ]);
        if ((int) $plan['disk_gb'] > 0) {
            $this->api('PUT', "/nodes/{$pve}/qemu/{$vmid}/resize", ['disk' => 'scsi0', 'size' => (int) $plan['disk_gb'] . 'G']);
        }
        $this->api('POST', "/nodes/{$pve}/qemu/{$vmid}/status/start");
        return ['remote_user' => 'root', 'remote_pass' => $pass, 'remote_id' => (string) $vmid, 'ip' => '', 'panel_url' => ''];
    }

    public function suspend(array $svc): void { $this->power($svc, 'stop'); }
    public function unsuspend(array $svc): void { $this->power($svc, 'start'); }

    public function terminate(array $svc): void
    {
        $this->power($svc, 'stop');
        $this->api('DELETE', '/nodes/' . $this->pve() . '/qemu/' . (int) $svc['remote_id']);
    }

    public function setPassword(array $svc, string $password): void
    {
        $this->api('POST', '/nodes/' . $this->pve() . '/qemu/' . (int) $svc['remote_id'] . '/config', ['cipassword' => $password]);
    }

    public function power(array $svc, string $action): void
    {
        if (!in_array($action, ['start', 'stop', 'reboot'], true)) {
            $this->fail('Unknown power action');
        }
        $this->api('POST', '/nodes/' . $this->pve() . '/qemu/' . (int) $svc['remote_id'] . '/status/' . $action);
    }

    public function usage(array $svc): array
    {
        $s = $this->api('GET', '/nodes/' . $this->pve() . '/qemu/' . (int) $svc['remote_id'] . '/status/current');
        return ['disk_mb' => (int) (($s['disk'] ?? 0) / 1048576), 'traffic_mb' => (int) (($s['netout'] ?? 0) / 1048576)];
    }
}
