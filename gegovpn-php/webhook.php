<?php
// Telegram shu manzilga har bir xabarni yuboradi (setup.php o'rnatadi).
require_once __DIR__ . '/inc/bot.php';
if (!hash_equals(tg_secret(), (string)($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? ''))) { http_response_code(403); exit; }
$up = json_decode(file_get_contents('php://input') ?: '', true);
http_response_code(200);
if (!is_array($up)) exit;
try { (new Bot(core()))->handle($up); }
catch (Throwable $e) { error_log('webhook: ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine()); }
