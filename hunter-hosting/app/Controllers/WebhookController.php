<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\Request;
use Hunter\Integrations\Payments\{ClickGateway, PaymeGateway};

final class WebhookController extends Controller
{
    public function click(Request $r): string
    {
        try {
            return $this->json(ClickGateway::handle($r->post));
        } catch (\Throwable $e) {
            error_log('Click webhook error: ' . $e->getMessage());
            return $this->json(['error' => -9, 'error_note' => 'Internal error']);
        }
    }

    public function payme(Request $r): string
    {
        $req = json_decode($r->body(), true);
        if (!is_array($req)) {
            return $this->json(['error' => ['code' => -32700, 'message' => 'Parse error'], 'id' => null]);
        }
        $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
        if ($auth === null && function_exists('getallheaders')) {
            foreach (getallheaders() as $k => $v) {
                if (strtolower($k) === 'authorization') {
                    $auth = $v;
                }
            }
        }
        return $this->json(PaymeGateway::handle($req, $auth));
    }
}
