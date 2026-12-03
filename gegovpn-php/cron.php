<?php
// cPanel → Cron Jobs: har 30 daqiqada:  php /home/USER/public_html/PAPKA/cron.php
// Obuna tugashiga 1 kun qolganda eslatma yuboradi.
require_once __DIR__ . '/inc/app.php';
if (PHP_SAPI !== 'cli' && !hash_equals(substr((string)cfg('bot_token'), -8), (string)($_GET['key'] ?? ''))) { http_response_code(403); exit; }
foreach (core()->dueReminders() as $r) {
    tg('sendMessage', ['chat_id' => $r['user_id'], 'parse_mode' => 'HTML', 'reply_markup' => kb()->btn('🔄 Uzaytirish', 'buy')->get(),
        'text' => "⏰ <b>Obunangiz ertaga tugaydi</b> (" . dmy((int)$r['expire']) . ").\n\nUzilib qolmaslik uchun hoziroq uzaytiring 👇"]);
}
echo "ok\n";
