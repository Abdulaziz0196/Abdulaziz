<?php
declare(strict_types=1);

namespace App\Services\Hosting;

interface ProvisionerInterface
{
    /** Create the account. Must return 'created' ONLY when the server confirmed it. */
    public function create(array $account, array $plan, array $server, string $password): ProvisionResult;

    public function suspend(array $account, array $server, string $reason): ProvisionResult;

    public function unsuspend(array $account, array $server): ProvisionResult;

    public function terminate(array $account, array $server): ProvisionResult;
}
