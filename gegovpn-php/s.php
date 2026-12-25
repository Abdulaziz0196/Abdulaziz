<?php
// Qisqa obuna havolasi: /s/<kod> — Marzban obunasini o'zgartirmay uzatadi (ilovalar shuni o'qiydi).
require_once __DIR__ . '/inc/app.php';
$code = (string)($_GET['c'] ?? '');
if ($code === '') { $qs = (string)($_SERVER['QUERY_STRING'] ?? ''); if (preg_match('/^[A-Za-z0-9]{4,16}$/', $qs)) $code = $qs; } // /s.php?KOD
if ($code === '' && !empty($_SERVER['PATH_INFO'])) $code = trim($_SERVER['PATH_INFO'], '/');
if (!preg_match('/^[A-Za-z0-9]{4,16}$/', $code)) { http_response_code(404); exit('not found'); }
try { $url = core()->keyByCode($code); } catch (Throwable $e) { $url = null; }
if (!$url) { http_response_code(404); exit('kod topilmadi'); }
$hdr = [];
$ch = curl_init($url);
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 8,
    // Har doim oddiy (base64 vless://) ro'yxat: Marzbanning sing-box/clash shablonlari bitta server bilan buziladi (urltest: missing tags)
    CURLOPT_HTTPHEADER => ['User-Agent: v2rayN/6.0', 'Accept: */*'],
    CURLOPT_HEADERFUNCTION => function ($c, $h) use (&$hdr) { if (strpos($h, ':') !== false) { [$k, $v] = explode(':', $h, 2); $hdr[strtolower(trim($k))] = trim($v); } return strlen($h); }]);
$body = curl_exec($ch); $st = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
if ($body === false || $st < 200 || $st >= 300) { http_response_code(502); exit('vpn server javobi: ' . ($st ?: 'ulanmadi')); }
http_response_code($st);
foreach (['content-type', 'subscription-userinfo', 'profile-title', 'profile-update-interval', 'content-disposition', 'support-url', 'profile-web-page-url', 'announce'] as $k)
    if (isset($hdr[$k])) header($k . ': ' . $hdr[$k]);
header('Cache-Control: no-store');
echo $body;
