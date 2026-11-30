<?php
declare(strict_types=1);
namespace Hunter\Integrations\Registrars;

use Hunter\Core\{Http, Setting};
use Hunter\Integrations\{AwaitingCredentials, IntegrationException};

/**
 * Namecheap reseller API. Settings: namecheap_api_user, namecheap_api_key (secret), namecheap_username,
 * namecheap_client_ip (whitelisted server IP), namecheap_sandbox (1/0).
 * NOTE: must be verified with real/sandbox credentials.
 */
final class NamecheapRegistrar implements RegistrarDriver
{
    public function name(): string { return 'namecheap'; }

    public function configured(): bool
    {
        return Setting::has('namecheap_api_user') && Setting::has('namecheap_api_key') && Setting::has('namecheap_client_ip');
    }

    private function call(string $command, array $params): \SimpleXMLElement
    {
        if (!$this->configured()) {
            throw new AwaitingCredentials('Namecheap API credentials are not configured.');
        }
        $host = Setting::get('namecheap_sandbox') === '1' ? 'api.sandbox.namecheap.com' : 'api.namecheap.com';
        $q = [
            'ApiUser' => Setting::get('namecheap_api_user'),
            'ApiKey' => Setting::get('namecheap_api_key'),
            'UserName' => Setting::get('namecheap_username') ?: Setting::get('namecheap_api_user'),
            'ClientIp' => Setting::get('namecheap_client_ip'),
            'Command' => $command,
        ] + $params;
        $r = Http::request('POST', "https://{$host}/xml.response", ['body' => $q]);
        if ($r['error'] !== '' || $r['status'] === 0) {
            throw new IntegrationException('Namecheap connection failed: ' . $r['error']);
        }
        $xml = @simplexml_load_string($r['body']);
        if (!$xml) {
            throw new IntegrationException('Namecheap returned invalid XML.');
        }
        if ((string) $xml['Status'] !== 'OK') {
            throw new IntegrationException('Namecheap error: ' . (string) ($xml->Errors->Error ?? 'unknown'));
        }
        return $xml;
    }

    private static function split(string $domain): array
    {
        $p = explode('.', $domain, 2);
        return [$p[0], $p[1] ?? ''];
    }

    public function register(string $domain, int $years, array $c, array $ns): void
    {
        [$sld, $tld] = self::split($domain);
        $params = ['DomainName' => $domain, 'Years' => $years];
        foreach (['Registrant', 'Tech', 'Admin', 'AuxBilling'] as $role) {
            $params += [
                $role . 'FirstName' => $c['first'], $role . 'LastName' => $c['last'], $role . 'Address1' => $c['address'],
                $role . 'City' => $c['city'], $role . 'StateProvince' => $c['state'], $role . 'PostalCode' => $c['zip'],
                $role . 'Country' => $c['country'], $role . 'Phone' => $c['phone'], $role . 'EmailAddress' => $c['email'],
            ];
        }
        if ($ns) {
            $params['Nameservers'] = implode(',', $ns);
        }
        $xml = $this->call('namecheap.domains.create', $params);
        if (strtolower((string) ($xml->CommandResponse->DomainCreateResult['Registered'] ?? '')) !== 'true') {
            throw new IntegrationException('Namecheap did not confirm registration of ' . $domain);
        }
    }

    public function renew(string $domain, int $years): void
    {
        $this->call('namecheap.domains.renew', ['DomainName' => $domain, 'Years' => $years]);
    }

    public function setNameservers(string $domain, array $ns): void
    {
        [$sld, $tld] = self::split($domain);
        $this->call('namecheap.domains.dns.setCustom', ['SLD' => $sld, 'TLD' => $tld, 'Nameservers' => implode(',', $ns)]);
    }
}
