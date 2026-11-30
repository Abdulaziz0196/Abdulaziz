<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{Auth, DB, Mailer, Request};

final class SupportController extends AdminBase
{
    public function index(Request $r): string
    {
        $status = $r->str('status');
        $where = in_array($status, ['open', 'answered', 'customer_reply', 'closed'], true) ? 'WHERE t.status = ?' : '';
        $p = $this->paginate("SELECT t.*, u.name AS user_name FROM tickets t JOIN users u ON u.id = t.user_id {$where} ORDER BY (t.status IN ('open','customer_reply')) DESC, t.updated_at DESC", $where ? [$status] : [], $r);
        return $this->admin('tickets', $p + ['status' => $status, 'title' => t('admin.tickets')]);
    }

    public function show(Request $r): string
    {
        $t = DB::one('SELECT t.*, u.name AS user_name, u.email FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?', [(int) $r->params['id']]);
        if (!$t) {
            return $this->notFound();
        }
        $msgs = DB::all('SELECT m.*, u.name FROM ticket_messages m JOIN users u ON u.id = m.user_id WHERE m.ticket_id = ? ORDER BY m.id', [$t['id']]);
        return $this->admin('ticket', ['ticket' => $t, 'messages' => $msgs, 'title' => '#' . $t['id'] . ' ' . $t['subject']]);
    }

    public function reply(Request $r): string
    {
        $t = DB::one('SELECT * FROM tickets WHERE id = ?', [(int) $r->params['id']]);
        if (!$t) {
            return $this->notFound();
        }
        $self = '/admin/tickets/' . $t['id'];
        if ($r->str('do') === 'close') {
            DB::update('tickets', ['status' => 'closed', 'updated_at' => now()], 'id = ?', [$t['id']]);
            redirect($self);
        }
        $body = $r->str('body');
        if (mb_strlen($body) < 2 || mb_strlen($body) > 10000) {
            $this->back($r, $self, 'ticket.invalid');
        }
        DB::insert('ticket_messages', ['ticket_id' => $t['id'], 'user_id' => Auth::id(), 'is_staff' => 1, 'body' => $body, 'created_at' => now()]);
        DB::update('tickets', ['status' => 'answered', 'updated_at' => now()], 'id = ?', [$t['id']]);
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$t['user_id']]);
        if ($user) {
            Mailer::toUser($user, 'mail.ticket.subject', 'ticket_reply', ['ticket' => $t, 'body' => $body, 'link' => abs_url('account/tickets/' . $t['id'])]);
        }
        redirect($self);
    }
}
