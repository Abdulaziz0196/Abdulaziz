<?php
declare(strict_types=1);
namespace Hunter\Integrations;

use Hunter\Core\{Config, Crypto, Http};

abstract class AbstractDriver implements ServerDriver
{
    protected array $node;
    protected string $secret;

    /** @param array $node a server_nodes row */
    public function __construct(array $node)
    {
        $this->node = $node;
        $this->secret = Crypto::decrypt($node['secret_enc'] ?? null);
    }

    public function configured(): bool
    {
        return $this->node['host'] !== '' && $this->node['username'] !== '' && $this->secret !== '';
    }

    protected function requireConfigured(): void
    {
        if (!$this->configured()) {
            throw new AwaitingCredentials('Server node "' . $this->node['name'] . '" has no host/credentials yet.');
        }
    }

    protected function baseUrl(int $defaultPort): string
    {
        $port = (int) $this->node['port'] ?: $defaultPort;
        // Plain HTTP is only allowed in debug mode (local mock servers in tests); production always uses HTTPS.
        $scheme = (Config::get('debug', false) && ($this->extra()['scheme'] ?? '') === 'http') ? 'http' : 'https';
        return $scheme . '://' . $this->node['host'] . ':' . $port;
    }

    protected function verify(): bool
    {
        return (bool) $this->node['verify_ssl'];
    }

    protected function extra(): array
    {
        $d = json_decode((string) ($this->node['extra'] ?? ''), true);
        return is_array($d) ? $d : [];
    }

    protected function fail(string $msg): never
    {
        throw new IntegrationException($msg);
    }

    public function power(array $svc, string $action): void
    {
        throw new IntegrationException('Power actions are not supported for this server type.');
    }

    public function usage(array $svc): array
    {
        return ['disk_mb' => 0, 'traffic_mb' => 0];
    }

    /** Hosting account login names: lowercase letters/digits, max 16, must start with a letter. */
    public static function makeUsername(string $domainOrName, int $serviceId): string
    {
        $base = strtolower(preg_replace('/[^a-z0-9]/i', '', explode('.', $domainOrName)[0]) ?? '');
        $base = ltrim($base, '0123456789');
        if ($base === '') {
            $base = 'hh';
        }
        return substr($base, 0, 8) . 'h' . $serviceId;
    }
}
