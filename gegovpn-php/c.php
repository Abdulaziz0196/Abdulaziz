<?php
// Reklama tugmasi bosilishini sanaydi va foydalanuvchini manzilga yo'naltiradi.
require_once __DIR__ . '/inc/app.php';
$bid = (int)($_GET['b'] ?? 0); $uid = (int)($_GET['u'] ?? 0);
$url = (string)core()->get("bc_url_$bid", '');
if ($bid <= 0 || !preg_match('#^https?://#i', $url)) { http_response_code(404); exit; }
if ($uid > 0 && core()->user($uid)) core()->bcClick($bid, $uid);
header('Location: ' . $url, true, 302);
