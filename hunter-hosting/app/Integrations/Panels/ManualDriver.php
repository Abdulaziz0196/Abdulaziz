<?php
declare(strict_types=1);
namespace Hunter\Integrations\Panels;

use Hunter\Integrations\{AbstractDriver, ManualFulfillment};

/** Used for dedicated servers, SSL, email products and nodes without API: every action is done by an admin. */
final class ManualDriver extends AbstractDriver
{
    public function configured(): bool { return true; }
    public function test(): array { return ['ok' => true, 'message' => 'Manual node — nothing to test']; }
    public function create(array $svc, array $plan, array $user): array { throw new ManualFulfillment('Manual provisioning required.'); }
    public function suspend(array $svc): void { throw new ManualFulfillment('Suspend manually on the server.'); }
    public function unsuspend(array $svc): void { throw new ManualFulfillment('Unsuspend manually on the server.'); }
    public function terminate(array $svc): void { throw new ManualFulfillment('Terminate manually on the server.'); }
    public function setPassword(array $svc, string $password): void { throw new ManualFulfillment('Change the password manually.'); }
}
