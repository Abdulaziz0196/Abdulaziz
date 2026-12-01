<?php
declare(strict_types=1);

namespace App\Services\Hosting;

/** status: created (confirmed by server), pending (needs staff action), error */
final class ProvisionResult
{
    public function __construct(
        public readonly string $status,
        public readonly string $message = '',
        public readonly array $data = []
    ) {
    }
}
