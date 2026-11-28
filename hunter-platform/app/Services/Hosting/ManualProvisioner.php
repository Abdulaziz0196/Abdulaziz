<?php
declare(strict_types=1);

namespace App\Services\Hosting;

/** No API: staff create the account by hand and mark it active in the admin panel. */
final class ManualProvisioner implements ProvisionerInterface
{
    public function create(array $account, array $plan, array $server, string $password): ProvisionResult
    {
        return new ProvisionResult('pending', 'Manual provisioning: awaiting staff');
    }

    public function suspend(array $account, array $server, string $reason): ProvisionResult
    {
        return new ProvisionResult('pending', 'Suspend manually on the server');
    }

    public function unsuspend(array $account, array $server): ProvisionResult
    {
        return new ProvisionResult('pending', 'Unsuspend manually on the server');
    }

    public function terminate(array $account, array $server): ProvisionResult
    {
        return new ProvisionResult('pending', 'Terminate manually on the server');
    }
}
