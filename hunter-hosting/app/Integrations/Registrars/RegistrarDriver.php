<?php
declare(strict_types=1);
namespace Hunter\Integrations\Registrars;

interface RegistrarDriver
{
    public function name(): string;

    /** True when API credentials are filled in (does not contact the registrar). */
    public function configured(): bool;

    /**
     * @param array{first:string,last:string,email:string,phone:string,address:string,city:string,state:string,zip:string,country:string} $contact
     * @param string[] $nameservers
     */
    public function register(string $domain, int $years, array $contact, array $nameservers): void;

    public function renew(string $domain, int $years): void;

    /** @param string[] $nameservers */
    public function setNameservers(string $domain, array $nameservers): void;
}
