<?php
// Moskva o'yin serveri (server/game_agent.py) shu yerdan faol kalitlarni oladi. Sarlavha: X-Game-Key.
require_once __DIR__ . '/inc/bot.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { json_out(405, ['ok' => false]); exit; }
try { [$code, $out] = game()->sync((string)($_SERVER['HTTP_X_GAME_KEY'] ?? ''), json_decode(file_get_contents('php://input') ?: '', true)); }
catch (Throwable $e) { error_log('game_sync: ' . $e->getMessage()); $code = 500; $out = ['ok' => false]; }
json_out($code, $out);
