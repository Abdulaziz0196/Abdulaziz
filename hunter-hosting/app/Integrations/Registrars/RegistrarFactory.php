<?php
declare(strict_types=1);
namespace Hunter\Integrations\Registrars;

final class RegistrarFactory
{
    public const AVAILABLE = ['manual' => 'Manual (admin registers by hand)', 'namecheap' => 'Namecheap API'];

    public static function make(string $name): RegistrarDriver
    {
        return match ($name) {
            'namecheap' => new NamecheapRegistrar(),
            default => new ManualRegistrar(),
        };
    }
}
