<?php
declare(strict_types=1);
namespace Hunter\Integrations;

interface ServerDriver
{
    /** True when host + credentials are filled in. Does not contact the server. */
    public function configured(): bool;

    /** @return array{ok:bool,message:string} */
    public function test(): array;

    /**
     * @return array{remote_user:string,remote_pass:string,remote_id:string,ip:string,panel_url:string}
     */
    public function create(array $svc, array $plan, array $user): array;

    public function suspend(array $svc): void;
    public function unsuspend(array $svc): void;
    public function terminate(array $svc): void;
    public function setPassword(array $svc, string $password): void;

    /** start | stop | reboot (VPS only) */
    public function power(array $svc, string $action): void;

    /** @return array{disk_mb:int,traffic_mb:int} */
    public function usage(array $svc): array;
}
