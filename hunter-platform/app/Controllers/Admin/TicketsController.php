<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\AdminAuth;
use App\Core\DB;
use App\Core\Request;
use App\Core\Upload;
use App\Services\Notifier;

final class TicketsController extends AdminController
{
    public function index(): void
    {
        $st = Request::str('status');
        $where = ['1=1'];
        $params = [];
        if (in_array($st, ['open', 'answered', 'customer_reply', 'closed'], true)) {
            $where[] = 't.status = ?';
            $params[] = $st;
        } elseif ($st === '') {
            $where[] = "t.status IN ('open','customer_reply')";
        }
        if (($q = Request::str('q')) !== '') {
            $where[] = '(t.subject LIKE ? OR u.email LIKE ? OR t.id = ?)';
            array_push($params, "%$q%", "%$q%", (int) $q);
        }
        $p = DB::paginate('SELECT t.*, u.email FROM support_tickets t JOIN users u ON u.id = t.user_id WHERE ' . implode(' AND ', $where) . ' ORDER BY FIELD(t.priority, \'high\', \'normal\', \'low\'), t.last_reply_at DESC', $params, 25);
        $this->render('admin/tickets/index', ['p' => $p, 'status' => $st]);
    }

    public function show(string $id): void
    {
        $t = DB::row('SELECT t.*, u.email, u.name user_name FROM support_tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?', [(int) $id]);
        if (!$t) {
            abort(404);
        }
        $messages = DB::all('SELECT m.*, a.name admin_name, u.name user_name FROM ticket_messages m LEFT JOIN admins a ON a.id = m.admin_id LEFT JOIN users u ON u.id = m.user_id WHERE m.ticket_id = ? ORDER BY m.id', [$t['id']]);
        $this->render('admin/tickets/show', ['t' => $t, 'messages' => $messages]);
    }

    public function reply(string $id): void
    {
        $t = DB::row('SELECT * FROM support_tickets WHERE id = ?', [(int) $id]);
        if (!$t) {
            abort(404);
        }
        $msg = trim(Request::str('message'));
        $status = in_array(Request::str('status'), ['open', 'answered', 'customer_reply', 'closed'], true) ? Request::str('status') : 'answered';
        if ($msg !== '') {
            [$file, $err] = Upload::store('attachment');
            if ($err) {
                $this->fail($err);
            }
            DB::insert('ticket_messages', ['ticket_id' => $t['id'], 'admin_id' => AdminAuth::id(), 'message' => mb_substr($msg, 0, 10000), 'attachment' => $file]);
            Notifier::user((int) $t['user_id'], 'ticket_reply', ['id' => $t['id'], 'subject' => $t['subject']], '/tickets/' . $t['id'], 'info', true);
        }
        DB::update('support_tickets', ['status' => $status, 'last_reply_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $t['id']]);
        ActivityLog::log('admin.ticket.reply', 'ticket', (int) $t['id']);
        flash('success', __('admin.saved'));
        $this->go('/tickets/' . $t['id']);
    }

    public function messages(): void
    {
        if ($id = Request::int('read')) {
            DB::update('contact_messages', ['is_read' => 1], 'id = :id', ['id' => $id]);
        }
        $p = DB::paginate('SELECT * FROM contact_messages ORDER BY is_read, id DESC', [], 25);
        $this->render('admin/tickets/messages', ['p' => $p]);
    }
}
