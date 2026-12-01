<?php
declare(strict_types=1);

namespace App\Controllers\User;

use App\Controllers\Controller;
use App\Core\ActivityLog;
use App\Core\Auth;
use App\Core\DB;
use App\Core\RateLimiter;
use App\Core\Upload;

final class TicketController extends Controller
{
    protected string $layout = 'layouts/app';
    public const DEPARTMENTS = ['general', 'smm', 'hosting', 'domain', 'billing', 'technical'];

    public function index(): void
    {
        $p = DB::paginate('SELECT t.*, (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) msgs FROM support_tickets t WHERE t.user_id = ? ORDER BY FIELD(t.status, \'answered\', \'open\', \'customer_reply\', \'closed\'), t.last_reply_at DESC', [Auth::id()], 15);
        $this->render('user/tickets', ['p' => $p]);
    }

    public function create(): void
    {
        $orders = DB::all('SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 30', [Auth::id()]);
        $this->render('user/ticket_create', ['orders' => $orders]);
    }

    public function store(): void
    {
        if (!RateLimiter::hit('ticket:' . Auth::id(), 5, 3600)) {
            $this->fail(__('errors.429'));
        }
        $d = $this->validate([
            'subject' => 'required|min:3|max:190',
            'department' => 'required|in:' . implode(',', self::DEPARTMENTS),
            'priority' => 'required|in:low,normal,high',
            'message' => 'required|min:5|max:10000',
            'order_id' => 'integer',
        ]);
        [$file, $err] = Upload::store('attachment');
        if ($err) {
            $this->fail($err);
        }
        $orderId = $d['order_id'] && DB::value('SELECT 1 FROM orders WHERE id = ? AND user_id = ?', [(int) $d['order_id'], Auth::id()]) ? (int) $d['order_id'] : null;
        $id = DB::transaction(static function () use ($d, $file, $orderId): int {
            $id = DB::insert('support_tickets', [
                'user_id' => Auth::id(), 'subject' => strip_tags($d['subject']), 'department' => $d['department'], 'priority' => $d['priority'],
                'order_id' => $orderId, 'status' => 'open', 'last_reply_at' => date('Y-m-d H:i:s'),
            ]);
            DB::insert('ticket_messages', ['ticket_id' => $id, 'user_id' => Auth::id(), 'message' => $d['message'], 'attachment' => $file]);
            return $id;
        });
        ActivityLog::log('ticket.created', 'ticket', $id);
        flash('success', __('tickets.created'));
        redirect(url('/tickets/' . $id));
    }

    private function own(string $id): array
    {
        $t = DB::row('SELECT * FROM support_tickets WHERE id = ? AND user_id = ?', [(int) $id, Auth::id()]);
        if (!$t) {
            abort(404);
        }
        return $t;
    }

    public function show(string $id): void
    {
        $t = $this->own($id);
        $messages = DB::all('SELECT m.*, a.name admin_name FROM ticket_messages m LEFT JOIN admins a ON a.id = m.admin_id WHERE m.ticket_id = ? ORDER BY m.id', [$t['id']]);
        $this->render('user/ticket_show', ['t' => $t, 'messages' => $messages]);
    }

    public function reply(string $id): void
    {
        $t = $this->own($id);
        if (!RateLimiter::hit('ticket-reply:' . Auth::id(), 20, 600)) {
            $this->fail(__('errors.429'));
        }
        $d = $this->validate(['message' => 'required|min:1|max:10000']);
        [$file, $err] = Upload::store('attachment');
        if ($err) {
            $this->fail($err);
        }
        DB::insert('ticket_messages', ['ticket_id' => $t['id'], 'user_id' => Auth::id(), 'message' => $d['message'], 'attachment' => $file]);
        DB::update('support_tickets', ['status' => 'customer_reply', 'last_reply_at' => date('Y-m-d H:i:s')], 'id = :id', ['id' => $t['id']]);
        flash('success', __('tickets.replied'));
        redirect(url('/tickets/' . $t['id']));
    }

    public function close(string $id): void
    {
        $t = $this->own($id);
        DB::update('support_tickets', ['status' => 'closed'], 'id = :id', ['id' => $t['id']]);
        flash('success', __('tickets.closed'));
        redirect(url('/tickets/' . $t['id']));
    }
}
