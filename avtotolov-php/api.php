<?php
// AvtoTolov: kassalar uchun HTTP API
require __DIR__ . '/inc/lib.php';
header('Content-Type: application/json; charset=utf-8');
function out(array $a, int $code = 200): void { http_response_code($code); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
$key = $_SERVER['HTTP_X_API_KEY'] ?? ($_GET['api_key'] ?? '');
$k = kassa_by_key((string)$key);
if (!$k) out(['ok' => false, 'error' => 'API kalit noto\'g\'ri'], 401);
if (!kassa_usable($k)) out(['ok' => false, 'error' => 'kassa to\'xtatilgan yoki obuna tugagan'], 402);
$body = json_decode(file_get_contents('php://input') ?: '', true) ?: [];
$in = $body + $_POST + $_GET;
$a = $_GET['a'] ?? 'create';
function inv_json(array $i, array $k): array {
    return ['id' => (int)$i['id'], 'order_id' => $i['ref'], 'status' => $i['status'], 'amount' => (int)$i['amount'], 'base' => (int)$i['base'],
        'card' => $k['card'], 'expires_at' => (int)$i['expires'], 'paid_at' => (int)$i['paid_at']];
}
if ($a === 'create') {
    if (!$k['card']) out(['ok' => false, 'error' => 'kassada karta kiritilmagan'], 400);
    $inv = create_invoice((int)$k['id'], (int)($in['amount'] ?? 0), isset($in['ttl']) ? (int)$in['ttl'] : null, 'pay', substr((string)($in['order_id'] ?? ''), 0, 64));
    if (is_string($inv)) out(['ok' => false, 'error' => $inv], 400);
    out(['ok' => true] + inv_json($inv, $k));
}
if ($a === 'status') {
    if (isset($in['id'])) $inv = invoice((int)$in['id']);
    else { $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND ref=? ORDER BY id DESC LIMIT 1"); $s->execute([$k['id'], (string)($in['order_id'] ?? '')]); $inv = $s->fetch(); }
    if (!$inv || $inv['merchant_id'] != $k['id']) out(['ok' => false, 'error' => 'topilmadi'], 404);
    if ($inv['status'] === 'pending' && $inv['expires'] <= now()) { expire_invoices(); $inv = invoice((int)$inv['id']); }
    out(['ok' => true] + inv_json($inv, $k));
}
if ($a === 'notify') {          // Premium'siz ulash: telefon SMS/bildirishnomani shu manzilga yuboradi (matn yoki summa)
    $text = (string)($in['text'] ?? $in['message'] ?? '');
    $p = $text !== '' ? parse_payment($text) : (isset($in['amount']) ? ['amount' => (int)$in['amount'], 'income' => true] : null);
    if (!$p) out(['ok' => false, 'error' => 'summa topilmadi'], 400);
    if (!$p['income']) out(['ok' => true, 'result' => 'ignored']);
    $ins = db()->prepare('INSERT OR IGNORE INTO seen2(uid,chat_id,msg_id) VALUES(?,?,?)');    // bir xil xabarning takroriy yuborilishidan himoya (10 daqiqa)
    $ins->execute([(int)$k['owner'], -1, crc32($text . '|' . $p['amount']) ^ (int)floor(now() / 600)]);
    if ($ins->rowCount() < 1) out(['ok' => true, 'result' => 'duplicate']);
    out(['ok' => true, 'result' => on_income((int)$k['owner'], (int)$p['amount'], in_array(strtolower((string)($in['card'] ?? 'humo')), ['uz', 'uzcard'], true) ? 'uzcard' : 'humo')]);
}
if ($a === 'cancel') { out(['ok' => cancel_invoice((int)($in['id'] ?? 0), (int)$k['owner'])]); }
out(['ok' => false, 'error' => 'noma\'lum amal'], 400);
