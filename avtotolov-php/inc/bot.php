<?php
// AvtoTolov — bot menyulari (Uzbekcha).
function menu_kb(array $m = []): array {
    $kb = [
        [['text' => "➕ To'lov yaratish", 'callback_data' => 'new'], ['text' => "📋 To'lovlar", 'callback_data' => 'list']],
        [['text' => '🏪 Kassa', 'callback_data' => 'shop'], ['text' => '🔑 API', 'callback_data' => 'api']],
        [['text' => '💳 Obuna', 'callback_data' => 'sub'], ['text' => '❓ Ulash', 'callback_data' => 'help']],
    ];
    if ((int)($m['id'] ?? 0) === admin_id()) $kb[] = [['text' => '👑 Admin panel', 'callback_data' => 'adm']];
    return $kb;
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
    say((int)$m['id'], $pre . "🏦 <b>AvtoTolov</b>: Humo/Uzcard to'lovlarini avtomatik tasdiqlash\n🆔 ID: <code>{$m['id']}</code>\n\n" . status_line($m), menu_kb($m));
}
function show_shop(array $m): void {
    $biz = $m['biz_on'] ? '✅ ulangan' : "❌ ulanmagan (❓ Ulash)";
    say((int)$m['id'], "🏪 <b>Kassa</b>: " . esc($m['name']) . "\n🆔 ID: <code>{$m['id']}</code>\nKarta: " . ($m['card'] ? '<code>' . card_fmt($m['card']) . '</code>' : '—') .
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
        "Bot faqat o'sha chatlardagi «To'ldirish ➕» xabarlarini o'qiydi, boshqa yozishmalaringizni emas.\n\n<b>Premium bo'lmasa (SMS/bildirishnoma orqali):</b>\nTelefoningiz to'lov xabarini bizga o'zi yuboradi. 🔑 API bo'limidagi kalitdan foydalaning:\n• Android: MacroDroid/Tasker «Bildirishnoma keldi» (Telegram yoki SMS) → HTTP POST\n• iPhone: Buyruqlar (Shortcuts) → Avtomatlashtirish → «Xabar» (SMS) → «URL ttarkibini olish» (POST)\nManzil: <code>" . rtrim((string)(cfg()['public'] ?? ''), '/') . "/api.php?a=notify</code>\nSarlavha: <code>X-Api-Key: kalit</code>, tana: <code>{\"text\":\"xabar matni\"}</code>\n\nYoki «✅ Qo'lda tasdiq» tugmasi.",
        [[['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function show_list(array $m): void {
    $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND kind='pay' ORDER BY id DESC LIMIT 10"); $s->execute([$m['id']]);
    $ic = ['pending' => '⏳', 'paid' => '✅', 'expired' => '⌛', 'cancelled' => '✖️'];
    $t = "📋 <b>So'nggi to'lovlar</b>\n";
    $rows = $s->fetchAll();
    foreach ($rows as $r) $t .= "\n{$ic[$r['status']]} #{$r['id']} · " . uzs((int)$r['amount']) . " · " . date('d.m H:i', (int)$r['created']) . ($r['ref'] !== '' ? ' · ' . esc($r['ref']) : '');
    if (!$rows) $t .= "\nHali yo'q.";
    $t .= "\n";
    foreach (['Bugun' => strtotime('today'), '7 kun' => now() - 7 * 86400, '30 kun' => now() - 30 * 86400] as $lbl => $since) {
        $d = db()->prepare("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE merchant_id=? AND kind='pay' AND status='paid' AND paid_at>=?"); $d->execute([$m['id'], $since]);
        [$c, $sum] = array_values($d->fetch());
        $t .= "\n$lbl: <b>$c</b> ta · <b>" . uzs((int)$sum) . "</b> so'm";
    }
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
        case 'asearch': case 'aprice': case 'abc':
            if ($id !== admin_id()) { save_state($id, ''); return; }
            admin_input($m['state'], $text); return;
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
        case str_starts_with($d, 'adm'): if ($id === admin_id()) admin_cb($d); return;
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
    $mer = $s->fetch();
    if (!$mer && $cid !== '') {                                       // ulanish hodisasi bizgacha yetmagan: Telegramdan so'raymiz
        $r = tg('getBusinessConnection', ['business_connection_id' => $cid]);
        $bc = $r['result'] ?? null;
        if ($bc && !empty($bc['is_enabled']) && !empty($bc['user']['id'])) {
            ensure_merchant($bc['user']);
            db()->prepare('UPDATE merchants SET biz_conn=?, biz_on=1 WHERE id=?')->execute([$cid, $bc['user']['id']]);
            $s->execute([$cid]); $mer = $s->fetch();
        }
    }
    if (!$mer) return;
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

// ---------- Admin panel ----------
function admin_home(): void {
    $q = fn($s, $a = []) => (function() use ($s, $a) { $st = db()->prepare($s); $st->execute($a); return array_values($st->fetch()); })();
    $n = now(); $day = strtotime('today');
    [$all] = $q('SELECT COUNT(*) FROM merchants');
    [$act] = $q('SELECT COUNT(*) FROM merchants WHERE MAX(trial_until,sub_until)>? AND blocked=0', [$n]);
    [$paidSub] = $q('SELECT COUNT(*) FROM merchants WHERE sub_until>?', [$n]);
    [$biz] = $q('SELECT COUNT(*) FROM merchants WHERE biz_on=1');
    [$c1, $s1] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='pay' AND status='paid' AND paid_at>=?", [$day]);
    [$c30, $s30] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='pay' AND status='paid' AND paid_at>=?", [$n - 30 * 86400]);
    [$ic, $is] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='sub' AND status='paid' AND paid_at>=?", [$n - 30 * 86400]);
    say(admin_id(), "👑 <b>Admin panel</b>\n\nKassalar: <b>$all</b> · faol: <b>$act</b> · obunali: <b>$paidSub</b> · Business: <b>$biz</b>\n\n" .
        "Bugun to'lovlar: <b>$c1</b> ta · " . uzs((int)$s1) . " so'm\n30 kun: <b>$c30</b> ta · " . uzs((int)$s30) . " so'm\n" .
        "Obuna daromadi (30 kun): <b>$ic</b> ta · " . uzs((int)$is) . " so'm\nObuna narxi: <b>" . uzs(price()) . "</b> so'm",
        [[['text' => '👥 Kassalar', 'callback_data' => 'adm:l:0'], ['text' => '🔎 ID bo\'yicha', 'callback_data' => 'adm:find']],
         [['text' => '💲 Obuna narxi', 'callback_data' => 'adm:price'], ['text' => '📢 Hammaga xabar', 'callback_data' => 'adm:bc']],
         [['text' => '⬅️ Menyu', 'callback_data' => 'menu']]]);
}
function admin_list(int $page): void {
    $per = 8;
    $st = db()->prepare('SELECT * FROM merchants ORDER BY created DESC LIMIT ? OFFSET ?'); $st->execute([$per + 1, $page * $per]);
    $rows = $st->fetchAll(); $more = count($rows) > $per; $rows = array_slice($rows, 0, $per);
    $kb = [];
    foreach ($rows as $r) {
        $ico = $r['blocked'] ? '⛔' : (is_active($r) ? '✅' : '⏳');
        $kb[] = [['text' => "$ico {$r['id']} · " . mb_substr($r['name'], 0, 22) . ($r['biz_on'] ? ' 🔌' : ''), 'callback_data' => 'adm:m:' . $r['id']]];
    }
    $nav = [];
    if ($page > 0) $nav[] = ['text' => '◀️', 'callback_data' => 'adm:l:' . ($page - 1)];
    if ($more) $nav[] = ['text' => '▶️', 'callback_data' => 'adm:l:' . ($page + 1)];
    if ($nav) $kb[] = $nav;
    $kb[] = [['text' => '⬅️ Admin', 'callback_data' => 'adm']];
    say(admin_id(), "👥 <b>Kassalar</b> (sahifa " . ($page + 1) . ")\n✅ faol · ⏳ muddat tugagan · ⛔ blok · 🔌 Business" . ($rows ? '' : "\n\nHali yo'q."), $kb);
}
function admin_merchant(int $id): void {
    $m = merchant($id);
    if (!$m) { say(admin_id(), "Kassa topilmadi: $id", [[['text' => '⬅️ Admin', 'callback_data' => 'adm']]]); return; }
    $st = db()->prepare("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE merchant_id=? AND kind='pay' AND status='paid'"); $st->execute([$id]);
    [$c, $sum] = array_values($st->fetch());
    say(admin_id(), "🏪 <b>" . esc($m['name']) . "</b>\n🆔 <code>$id</code>" . ($m['username'] ? ' · @' . esc($m['username']) : '') .
        "\nKarta: " . ($m['card'] ? '<code>' . card_fmt($m['card']) . '</code>' : '—') . "\nWebhook: " . ($m['webhook_url'] ? esc($m['webhook_url']) : '—') .
        "\nBusiness: " . ($m['biz_on'] ? '✅' : '❌') . "\n" . status_line($m) . "\nRo'yxatdan o'tgan: " . date('d.m.Y', (int)$m['created']) .
        "\nQabul qilingan to'lovlar: <b>$c</b> ta · <b>" . uzs((int)$sum) . "</b> so'm",
        [[['text' => '+7 kun', 'callback_data' => "adm:g:$id:7"], ['text' => '+30 kun', 'callback_data' => "adm:g:$id:30"], ['text' => '+90 kun', 'callback_data' => "adm:g:$id:90"]],
         [['text' => $m['blocked'] ? '✅ Blokdan chiqarish' : '⛔ Bloklash', 'callback_data' => 'adm:b:' . $id], ['text' => '✉️ Xabar', 'callback_data' => 'adm:dm:' . $id]],
         [['text' => '⬅️ Kassalar', 'callback_data' => 'adm:l:0']]]);
}
function admin_cb(string $d): void {
    $me = admin_id(); $p = explode(':', $d);
    switch ($p[1] ?? '') {
        case '': save_state($me, ''); admin_home(); return;
        case 'l': admin_list((int)($p[2] ?? 0)); return;
        case 'm': admin_merchant((int)($p[2] ?? 0)); return;
        case 'g':
            $id = (int)$p[2]; $days = (int)$p[3]; $m = merchant($id); if (!$m) return;
            db()->prepare('UPDATE merchants SET sub_until=?, rem=0 WHERE id=?')->execute([max(now(), active_until($m)) + $days * 86400, $id]);
            say($id, "🎁 Obunangiz $days kunga uzaytirildi.");
            admin_merchant($id); return;
        case 'b': db()->prepare('UPDATE merchants SET blocked=1-blocked WHERE id=?')->execute([(int)$p[2]]); admin_merchant((int)$p[2]); return;
        case 'find': save_state($me, 'asearch'); say($me, "Kassa ID raqamini yuboring:"); return;
        case 'price': save_state($me, 'aprice'); say($me, "Yangi obuna narxini yuboring (so'm, hozir " . uzs(price()) . "):"); return;
        case 'bc': save_state($me, 'abc'); say($me, "Hamma kassalarga yuboriladigan xabar matnini yuboring (bekor qilish: «-»):"); return;
        case 'dm': save_state($me, 'abc', ['to' => (int)$p[2]]); say($me, "Shu kassaga xabar matnini yuboring (bekor: «-»):"); return;
    }
}
function admin_input(string $state, string $text): void {
    $me = admin_id();
    if ($state === 'asearch') { save_state($me, ''); admin_merchant((int)preg_replace('/\D/', '', $text)); return; }
    if ($state === 'aprice') {
        $n = (int)preg_replace('/\D/', '', $text);
        if ($n < 1000) { say($me, "❌ Kamida 1 000 so'm. Qayta yuboring:"); return; }
        set_setting('price', (string)$n); save_state($me, ''); admin_home(); return;
    }
    $to = (int)(json_decode((string)(merchant($me)['sdata'] ?? ''), true)['to'] ?? 0);
    save_state($me, '');
    if ($text === '-' || $text === '') { say($me, 'Bekor qilindi.'); return; }
    if ($to) { say($to, "📢 " . esc($text)); say($me, 'Yuborildi ✅'); return; }
    $ok = 0; foreach (db()->query('SELECT id FROM merchants WHERE blocked=0')->fetchAll() as $r) { say((int)$r['id'], "📢 " . esc($text)); $ok++; }
    say($me, "Yuborildi ✅ ($ok ta kassa)");
}
