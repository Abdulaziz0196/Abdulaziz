<?php
declare(strict_types=1);
namespace Hunter\Core;

final class Audit
{
    public static function log(string $action, ?string $entity = null, ?int $entityId = null, array $meta = [], ?int $userId = null): void
    {
        try {
            $ip = PHP_SAPI === 'cli' ? 'cli' : (new Request())->ip();
            DB::insert('audit_logs', [
                'user_id' => $userId ?? Auth::id(),
                'action' => substr($action, 0, 60),
                'entity' => $entity,
                'entity_id' => $entityId,
                'ip' => $ip,
                'meta' => $meta ? json_encode($meta, JSON_UNESCAPED_UNICODE) : null,
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            error_log('Audit failed: ' . $e->getMessage());
        }
    }
}
