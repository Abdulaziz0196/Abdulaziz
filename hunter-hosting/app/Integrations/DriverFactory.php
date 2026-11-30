<?php
declare(strict_types=1);
namespace Hunter\Integrations;

use Hunter\Integrations\Panels\{IspManagerDriver, CpanelDriver, PleskDriver, ManualDriver};
use Hunter\Integrations\Vps\ProxmoxDriver;

final class DriverFactory
{
    public static function make(array $node): ServerDriver
    {
        return match ($node['type']) {
            'ispmanager' => new IspManagerDriver($node),
            'cpanel' => new CpanelDriver($node),
            'plesk' => new PleskDriver($node),
            'proxmox' => new ProxmoxDriver($node),
            default => new ManualDriver($node),
        };
    }

    /** Node types that can host each product type. */
    public static function typesFor(string $planType): array
    {
        return match ($planType) {
            'hosting' => ['ispmanager', 'cpanel', 'plesk'],
            'vps' => ['proxmox'],
            default => ['manual'],
        };
    }
}
