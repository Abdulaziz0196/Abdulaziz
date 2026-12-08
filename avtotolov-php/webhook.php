<?php
// AvtoTolov: Telegram webhook
require __DIR__ . '/inc/lib.php';
require __DIR__ . '/inc/bot.php';
if (!hash_equals((string)(cfg()['secret'] ?? ''), (string)($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? ''))) { http_response_code(403); exit; }
$u = json_decode(file_get_contents('php://input') ?: '', true) ?: [];
try {
    if (isset($u['business_connection'])) handle_business_connection($u['business_connection']);
    elseif ($b = $u['business_message'] ?? $u['edited_business_message'] ?? null) handle_business_message($b);
    elseif (isset($u['callback_query'])) handle_callback($u['callback_query']);
    elseif (isset($u['message'])) handle_message($u['message']);
} catch (Throwable $e) { logl('ERR ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine()); }
echo 'ok';
