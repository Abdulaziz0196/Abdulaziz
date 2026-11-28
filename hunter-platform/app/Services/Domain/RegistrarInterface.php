<?php
declare(strict_types=1);

namespace App\Services\Domain;

use App\Services\Hosting\ProvisionResult;

interface RegistrarInterface
{
    /** 'created' only when the registry/registrar confirmed the registration. */
    public function register(array $domain, int $years, array $nameservers): ProvisionResult;

    public function renew(array $domain, int $years): ProvisionResult;

    public function transfer(array $domain, string $eppCode): ProvisionResult;

    public function setNameservers(array $domain, array $nameservers): ProvisionResult;
}
