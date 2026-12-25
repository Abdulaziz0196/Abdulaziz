<?php
// Fon xizmati (systemd: gegovpn-ijaragaol): qabul qilingan to'lovlarni IjaragaOl'ga yuboradi, 30 daqiqada bir "ping".
// Sinov:  php ijaragaol_worker.php test https://s.gegonet.uz/ijaragaol
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/inc/ijaragaol.php';
if (ijaragaol_key() === '') { fwrite(STDERR, "IJARAGAOL_KEY yo'q\n"); exit(1); }
if (($argv[1] ?? '') === 'test') {
    $a = ij_post($argv[2], ['action' => 'ping'], $h1); echo ($a ? '✅' : '❌') . " Bizning manzil {$argv[2]}: " . ($a ? 'ishlayapti' : "http $h1") . "\n";
    $b = ij_post(IjNotify::URL, ['ping' => true], $h2); echo ($b ? '✅' : '❌') . ' IjaragaOl javobi: ' . ($b ? 'ulandi' : "http $h2" . ($h2 === 401 ? " (kalit mos emas)" : '')) . "\n";
    foreach ((new Ijaragaol(core()))->plans() as $p) echo "   {$p['days']} kun: " . uzs($p['price']) . "\n";
    exit($a && $b ? 0 : 1);
}
$n = new IjNotify(core(), function (array $b) { return ij_post(IjNotify::URL, $b); });
while (true) {
    try { $n->tick(); } catch (Throwable $e) { error_log('ijaragaol worker: ' . $e->getMessage()); }
    sleep(1);
}
