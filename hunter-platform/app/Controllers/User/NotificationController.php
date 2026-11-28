<?php
declare(strict_types=1);

namespace App\Controllers\User;

use App\Controllers\Controller;
use App\Core\Auth;
use App\Core\DB;

final class NotificationController extends Controller
{
    protected string $layout = 'layouts/app';

    public function index(): void
    {
        $uid = Auth::id();
        $created = Auth::user()['created_at'];
        $p = DB::paginate(
            'SELECT n.*, CASE WHEN n.user_id IS NULL THEN (SELECT COUNT(*) FROM notification_reads r WHERE r.notification_id = n.id AND r.user_id = ?) ELSE n.is_read END AS seen
             FROM notifications n WHERE n.user_id = ? OR (n.user_id IS NULL AND n.created_at >= ?) ORDER BY n.id DESC',
            [$uid, $uid, $created],
            20
        );
        $this->render('user/notifications', ['p' => $p]);
    }

    public function readAll(): void
    {
        $uid = Auth::id();
        DB::query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [$uid]);
        DB::query('INSERT IGNORE INTO notification_reads (notification_id, user_id) SELECT id, ? FROM notifications WHERE user_id IS NULL', [$uid]);
        if (\App\Core\Request::wantsJson()) {
            json(['ok' => true]);
        }
        flash('success', __('notifications.all_read'));
        back();
    }
}
