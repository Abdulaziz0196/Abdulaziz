<?php
declare(strict_types=1);

namespace App\Services\Domain;

use App\Services\Hosting\ProvisionResult;

/**
 * Default registrar: staff register the domain at the registry (e.g. cctld.uz reseller
 * panel) and mark it active in the admin panel. Add an API driver (e.g. ResellerClub,
 * Namecheap, OpenProvider) by implementing RegistrarInterface and registering it in DomainService::registrar().
 */
final class ManualRegistrar implements RegistrarInterface
{
    public function register(array $domain, int $years, array $nameservers): ProvisionResult
    {
        return new ProvisionResult('pending', 'Manual registration required');
    }

    public function renew(array $domain, int $years): ProvisionResult
    {
        return new ProvisionResult('pending', 'Manual renewal required at registrar');
    }

    public function transfer(array $domain, string $eppCode): ProvisionResult
    {
        return new ProvisionResult('pending', 'Manual transfer required');
    }

    public function setNameservers(array $domain, array $nameservers): ProvisionResult
    {
        return new ProvisionResult('pending', 'Update nameservers manually at registrar');
    }
}
