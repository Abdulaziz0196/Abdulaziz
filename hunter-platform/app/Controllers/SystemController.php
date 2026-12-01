<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\AdminAuth;
use App\Core\Auth;
use App\Core\DB;
use App\Core\Request;
use App\Core\Upload;
use App\Cron;
use App\Services\Payment\ClickGateway;
use App\Services\Payment\PaymeGateway;
use App\Services\Payment\PaymentService;

final class SystemController extends Controller
{
    /** Serve a private upload to its owner or to staff. */
    public function file(): void
    {
        $name = Request::str('f');
        $path = Upload::path($name);
        if (!$path) {
            abort(404);
        }
        $allowed = AdminAuth::check();
        if (!$allowed && Auth::check()) {
            $uid = Auth::id();
            $allowed = (bool) DB::value('SELECT 1 FROM payments WHERE receipt_file = ? AND user_id = ?', [$name, $uid])
                || (bool) DB::value('SELECT 1 FROM ticket_messages m JOIN support_tickets t ON t.id = m.ticket_id WHERE m.attachment = ? AND t.user_id = ?', [$name, $uid]);
        }
        if (!$allowed) {
            abort(403);
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($path) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . filesize($path));
        header('Content-Disposition: ' . ($mime === 'application/pdf' ? 'attachment' : 'inline') . '; filename="' . basename($path) . '"');
        header('Cache-Control: private, max-age=3600');
        readfile($path);
        exit;
    }

    private function clickHandle(int $action): void
    {
        $gw = new ClickGateway();
        $in = $_POST;
        $resp = PaymentService::isEnabled('click') ? $gw->handle($in, $action) : ['error' => -8, 'error_note' => 'Payment method disabled'];
        $pid = isset($resp['merchant_prepare_id']) ? (int) $resp['merchant_prepare_id'] : (isset($resp['merchant_confirm_id']) ? (int) $resp['merchant_confirm_id'] : null);
        PaymentService::logCallback('click', $pid, json_encode($in), json_encode($resp));
        json($resp);
    }

    public function clickPrepare(): void
    {
        $this->clickHandle(0);
    }

    public function clickComplete(): void
    {
        $this->clickHandle(1);
    }

    public function payme(): void
    {
        $raw = Request::raw();
        $gw = new PaymeGateway();
        $resp = $gw->handle(Request::header('Authorization'), $raw);
        PaymentService::logCallback('payme', null, $raw, json_encode($resp));
        // Payme expects HTTP 200 even for errors
        json($resp);
    }

    /** HTTP cron for hosts without CLI cron: /cron/run?token=CRON_TOKEN */
    public function cron(): void
    {
        $token = (string) config('app.cron_token', '');
        if ($token === '' || !hash_equals($token, Request::str('token'))) {
            abort(403);
        }
        json(['ok' => true, 'result' => Cron::run()]);
    }
}
