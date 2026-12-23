<?php
// POST /ijaragaol (nginx shu faylga yo'naltiradi) — IjaragaOl boti VPN so'raydi. Sarlavha: X-Api-Key.
require_once __DIR__ . '/inc/ijaragaol.php';
try {
    $c = core();
    [$code, $out] = (new Ijaragaol($c, dirname((string)cfg('db_path')) . '/ijaragaol.lock'))
        ->handle(ijaragaol_key(), (string)($_SERVER['HTTP_X_API_KEY'] ?? ''), (string)$_SERVER['REQUEST_METHOD'], file_get_contents('php://input') ?: '');
} catch (Throwable $e) { error_log('ijaragaol: ' . $e->getMessage()); $code = 500; $out = ['ok' => false, 'error' => 'vaqtincha xato']; }
json_out($code, $out);
