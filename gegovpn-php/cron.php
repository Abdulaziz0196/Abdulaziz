<?php
// cPanel → Cron Jobs: har 30 daqiqada:  php /home/USER/public_html/PAPKA/cron.php
// Obuna tugashiga 1 kun qolganda eslatma yuboradi.
require_once __DIR__ . '/inc/bot.php';
if (PHP_SAPI !== 'cli' && !hash_equals(substr((string)cfg('bot_token'), -8), (string)($_GET['key'] ?? ''))) { http_response_code(403); exit; }
foreach (core()->dueReminders() as $r) {
    $lang = user_lang(core()->user((int)$r['user_id']) ?: []);
    tg('sendMessage', ['chat_id' => $r['user_id'], 'parse_mode' => 'HTML', 'reply_markup' => kb()->btn(L::t($lang, 'b_extend'), 'buy')->get(),
        'text' => L::t($lang, 'remind', dmy((int)$r['expire']))]);
}
foreach (core()->freeEnded() as $r) {
    $lang = user_lang(core()->user((int)$r['user_id']) ?: []);
    tg('sendMessage', ['chat_id' => $r['user_id'], 'parse_mode' => 'HTML', 'reply_markup' => kb()->btn(L::t($lang, 'b_free'), 'free')->row()->btn(L::t($lang, 'b_extend'), 'buy')->get(), 'text' => L::t($lang, 'free_end')]);
}
foreach (game()->due() as $r) {
    $lang = user_lang(core()->user($r['user_id']) ?: []);
    tg('sendMessage', ['chat_id' => $r['user_id'], 'parse_mode' => 'HTML', 'reply_markup' => kb()->btn(L::t($lang, 'g_b_ext', rub(Price::kop(game()->price()))), 'game:buy')->get(),
        'text' => $r['end'] ? L::t($lang, 'g_rem_end') : L::t($lang, 'g_rem', dmyhm($r['expire']))]);
}
echo "ok\n";
