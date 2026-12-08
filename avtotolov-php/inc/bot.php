<?php
// AvtoTolov — bot menyulari (Uzbekcha).
function menu_kb(): array {
    return [
        [['text' => "➕ To'lov yaratish", 'callback_data' => 'new'], ['text' => "📋 To'lovlar", 'callback_data' => 'list']],
        [['text' => '🏪 Kassa', 'callback_data' => 'shop'], ['text' => '🔑 API', 'callback_data' => 'api']],
        [['text' => '💳 Obuna', 'callback_data' => 'sub'], ['text' => '❓ Ulash', 'callback_data' => 'help']],
    ];
}
function status_line(array $m): string {
    if ((int)$m['id'] === admin_id()) return '👑 Egasi (cheksiz)';
    $u = active_until($m);
    if ($m['blocked']) return '⛔ Bloklangan';
    if (now() >= $u) return "⏳ Muddat tugagan. Obuna to'lang.";
    $t = (int)$m['sub_until'] > now() ? 'Obuna' : 'Sinov';
    return "✅ $t: " . date('d.m.Y', $u) . ' gacha (' . max(1, (int)ceil(($u - now()) / 86400)) . ' kun)';
}
function show_menu(array $m, string $pre = ''): void {
    say((int)$m['id'], $pre . "🏦 <b>AvtoTolov</b>: Humo/Uzcard to'lovlarini avtomatik tasdiqlash\n\n" . status_line($m), menu_kb());
}
function show_shop(array $m): void {
    $biz = $m['biz_on'] ? '✅ ulangan' : "❌ ulanmagan (❓ Ulash)";
    say((int)$m['id'], "🏪 <b>Kassa</b>: " . esc($m['name']) . "\nKarta: " . ($m['card'] ? '<code>' . card_fmt($m['card']) . '</code>' : '—') .
        "\nWebhook: " . ($m['webhook_url'] ? esc($m['webhook_url']) : '—') . "\nBusiness: $biz\n" . status_line($m),
        [[['text' => '💳 Karta', 'callback_data' => 'set:card'], ['text' => '🏷 Nom', 'callback_data' => 'set:name']],
         [['text' => '🔗 Webhook URL', 'callback_data' => 'set:hook'], ['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function show_api(array $m): void {
    $base = rtrim((string)(cfg()['public'] ?? ''), '/');
    say((int)$m['id'], "🔑 <b>API</b>\nKalit (hech kimga bermang):\n<code>" . $m['api_key'] . "</code>\n\n" .
        "To'lov yaratish:\n<code>POST $base/api.php?a=create\nX-Api-Key: kalit\n{\"amount\":30000,\"order_id\":\"A1\"}</code>\n" .
        "Holat: <code>GET $base/api.php?a=status&amp;id=12</code>\n\n" .
        "To'langanda webhook URL ga POST {event,id,order_id,amount,paid_at} keladi, sarlavha <code>X-Signature</code> = HMAC-SHA256(tana, kalit).",
        [[['text' => '🔄 Kalitni almashtirish', 'callback_data' => 'rekey'], ['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function show_help(array $m): void {
    say((int)$m['id'], "❓ <b>Ulash</b>\n\n<b>Premium bo'lsa (avtomatik):</b>\n1) Telegram → Sozlamalar → Business → Chatbots\n2) Botni tanlang va faqat <b>HUMO Card</b> / <b>CardXabar</b> chatlariga ruxsat bering\n3) 🏪 Kassa → karta raqamingizni kiriting\n\n" .
        "Bot faqat o'sha chatlardagi «To'ldirish ➕» xabarlarini o'qiydi, boshqa yozishmalaringizni emas.\n\n<b>Premium bo'lmasa:</b> to'lov xabaridagi «✅ Qo'lda tasdiq» tugmasidan foydalaning.",
        [[['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function show_list(array $m): void {
    $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND kind='pay' ORDER BY id DESC LIMIT 10"); $s->execute([$m['id']]);
    $ic = ['pending' => '⏳', 'paid' => '✅', 'expired' => '⌛', 'cancelled' => '✖️'];
    $t = "📋 <b>So'nggi to'lovlar</b>\n";
    $rows = $s->fetchAll();
    foreach ($rows as $r) $t .= "\n{$ic[$r['status']]} #{$r['id']} · " . uzs((int)$r['amount']) . " · " . date('d.m H:i', (int)$r['created']) . ($r['ref'] !== '' ? ' · ' . esc($r['ref']) : '');
    if (!$rows) $t .= "\nHali yo'q.";
    $d = db()->prepare("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE merchant_id=? AND kind='pay' AND status='paid' AND paid_at>=?"); $d->execute([$m['id'], strtotime('today')]);
    [$c, $sum] = array_values($d->fetch());
    $t .= "\n\nBugun: <b>$c</b> ta · <b>" . uzs((int)$sum) . "</b> so'm";
    say((int)$m['id'], $t, [[['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function show_sub(array $m): void {
    $p = price();
    say((int)$m['id'], "💳 <b>Obuna</b>\n" . status_line($m) . "\n\nNarx: <b>" . uzs($p) . " so'm / 30 kun</b>.\nTo'lov avtomatik tasdiqlanadi.",
        [[['text' => "💳 To'lash (" . uzs($p) . ")", 'callback_data' => 'subpay'], ['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function send_invoice(int $to, array $inv, array $m): void {
    $left = max(1, (int)ceil(($inv['expires'] - now()) / 60));
    say($to, "🧾 <b>To'lov #{$inv['id']}</b>\nSumma: <b>" . uzs((int)$inv['amount']) . " so'm</b> (aynan shu summani o'tkazing!)\nKarta: <code>" . card_fmt($m['card']) . "</code>\nMuddat: $left daqiqa (" . date('H:i', (int)$inv['expires']) . ' gacha)',
        [[['text' => "✅ Qo'lda tasdiq", 'callback_data' => 'ok:' . $inv['id']], ['text' => '✖️ Bekor', 'callback_data' => 'x:' . $inv['id']]]]);
}
function need_active(array $m): bool {
    if (is_active($m)) return true;
    say((int)$m['id'], "⏳ Sinov/obuna muddati tugagan. Davom etish uchun obuna to'lang.", [[['text' => '💳 Obuna', 'callback_data' => 'sub']]]);
    return false;
}

function handle_message(array $msg): void {
    $from = $msg['from'] ?? []; if (empty($from['id']) || ($from['is_bot'] ?? false)) return;
    $text = trim((string)($msg['text'] ?? ''));
    $m = ensure_merchant($from); $id = (int)$m['id'];
    if ($text === '/start' || $text === '/menu') { save_state($id, ''); show_menu($m, $text === '/start' ? "Salom! 7 kun bepul sinab ko'ring.\n\n" : ''); return; }
    if ($id === admin_id() && preg_match('~^/(stat|narx|ber|blok)\b\s*(\d+)?\s*(\d+)?~u', $text, $mm)) { admin_cmd($mm[1], (int)($mm[2] ?? 0), (int)($mm[3] ?? 0)); return; }
    switch ($m['state']) {
        case 'amount':
            if (!need_active($m)) return;
            $a = (int)preg_replace('/\D/', '', $text);
            if (!$m['card']) { say($id, "Avval 🏪 Kassa → karta raqamini kiriting."); save_state($id, ''); return; }
            $inv = create_invoice($id, $a);
            if (is_string($inv)) { say($id, "❌ $inv. Summani qayta yuboring:"); return; }
            save_state($id, ''); send_invoice($id, $inv, $m); return;
        case 'card':
            if (!valid_card($text)) { say($id, "❌ Karta 16 raqam bo'lishi kerak. Qayta yuboring:"); return; }
            db()->prepare('UPDATE merchants SET card=? WHERE id=?')->execute([preg_replace('/\D/', '', $text), $id]);
            save_state($id, ''); show_shop(merchant($id)); return;
        case 'name':
            db()->prepare('UPDATE merchants SET name=? WHERE id=?')->execute([mb_substr($text, 0, 60), $id]);
            save_state($id, ''); show_shop(merchant($id)); return;
        case 'hook':
            $u = $text === '-' ? '' : $text;
            if ($u !== '' && !preg_match('~^https://[^\s]{4,300}$~', $u)) { say($id, "❌ https:// bilan boshlanadigan manzil yuboring (o'chirish uchun «-»):"); return; }
            db()->prepare('UPDATE merchants SET webhook_url=? WHERE id=?')->execute([$u, $id]);
            save_state($id, ''); show_shop(merchant($id)); return;
    }
    show_menu($m);
}

function handle_callback(array $cb): void {
    $from = $cb['from']; $id = (int)$from['id']; $d = (string)($cb['data'] ?? '');
    tg('answerCallbackQuery', ['callback_query_id' => $cb['id']]);
    $m = ensure_merchant($from);
    switch (true) {
        case $d === 'menu': save_state($id, ''); show_menu($m); return;
        case $d === 'shop': show_shop($m); return;
        case $d === 'api': show_api($m); return;
        case $d === 'help': show_help($m); return;
        case $d === 'list': show_list($m); return;
        case $d === 'sub': show_sub($m); return;
        case $d === 'new':
            if (!need_active($m)) return;
            if (!$m['card']) { say($id, "Avval karta raqamini kiriting:"); save_state($id, 'card'); return; }
            save_state($id, 'amount'); say($id, "Summani so'mda yuboring (masalan 30000):"); return;
        case $d === 'set:card': save_state($id, 'card'); say($id, "Karta raqamini yuboring (16 raqam, Humo yoki Uzcard):"); return;
        case $d === 'set:name': save_state($id, 'name'); say($id, 'Kassa nomini yuboring:'); return;
        case $d === 'set:hook': save_state($id, 'hook'); say($id, "Webhook URL yuboring (https://...). O'chirish: «-»"); return;
        case $d === 'rekey': db()->prepare('UPDATE merchants SET api_key=? WHERE id=?')->execute([new_key(), $id]); show_api(merchant($id)); return;
        case $d === 'subpay':
            $own = merchant(admin_id());
            if (!$own || !$own['card']) { say($id, "Obuna to'lovi hozircha sozlanmagan. Egasiga murojaat qiling."); return; }
            $inv = create_invoice(admin_id(), price(), 600, 'sub', '', (string)$id);
            if (is_string($inv)) { say($id, "❌ $inv"); return; }
            send_invoice($id, $inv, $own); return;
        case str_starts_with($d, 'ok:'): case str_starts_with($d, 'x:'):
            $inv = invoice((int)substr($d, strrpos($d, ':') + 1));
            // to'lovni egasi yoki (obuna hisobida) to'lovchi kassa boshqaradi
            if (!$inv || ($inv['merchant_id'] != $id && !($inv['kind'] === 'sub' && $inv['note'] == $id))) return;
            if ($inv['kind'] === 'sub') { if (str_starts_with($d, 'x:')) cancel_invoice((int)$inv['id'], (int)$inv['merchant_id']); else say($id, "Obuna to'lovi faqat avtomatik tasdiqlanadi (to'lagandan keyin 1 daqiqa kuting)."); return; }
            if (str_starts_with($d, 'ok:')) { say($id, mark_paid((int)$inv['id'], 'manual') ? "✅ Qo'lda tasdiqlandi." : 'Bu hisob allaqachon yopilgan.'); }
            else { say($id, cancel_invoice((int)$inv['id'], $id) ? '✖️ Bekor qilindi.' : 'Bu hisob allaqachon yopilgan.'); }
            return;
    }
}

function admin_cmd(string $c, int $a, int $b): void {
    $me = admin_id();
    if ($c === 'stat') {
        $q = fn($s) => (int)db()->query($s)->fetchColumn();
        say($me, "📊 Kassalar: " . $q('SELECT COUNT(*) FROM merchants') . " · faol: " . $q('SELECT COUNT(*) FROM merchants WHERE MAX(trial_until,sub_until)>' . now()) .
            " · Business: " . $q('SELECT COUNT(*) FROM merchants WHERE biz_on=1') . "\nTo'lovlar (to'langan): " . $q("SELECT COUNT(*) FROM invoices WHERE status='paid' AND kind='pay'") .
            "\nNarx: " . uzs(price()) . " so'm");
    } elseif ($c === 'narx' && $a > 0) { set_setting('price', (string)$a); say($me, "Narx: " . uzs($a) . " so'm");
    } elseif ($c === 'ber' && $a && $b) { $p = merchant($a); if ($p) { db()->prepare('UPDATE merchants SET sub_until=? WHERE id=?')->execute([max(now(), active_until($p)) + $b * 86400, $a]); say($me, "OK: $a ga $b kun"); } }
    elseif ($c === 'blok' && $a) { db()->prepare('UPDATE merchants SET blocked=1-blocked WHERE id=?')->execute([$a]); say($me, "Blok holati almashtirildi: $a"); }
    else say($me, "/stat · /narx 10000 · /ber ID KUN · /blok ID");
}

/** Business yangiliklari: ulanish va ulangan chatlardan kelgan xabarlar. */
function handle_business_connection(array $b): void {
    $uid = (int)($b['user']['id'] ?? 0); if (!$uid) return;
    $m = ensure_merchant($b['user']);
    $on = !empty($b['is_enabled']) ? 1 : 0;
    db()->prepare('UPDATE merchants SET biz_conn=?, biz_on=? WHERE id=?')->execute([$b['id'] ?? '', $on, $uid]);
    say($uid, $on ? "🔌 Business ulandi ✅\n" . ($m['card'] ? 'Endi to\'lovlar avtomatik tasdiqlanadi.' : "Endi 🏪 Kassa → karta raqamingizni kiriting.") : "🔌 Business uzildi. Avtomatik tasdiq to'xtadi.", [[['text' => '🏪 Kassa', 'callback_data' => 'shop']]]);
}
function handle_business_message(array $m): void {
    $cid = (string)($m['business_connection_id'] ?? '');
    $s = db()->prepare('SELECT * FROM merchants WHERE biz_conn=? AND biz_on=1'); $s->execute([$cid]);
    $mer = $s->fetch(); if (!$mer) return;
    $chat = (int)($m['chat']['id'] ?? 0); $mid = (int)($m['message_id'] ?? 0);
    // faqat bot (HUMO Card/CardXabar) yozgan xabarlar: odamlar soxta "pul tushdi" yoza olmasin
    if (empty($m['from']['is_bot']) || ($m['from']['id'] ?? 0) !== $chat) return;
    $allow = cfg()['bots'] ?? [];                                     // ixtiyoriy: ruxsat etilgan bot usernamelari
    if ($allow && !in_array(strtolower((string)($m['from']['username'] ?? '')), array_map('strtolower', $allow), true)) return;
    $ins = db()->prepare('INSERT OR IGNORE INTO seen(chat_id,msg_id) VALUES(?,?)'); $ins->execute([$chat, $mid]);
    if ($ins->rowCount() < 1) return;                                 // takroriy (tahrirlangan) xabar
    $p = parse_payment((string)($m['text'] ?? $m['caption'] ?? ''));
    logl("biz merchant={$mer['id']} bot=" . ($m['from']['username'] ?? '?') . ' amount=' . ($p['amount'] ?? '-') . ' income=' . (int)($p['income'] ?? 0));
    if (!$p || !$p['income']) return;
    if (!is_active($mer)) { say((int)$mer['id'], "⏳ Obuna tugagan: tushum {$p['amount']} so'm tasdiqlanmadi. Obuna to'lang."); return; }
    on_income((int)$mer['id'], $p['amount']);
}
