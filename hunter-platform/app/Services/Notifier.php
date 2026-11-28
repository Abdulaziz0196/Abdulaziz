<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\DB;
use App\Core\Lang;
use App\Core\Mailer;

/** In-app notifications (+ optional email) rendered in the recipient's language. */
final class Notifier
{
    public static function user(int $userId, string $key, array $vars = [], ?string $link = null, string $type = 'info', bool $email = false): void
    {
        $u = DB::row('SELECT id, email, name, lang, email_notifications FROM users WHERE id = ?', [$userId]);
        if (!$u) {
            return;
        }
        $lang = $u['lang'] ?: 'uz';
        DB::insert('notifications', [
            'user_id' => $userId,
            'type' => $type,
            'title' => Lang::in($lang, 'notify.' . $key . '.title', $vars),
            'body' => Lang::in($lang, 'notify.' . $key . '.body', $vars),
            'link' => $link,
        ]);
        if ($email && $u['email_notifications']) {
            Mailer::sendTemplate($u['email'], $lang, 'notification', [
                'name' => $u['name'],
                'title' => Lang::in($lang, 'notify.' . $key . '.title', $vars),
                'body' => Lang::in($lang, 'notify.' . $key . '.body', $vars),
                'link' => $link ? url($link) : null,
            ]);
        }
    }

    public static function unreadCount(int $userId): int
    {
        return (int) DB::value(
            'SELECT (SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0)
                  + (SELECT COUNT(*) FROM notifications n WHERE n.user_id IS NULL AND n.created_at >= (SELECT created_at FROM users WHERE id = ?)
                     AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id = n.id AND r.user_id = ?))',
            [$userId, $userId, $userId]
        );
    }
}
