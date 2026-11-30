<?php
declare(strict_types=1);

namespace App\Core;

final class ActivityLog
{
    /**
     * @param string|null $actorType user|admin|system|guest (auto-detected when null)
     */
    public static function log(string $action, ?string $entityType = null, ?int $entityId = null, array $details = [], ?string $actorType = null, ?int $actorId = null): void
    {
        try {
            if ($actorType === null) {
                if (PHP_SAPI === 'cli') {
                    $actorType = 'system';
                } elseif (AdminAuth::id()) {
                    [$actorType, $actorId] = ['admin', AdminAuth::id()];
                } elseif (Auth::id()) {
                    [$actorType, $actorId] = ['user', Auth::id()];
                } else {
                    $actorType = 'guest';
                }
            }
            DB::insert('activity_logs', [
                'actor_type' => $actorType,
                'actor_id' => $actorId,
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'ip' => PHP_SAPI === 'cli' ? null : Request::ip(),
                'user_agent' => PHP_SAPI === 'cli' ? 'cli' : Request::userAgent(),
                'details' => $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : null,
            ]);
        } catch (\Throwable $e) {
            ErrorHandler::log($e);
        }
    }
}
