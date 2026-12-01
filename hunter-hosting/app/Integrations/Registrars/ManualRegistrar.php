<?php
declare(strict_types=1);
namespace Hunter\Integrations\Registrars;

use Hunter\Integrations\ManualFulfillment;

/** Default registrar: domain orders land in the admin task queue (register at the registrar's cabinet by hand). */
final class ManualRegistrar implements RegistrarDriver
{
    public function name(): string { return 'manual'; }
    public function configured(): bool { return false; }
    public function register(string $domain, int $years, array $contact, array $nameservers): void { throw new ManualFulfillment('Register ' . $domain . ' manually at the registrar.'); }
    public function renew(string $domain, int $years): void { throw new ManualFulfillment('Renew ' . $domain . ' manually at the registrar.'); }
    public function setNameservers(string $domain, array $nameservers): void { throw new ManualFulfillment('Change nameservers of ' . $domain . ' manually at the registrar.'); }
}
