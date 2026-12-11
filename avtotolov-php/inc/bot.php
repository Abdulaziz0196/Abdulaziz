<?php
// AvtoTolov — bot (Uzbekcha). Pastki doimiy menyu + kassalar.
const BTN_K = '🏦 Kassalarim', BTN_S = '⚙️ Sozlamalar', BTN_A = '🛠 API / Integratsiya', BTN_C = '👤 Kabinet', BTN_M = '✍️ Murojaat', BTN_I = '📥 Kirimlar', BTN_ADM = '👑 Admin';

function reply_kb(int $uid): array {
    $rows = [[['text' => BTN_K]], [['text' => BTN_S], ['text' => BTN_A]], [['text' => BTN_C], ['text' => BTN_I]], [['text' => BTN_M]]];
    if ($uid === admin_id()) $rows[] = [['text' => BTN_ADM]];
    return ['keyboard' => $rows, 'resize_keyboard' => true, 'is_persistent' => true];
}
function status_line(array $u): string {
    if ($u['blocked']) return '⛔ Bloklangan';
    $pl = plan_of($u); $P = plans()[$pl];
    $lim = $P['limit'] ? "kuniga " . uzs($P['limit']) . " so'm gacha" : 'cheksiz';
    return "📦 Tarif: <b>{$P['name']}</b> ($lim)" . ($pl !== 'free' && (int)$u['id'] !== admin_id() ? ', ' . date('d.m.Y', (int)$u['plan_until']) . ' gacha' : '');
}
function back_kb(string $cb = 'ks', string $t = '⬅️ Orqaga'): array { return [[['text' => $t, 'callback_data' => $cb]]]; }

function show_welcome(array $u): void {
    say((int)$u['id'], "⚡️ <b>AvtoTolov</b>: Humo/Uzcard to'lovlarini avtomatik tasdiqlash\n\n" .
        "🏦 Har bir sayt yoki loyiha uchun alohida <b>kassa</b> yarating\n🔑 API orqali to'lov yarating, to'langanda webhook oling\n🔄 Tushum soniyalar ichida tasdiqlanadi\n📊 Kunlik/haftalik hisobot va Excel\n\n" .
        "🆔 ID: <code>{$u['id']}</code>\n" . status_line($u) . "\n\n👇 Boshlash uchun bo'limlardan birini tanlang:", [], reply_kb((int)$u['id']));
}
function show_kassas(array $u): void {
    $ks = kassas_of((int)$u['id']);
    if (!$ks) { say((int)$u['id'], "📦 <b>Sizda hali kassa mavjud emas.</b>\n\n➕ Kassa yaratish uchun quyidagi tugmadan foydalaning:", [[['text' => '➕ Yangi kassa yaratish', 'callback_data' => 'kn']]]); return; }
    $kb = array_map(fn($k) => [['text' => ($k['active'] ? '🟢 ' : '🔴 ') . $k['name'] . " (#{$k['id']})", 'callback_data' => 'k:' . $k['id']]], $ks);
    $kb[] = [['text' => '➕ Yangi kassa', 'callback_data' => 'kn']];
    say((int)$u['id'], "🏦 <b>Kassalarim</b> (" . count($ks) . '/' . MAX_KASSAS . ")\nKassani tanlang:", $kb);
}
function show_kassa(array $u, array $k): void {
    $s = kassa_stats((int)$k['id']);
    $f = fn($a) => uzs($a[1]) . " so'm ({$a[0]} ta to'lov)";
    $biz = ($u['biz_on'] || $u['ub_on']) ? '✅ Ulangan' : '❌ Ulanmagan';
    $ubl = $u['ub_on'] ? '🟢 Jonli tinglamoqda (' . esc($u['ub_phone']) . ')' : ($u['biz_on'] ? '🟢 Business orqali' : '🔴 To\'xtatilgan (hisob yo\'q)');
    $t = "🏦 <b>Kassa: " . esc($k['name']) . "</b> (#{$k['id']})\n\n🔑 <b>Kassa KEY:</b>\n<code>{$k['api_key']}</code>\n" .
        "💳 Karta: " . ($k['card'] ? '<code>' . card_fmt($k['card']) . '</code>' : '❌ Kiritilmagan') . "\n📱 Telegram: $biz\n🤖 Tinglovchi: $ubl\n" .
        "🔗 Webhook: " . ($k['webhook_url'] ? esc($k['webhook_url']) : '—') . "\n⚡️ Kassa holati: " . ($k['active'] ? '🟢 Faol' : '🔴 To\'xtatilgan') . "\n📅 Ochilgan: " . date('d.m.Y', (int)$k['created']) .
        "\n\n📊 <b>Moliyaviy ko'rsatkichlar:</b>\n• Bugun: " . $f($s['today']) . "\n• Oxirgi 7 kun: " . $f($s['week']) . "\n• Shu oy: " . $f($s['month']) . "\n• Jami tushum: " . $f($s['all']) .
        "\n• To'lov muvaffaqiyati: {$s['rate']}% (O'rtacha chek: " . uzs($s['avg']) . " so'm)\n• Oxirgi to'lov: " . ($s['last'] ? date('d.m.Y H:i', $s['last']) : 'mavjud emas') .
        "\n\n⚙️ <b>Sozlamalar va navbat:</b>\n• Kutish vaqti: {$k['wait_min']} daqiqa\n• Limitlar: " . uzs((int)$k['min_amt']) . ' - ' . uzs((int)$k['max_amt']) . " so'm\n• Hozir kutilmoqda: {$s['pending']} ta to'lov";
    $id = $k['id'];
    say((int)$u['id'], $t, [
        [['text' => ($u['ub_on'] ? '🔌 Telegramni uzish' : '📱 Telegram ulash'), 'callback_data' => "kb:$id"], ['text' => '💳 Karta sozlash', 'callback_data' => "kc:$id"]],
        [['text' => $k['active'] ? '🛑 Kassani to\'xtatish' : '▶️ Kassani yoqish', 'callback_data' => "kt:$id"], ['text' => '💰 To\'lovlar', 'callback_data' => "kp:$id"]],
        [['text' => "⏱ Vaqt: {$k['wait_min']} daq", 'callback_data' => "kw:$id"], ['text' => '📏 Limitlar', 'callback_data' => "kl:$id"]],
        [['text' => '🧾 To\'lov yaratish', 'callback_data' => "ki:$id"], ['text' => '📥 Excel hisobot', 'callback_data' => "kx:$id"]],
        [['text' => '🔗 Webhook URL', 'callback_data' => "kh:$id"], ['text' => '✏️ Nomni o\'zgartirish', 'callback_data' => "kr:$id"]],
        [['text' => '🔄 Kalitni yangilash', 'callback_data' => "kk:$id"], ['text' => '⬅️ Orqaga', 'callback_data' => 'ks']],
    ]);
}
function show_link(array $u, array $k): void {
    $id = (int)$u['id']; $kid = (int)$k['id'];
    if ($u['ub_on']) { say($id, "🟢 Telegram ulangan (" . esc($u['ub_phone']) . ")\nBot HUMO Card / CardXabar xabarlarini kuzatmoqda.", [[['text' => '🔌 Telegramni uzish', 'callback_data' => 'ubstop']], [['text' => '⬅️ Orqaga', 'callback_data' => "k:$kid"]]]); return; }
    if ($u['biz_on']) { say($id, "🟢 Business orqali ulangan.\nUzish: Telegram → Sozlamalar → Business → Chatbots.", back_kb("k:$kid")); return; }
    if ($u['premium']) {
        say($id, "📱 <b>Telegram ulash (Premium)</b>\n\n<b>Eng xavfsiz yo'l, Business:</b>\n1) Telegram → Sozlamalar → Business → Chatbots\n2) Botni tanlang, faqat <b>HUMO Card</b> / <b>CardXabar</b> chatlariga ruxsat bering\nBot boshqa yozishmalaringizni o'qimaydi, hech qanday parol kerak emas.\n\nYoki telefon raqami orqali ulang (Userbot).",
            [[['text' => '📞 Telefon orqali ulash', 'callback_data' => "ub:$kid"]], [['text' => '📲 SMS/bildirishnoma orqali', 'callback_data' => "sms:$kid"]], [['text' => '⬅️ Orqaga', 'callback_data' => "k:$kid"]]]);
        return;
    }
    ub_consent($u, $k);
}
function ub_consent(array $u, array $k): void {
    $kid = (int)$k['id'];
    say((int)$u['id'], "📱 <b>Telegram ulash</b>\n\nBot sizning Telegram hisobingizga kirib, <b>faqat HUMO Card va CardXabar</b> botlaridan kelgan «To'ldirish ➕» xabarlarini o'qiydi. Boshqa yozishmalaringiz o'qilmaydi va saqlanmaydi.\n\n" .
        "• Sessiya shifrlangan holda saqlanadi\n• Istalgan vaqt «🔌 Telegramni uzish» bilan o'chirasiz (Telegram → Qurilmalar ro'yxatidan ham o'chirsa bo'ladi)\n• Hisobingizda 2 bosqichli parol bo'lsa, so'raladi\n• Kod va parol xabarlari yuborilgach avtomatik o'chiriladi",
        [[['text' => '✅ Roziman, davom etish', 'callback_data' => "ubgo:$kid"]], [['text' => '📲 SMS/bildirishnoma orqali', 'callback_data' => "sms:$kid"]], [['text' => '⬅️ Orqaga', 'callback_data' => "k:$kid"]]]);
}
function show_sms(int $uid, array $k): void {
    $base = rtrim((string)(cfg()['public'] ?? ''), '/');
    say($uid, "📲 <b>SMS/bildirishnoma orqali</b>\nTelefon to'lov xabarini bizga o'zi yuboradi:\n• Android: MacroDroid/Tasker «Bildirishnoma keldi» → HTTP POST\n• iPhone: Buyruqlar → Avtomatlashtirish → «Xabar» → «URL tarkibini olish» (POST)\nManzil: <code>$base/api.php?a=notify</code>\nSarlavha <code>X-Api-Key: KASSA KEY</code>, tana <code>{\"text\":\"xabar matni\"}</code>\n\nYoki to'lov xabaridagi «✅ Qo'lda tasdiq» tugmasi.", back_kb('kb:' . $k['id']));
}
function ub_job(int $uid, string $kind, string $data = ''): void {
    db()->prepare('INSERT INTO ub_jobs(user_id,kind,data,created) VALUES(?,?,?,?)')->execute([$uid, $kind, $data, now()]);
}
function show_api(array $u): void {
    $ks = kassas_of((int)$u['id']);
    if (!$ks) { say((int)$u['id'], "Avval kassa yarating.", [[['text' => '➕ Yangi kassa yaratish', 'callback_data' => 'kn']]]); return; }
    $kb = array_map(fn($k) => [['text' => $k['name'] . " (#{$k['id']})", 'callback_data' => 'api:' . $k['id']]], $ks);
    say((int)$u['id'], "🛠 <b>API / Integratsiya</b>\nQaysi kassa uchun?", $kb);
}
function show_api_doc(array $k): void {
    $base = rtrim((string)(cfg()['public'] ?? ''), '/');
    say((int)$k['owner'], "🛠 <b>API: " . esc($k['name']) . "</b>\nKalit (hech kimga bermang):\n<code>{$k['api_key']}</code>\n\n<b>To'lov yaratish</b>\n<code>POST $base/api.php?a=create\nX-Api-Key: KALIT\n{\"amount\":30000,\"order_id\":\"A1\"}</code>\nJavob: <code>{id, amount, card, expires_at}</code>, mijoz aynan <b>amount</b> so'mni o'tkazadi.\n\n" .
        "<b>Holat:</b> <code>GET $base/api.php?a=status&amp;id=12</code>\n<b>Bekor:</b> <code>POST $base/api.php?a=cancel {\"id\":12}</code>\n\nTo'langanda kassa webhook URL ga POST <code>{event,id,order_id,amount,paid_at}</code> keladi, sarlavha <code>X-Signature</code> = HMAC-SHA256(tana, KALIT).", back_kb('k:' . $k['id']));
}
function show_incomes(array $u): void {
    $id = (int)$u['id']; $day = strtotime('today', now());
    $s = db()->prepare('SELECT COUNT(*), COALESCE(SUM(amount),0) FROM incomes WHERE owner=? AND created>=?'); $s->execute([$id, $day]); [$n, $sum] = array_map('intval', array_values($s->fetch()));
    $s = db()->prepare('SELECT * FROM incomes WHERE owner=? ORDER BY id DESC LIMIT 25'); $s->execute([$id]); $rows = $s->fetchAll();
    $L = ['paid' => '✅ hisob to\'landi', 'forwarded' => '✅ GegoVPN', 'late' => '⚠️ muddati o\'tgan', 'unmatched' => '❔ mos kelmadi'];
    $t = "📥 <b>Kartaga tushgan kirimlar</b>\nBugun: <b>" . uzs($sum) . " so'm</b> ($n ta)\n\n";
    foreach ($rows as $r) $t .= gmdate('d.m H:i', (int)$r['created'] + 5 * 3600) . ' · <b>' . uzs((int)$r['amount']) . "</b> · " . strtoupper($r['card']) . ' · ' . ($L[$r['result']] ?? $r['result']) . "\n";
    if (!$rows) $t .= "Hali kirim yo'q. Karta orqali pul tushganda shu yerda ko'rinadi.";
    say($id, $t);
}
function show_cabinet(array $u): void {
    $n = count(kassas_of((int)$u['id'])); $P = plans(); $used = today_used((int)$u['id']); $lim = daily_limit($u);
    say((int)$u['id'], "👤 <b>Kabinet</b>\n🆔 ID: <code>{$u['id']}</code>\nIsm: " . esc($u['name']) . "\nKassalar: <b>$n</b>\nTelegram: " . (($u['ub_on'] || $u['biz_on']) ? '✅ ulangan' : '❌ ulanmagan') .
        "\n\n" . status_line($u) . "\nBugun ishlatildi: <b>" . uzs($used) . "</b>" . ($lim ? ' / ' . uzs($lim) : '') . " so'm\n\n" .
        "<b>Tariflar</b> (kunlik tushum limiti bo'yicha):\n• Tekin (muddatsiz): kuniga " . uzs($P['free']['limit']) . " so'm gacha\n• Standart: kuniga " . uzs($P['mid']['limit']) . " so'm gacha, " . uzs($P['mid']['price']) . " so'm/oy\n• Ultra: cheksiz, " . uzs($P['unl']['price']) . " so'm/oy\n\nIstalgan tarifga, jumladan to'g'ridan-to'g'ri Ultra'ga o'tish mumkin. Tarif muddati tugasa — Tekin'ga qaytadi.",
        [[['text' => "⭐ Standart (" . uzs($P['mid']['price']) . ")", 'callback_data' => 'sp:mid'], ['text' => "🚀 Ultra (" . uzs($P['unl']['price']) . ")", 'callback_data' => 'sp:unl']]]);
}
function show_payments(array $k, int $uid): void {
    $s = db()->prepare("SELECT * FROM invoices WHERE merchant_id=? AND kind='pay' ORDER BY id DESC LIMIT 10"); $s->execute([$k['id']]);
    $ic = ['pending' => '⏳', 'paid' => '✅', 'expired' => '⌛', 'cancelled' => '✖️'];
    $t = "💰 <b>" . esc($k['name']) . ": so'nggi to'lovlar</b>\n"; $rows = $s->fetchAll();
    foreach ($rows as $r) $t .= "\n{$ic[$r['status']]} #{$r['id']} · " . uzs((int)$r['amount']) . ' · ' . date('d.m H:i', (int)$r['created']) . ($r['ref'] !== '' ? ' · ' . esc($r['ref']) : '');
    if (!$rows) $t .= "\nHali yo'q.";
    say($uid, $t, back_kb('k:' . $k['id']));
}
function send_invoice(int $to, array $inv, array $k): void {
    $left = max(1, (int)ceil(($inv['expires'] - now()) / 60));
    say($to, "🧾 <b>To'lov #{$inv['id']}</b>\nSumma: <b>" . uzs((int)$inv['amount']) . " so'm</b> (aynan shu summani o'tkazing!)\nKarta: <code>" . card_fmt($k['card']) . "</code>\nMuddat: $left daqiqa (" . date('H:i', (int)$inv['expires']) . ' gacha)',
        [[['text' => "✅ Qo'lda tasdiq", 'callback_data' => 'ok:' . $inv['id']], ['text' => '✖️ Bekor', 'callback_data' => 'x:' . $inv['id']]]]);
}
function need_active(array $u): bool {
    if (is_active($u)) return true;
    say((int)$u['id'], "⛔ Hisobingiz bloklangan. Murojaat bo'limiga yozing.");
    return false;
}

function handle_message(array $msg): void {
    $from = $msg['from'] ?? []; if (empty($from['id']) || ($from['is_bot'] ?? false)) return;
    $text = trim((string)($msg['text'] ?? ''));
    $u = ensure_user($from); $id = (int)$u['id'];
    if ($text === '/start' || $text === '/menu') { if (str_starts_with((string)$u['state'], 'ub')) ub_job($id, 'cancel'); save_state($id, ''); show_welcome($u); return; }
    if ($id === admin_id() && preg_match('~^/(stat|narx|ber|blok)\b\s*(\d+)?\s*(\d+)?~u', $text, $mm)) { admin_cmd($mm[1], (int)($mm[2] ?? 0), (int)($mm[3] ?? 0)); return; }
    // pastki menyu tugmalari
    $menu = [BTN_K => 'k', BTN_S => 's', BTN_A => 'a', BTN_C => 'c', BTN_M => 'm', BTN_I => 'i', BTN_ADM => 'adm'];
    if (isset($menu[$text])) {
        if (str_starts_with((string)$u['state'], 'ub')) ub_job($id, 'cancel');
        save_state($id, '');
        switch ($menu[$text]) {
            case 'k': show_kassas($u); break;
            case 'i': show_incomes($u); break;
            case 's': show_kassas($u); break;
            case 'a': show_api($u); break;
            case 'c': show_cabinet($u); break;
            case 'm': save_state($id, 'support'); say($id, "✍️ Savol yoki muammoni yozing, egasiga yuboriladi. (Bekor qilish: «-»)"); break;
            case 'adm': if ($id === admin_id()) admin_home(); break;
        }
        return;
    }
    $d = sdata($u);
    switch ($u['state']) {
        case 'support':
            save_state($id, '');
            if ($text === '-' || $text === '') { say($id, 'Bekor qilindi.'); return; }
            say(admin_id(), "✉️ <b>Murojaat</b> · " . esc($u['name']) . " · <code>$id</code>\n\n" . esc(mb_substr($text, 0, 1500)), [[['text' => '↩️ Javob berish', 'callback_data' => "adm:dm:$id"]]]);
            say($id, "✅ Yuborildi. Javobni shu yerda olasiz."); return;
        case 'ubphone':
            $ph = preg_replace('/[^\d+]/', '', $text);
            if (!preg_match('/^\+?\d{9,15}$/', $ph)) { say($id, "❌ Telefon raqami noto'g'ri.\n\n📱 Qaytadan kiriting (masalan +998901234567):"); return; }
            if (!str_starts_with($ph, '+')) $ph = '+' . $ph;
            ub_job($id, 'phone', $ph); say($id, "⏳ Telegram'dan kod so'ralmoqda..."); return;
        case 'ubcode': case 'ubpass':
            if (!empty($msg['message_id'])) tg('deleteMessage', ['chat_id' => $id, 'message_id' => $msg['message_id']]);   // kod/parol chatda qolmasin
            ub_job($id, $u['state'] === 'ubcode' ? 'code' : 'pass', $text); say($id, "⏳ Tekshirilmoqda..."); return;
        case 'asearch': case 'aprice': case 'abc':
            if ($id !== admin_id()) { save_state($id, ''); return; }
            admin_input($u['state'], $text); return;
        case 'newk':
            $k = create_kassa($id, $text);
            if (is_string($k)) { say($id, "❌ $k. Qaytadan kiriting:"); return; }
            save_state($id, '');
            say($id, "✅ <b>Kassa muvaffaqiyatli yaratildi!</b>\n\n📜 Nomi: <b>" . esc($k['name']) . "</b>\n🆔 Kassa ID: {$k['id']}\n🔑 Kassa KEY:\n<code>{$k['api_key']}</code>");
            show_kassa($u, $k); return;
        case 'kcard': case 'kname': case 'khook': case 'klim': case 'kamt':
            $k = own_kassa((int)($d['k'] ?? 0), $id); if (!$k) { save_state($id, ''); return; }
            kassa_input($u, $k, $u['state'], $text); return;
    }
    show_welcome($u);
}
function kassa_input(array $u, array $k, string $state, string $text): void {
    $id = (int)$u['id']; $kid = (int)$k['id'];
    if ($state === 'kcard') {
        if (!valid_card($text)) { say($id, "❌ Karta 16 raqam bo'lishi kerak. Qayta yuboring:"); return; }
        db()->prepare('UPDATE kassas SET card=? WHERE id=?')->execute([preg_replace('/\D/', '', $text), $kid]);
    } elseif ($state === 'kname') {
        if (!valid_kassa_name($text)) { say($id, "❌ Nomda faqat harflar va raqamlar bo'lishi mumkin (emoji va maxsus belgilar taqiqlanadi).\n\n📝 Qaytadan kiriting:"); return; }
        db()->prepare('UPDATE kassas SET name=? WHERE id=?')->execute([$text, $kid]);
    } elseif ($state === 'khook') {
        $h = $text === '-' ? '' : $text;
        if ($h !== '' && !preg_match('~^https://[^\s]{4,300}$~', $h)) { say($id, "❌ https:// bilan boshlanadigan manzil yuboring (o'chirish uchun «-»):"); return; }
        db()->prepare('UPDATE kassas SET webhook_url=? WHERE id=?')->execute([$h, $kid]);
    } elseif ($state === 'klim') {
        if (!preg_match('/^\s*(\d[\d\s]*)\s*[-–,; ]\s*(\d[\d\s]*)\s*$/', $text, $m) || !(($a = (int)preg_replace('/\D/', '', $m[1])) >= 1000 && ($b = (int)preg_replace('/\D/', '', $m[2])) > $a && $b <= 100000000)) { say($id, "❌ Format: <code>1000 5000000</code> (kamida 1 000, eng ko'pi 100 000 000)"); return; }
        db()->prepare('UPDATE kassas SET min_amt=?, max_amt=? WHERE id=?')->execute([$a, $b, $kid]);
    } elseif ($state === 'kamt') {
        if (!need_active($u)) { save_state($id, ''); return; }
        $inv = create_invoice($kid, (int)preg_replace('/\D/', '', $text));
        if (is_string($inv)) { say($id, "❌ $inv. Summani qayta yuboring:"); return; }
        save_state($id, ''); send_invoice($id, $inv, $k); return;
    }
    save_state($id, ''); show_kassa($u, kassa($kid));
}

function handle_callback(array $cb): void {
    $from = $cb['from']; $id = (int)$from['id']; $d = (string)($cb['data'] ?? '');
    tg('answerCallbackQuery', ['callback_query_id' => $cb['id']]);
    $u = ensure_user($from);
    if (str_starts_with($d, 'adm')) { if ($id === admin_id()) admin_cb($d); return; }
    $p = explode(':', $d); $a = $p[0]; $x = (int)($p[1] ?? 0);
    switch ($a) {
        case 'ks': save_state($id, ''); show_kassas($u); return;
        case 'kn': if (!need_active($u)) return; if (count(kassas_of($id)) >= MAX_KASSAS) { say($id, "❌ Kassalar soni " . MAX_KASSAS . " tadan oshmasin."); return; }
            save_state($id, 'newk'); say($id, "🏦 <b>Kassa nomini kiriting:</b>\n\n📝 Masalan: <code>Asosiy Do'kon</code>"); return;
        case 'ubstop': ub_job($id, 'stop'); say($id, "⏳ Telegram uzilmoqda..."); return;
        case 'sp':
            $plan = (string)($p[1] ?? ''); if (!isset(plans()[$plan]) || $plan === 'free') return;
            $own = billing_kassa();
            if (!$own) { say($id, "Tarif to'lovi hozircha sozlanmagan. Egasiga murojaat qiling."); return; }
            $inv = create_invoice((int)$own['id'], plans()[$plan]['price'], 600, 'sub', '', $id . '|' . $plan);
            if (is_string($inv)) { say($id, "❌ $inv"); return; }
            send_invoice($id, $inv, $own); return;
        case 'ok': case 'x':
            $inv = invoice($x); if (!$inv) return;
            $isSubPayer = $inv['kind'] === 'sub' && (int)explode('|', (string)$inv['note'])[0] === $id;
            if (invoice_owner($inv) !== $id && !$isSubPayer) return;
            if ($inv['kind'] === 'sub') { if ($a === 'x') cancel_invoice($x, invoice_owner($inv)); else say($id, "Obuna to'lovi faqat avtomatik tasdiqlanadi (to'lagandan keyin 1 daqiqa kuting)."); return; }
            if ($a === 'ok') say($id, mark_paid($x, 'manual') ? "✅ Qo'lda tasdiqlandi." : 'Bu hisob allaqachon yopilgan.');
            else say($id, cancel_invoice($x, $id) ? '✖️ Bekor qilindi.' : 'Bu hisob allaqachon yopilgan.');
            return;
    }
    if ($a === 'sp') return;
    $k = own_kassa($x, $id); if (!$k) return;                                   // quyidagilar kassa egasiga tegishli
    $kid = (int)$k['id'];
    switch ($a) {
        case 'k': save_state($id, ''); show_kassa($u, $k); return;
        case 'kb': show_link($u, $k); return;
        case 'sms': show_sms($id, $k); return;
        case 'ub': ub_consent($u, $k); return;
        case 'ubgo': save_state($id, 'ubphone', ['k' => $kid]); say($id, "📱 <b>Telegram ulash uchun telefon raqamingizni kiriting:</b>\n\nMasalan: <code>+998901234567</code>"); return;
        case 'api': show_api_doc($k); return;
        case 'kp': show_payments($k, $id); return;
        case 'kc': save_state($id, 'kcard', ['k' => $kid]); say($id, "💳 Karta raqamini yuboring (16 raqam, Humo yoki Uzcard):"); return;
        case 'kr': save_state($id, 'kname', ['k' => $kid]); say($id, "✏️ Yangi nomni kiriting:"); return;
        case 'kh': save_state($id, 'khook', ['k' => $kid]); say($id, "🔗 Webhook URL yuboring (https://...). O'chirish: «-»"); return;
        case 'kl': save_state($id, 'klim', ['k' => $kid]); say($id, "📏 Limitni yuboring: <code>eng_kam eng_ko'p</code>\nMasalan: <code>1000 5000000</code>"); return;
        case 'ki':
            if (!need_active($u)) return;
            if (!$k['card']) { say($id, "Avval 💳 Karta sozlang."); return; }
            if (!$k['active']) { say($id, "Kassa to'xtatilgan. Avval yoqing."); return; }
            save_state($id, 'kamt', ['k' => $kid]); say($id, "Summani so'mda yuboring (masalan 30000):"); return;
        case 'kt': db()->prepare('UPDATE kassas SET active=1-active WHERE id=?')->execute([$kid]); show_kassa($u, kassa($kid)); return;
        case 'kw':
            $opts = [5, 10, 15, 30, 60]; $cur = array_search((int)$k['wait_min'], $opts, true);
            db()->prepare('UPDATE kassas SET wait_min=? WHERE id=?')->execute([$opts[(($cur === false ? -1 : $cur) + 1) % count($opts)], $kid]); show_kassa($u, kassa($kid)); return;
        case 'kk': db()->prepare('UPDATE kassas SET api_key=? WHERE id=?')->execute([new_key(), $kid]); say($id, "🔄 Kalit yangilandi. Eski kalit endi ishlamaydi."); show_kassa($u, kassa($kid)); return;
        case 'kx': say($id, "📥 <b>Excel hisobot</b>: davrni tanlang:", [[['text' => 'Bugun', 'callback_data' => "kxp:$kid:1"], ['text' => '7 kun', 'callback_data' => "kxp:$kid:7"], ['text' => '30 kun', 'callback_data' => "kxp:$kid:30"], ['text' => 'Hammasi', 'callback_data' => "kxp:$kid:0"]], [['text' => '⬅️ Orqaga', 'callback_data' => "k:$kid"]]]); return;
        case 'kxp':
            $days = (int)($p[2] ?? 0); $since = $days === 1 ? strtotime('today', now()) : ($days ? now() - $days * 86400 : 0);
            send_file($id, 'hisobot_' . $kid . '_' . date('Ymd') . '.csv', kassa_csv($kid, $since), "📥 " . $k['name'] . ' · hisobot'); return;
    }
}

// ---------- Admin panel ----------
function admin_home(): void {
    $q = fn($s, $a = []) => (function() use ($s, $a) { $st = db()->prepare($s); $st->execute($a); return array_values($st->fetch()); })();
    $n = now(); $day = strtotime('today', $n);
    [$all] = $q('SELECT COUNT(*) FROM users'); [$ks] = $q('SELECT COUNT(*) FROM kassas');
    [$act] = $q('SELECT COUNT(*) FROM users WHERE blocked=0');
    [$paidSub] = $q("SELECT COUNT(*) FROM users WHERE plan!='free' AND plan_until>?", [$n]); [$biz] = $q('SELECT COUNT(*) FROM users WHERE biz_on=1 OR ub_on=1');
    [$c1, $s1] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='pay' AND status='paid' AND paid_at>=?", [$day]);
    [$c30, $s30] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='pay' AND status='paid' AND paid_at>=?", [$n - 30 * 86400]);
    [$ic, $is] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='sub' AND status='paid' AND paid_at>=?", [$n - 30 * 86400]);
    say(admin_id(), "👑 <b>Admin panel</b>\n\nFoydalanuvchilar: <b>$all</b> · kassalar: <b>$ks</b>\nFaol: <b>$act</b> · pullik tarif: <b>$paidSub</b> · Telegram ulangan: <b>$biz</b>\n\n" .
        "Bugun to'lovlar: <b>$c1</b> ta · " . uzs((int)$s1) . " so'm\n30 kun: <b>$c30</b> ta · " . uzs((int)$s30) . " so'm\n" .
        "Obuna daromadi (30 kun): <b>$ic</b> ta · " . uzs((int)$is) . " so'm\nNarxlar: Standart <b>" . uzs(plans()['mid']['price']) . "</b> · Ultra <b>" . uzs(plans()['unl']['price']) . "</b> so'm",
        [[['text' => '👥 Foydalanuvchilar', 'callback_data' => 'adm:l:0'], ['text' => '🔎 ID bo\'yicha', 'callback_data' => 'adm:find']],
         [['text' => '💲 Narxlar', 'callback_data' => 'adm:price'], ['text' => '📢 Hammaga xabar', 'callback_data' => 'adm:bc']]]);
}
function admin_list(int $page): void {
    $per = 8; $st = db()->prepare('SELECT * FROM users ORDER BY created DESC LIMIT ? OFFSET ?'); $st->execute([$per + 1, $page * $per]);
    $rows = $st->fetchAll(); $more = count($rows) > $per; $rows = array_slice($rows, 0, $per); $kb = [];
    foreach ($rows as $r) {
        $ico = $r['blocked'] ? '⛔' : (is_active($r) ? '✅' : '⏳');
        $kb[] = [['text' => "$ico {$r['id']} · " . mb_substr($r['name'], 0, 22) . ($r['biz_on'] ? ' 🔌' : ''), 'callback_data' => 'adm:m:' . $r['id']]];
    }
    $nav = [];
    if ($page > 0) $nav[] = ['text' => '◀️', 'callback_data' => 'adm:l:' . ($page - 1)];
    if ($more) $nav[] = ['text' => '▶️', 'callback_data' => 'adm:l:' . ($page + 1)];
    if ($nav) $kb[] = $nav;
    $kb[] = [['text' => '⬅️ Admin', 'callback_data' => 'adm']];
    say(admin_id(), "👥 <b>Foydalanuvchilar</b> (sahifa " . ($page + 1) . ")\n✅ faol · ⏳ muddat tugagan · ⛔ blok · 🔌 Business" . ($rows ? '' : "\n\nHali yo'q."), $kb);
}
function admin_user(int $id): void {
    $u = user($id);
    if (!$u) { say(admin_id(), "Foydalanuvchi topilmadi: $id", back_kb('adm', '⬅️ Admin')); return; }
    $ks = kassas_of($id); $sum = 0; $cnt = 0; $names = [];
    foreach ($ks as $k) { $s = kassa_stats((int)$k['id']); $sum += $s['all'][1]; $cnt += $s['all'][0]; $names[] = esc($k['name']) . " (#{$k['id']})" . ($k['card'] ? ' 💳' : ''); }
    say(admin_id(), "👤 <b>" . esc($u['name']) . "</b>\n🆔 <code>$id</code>" . ($u['username'] ? ' · @' . esc($u['username']) : '') . "\nBusiness: " . ($u['biz_on'] ? '✅' : '❌') . "\n" . status_line($u) .
        "\nRo'yxatdan o'tgan: " . date('d.m.Y', (int)$u['created']) . "\nKassalar: " . ($names ? implode(', ', $names) : '—') . "\nQabul qilingan to'lovlar: <b>$cnt</b> ta · <b>" . uzs($sum) . "</b> so'm",
        [[['text' => 'Ultra +30 kun', 'callback_data' => "adm:g:$id:30"], ['text' => 'Ultra +90 kun', 'callback_data' => "adm:g:$id:90"]],
         [['text' => $u['blocked'] ? '✅ Blokdan chiqarish' : '⛔ Bloklash', 'callback_data' => 'adm:b:' . $id], ['text' => '✉️ Xabar', 'callback_data' => 'adm:dm:' . $id]],
         [['text' => '⬅️ Ro\'yxat', 'callback_data' => 'adm:l:0']]]);
}
function admin_cb(string $d): void {
    $me = admin_id(); $p = explode(':', $d);
    switch ($p[1] ?? '') {
        case '': save_state($me, ''); admin_home(); return;
        case 'l': admin_list((int)($p[2] ?? 0)); return;
        case 'm': admin_user((int)($p[2] ?? 0)); return;
        case 'g':
            $id = (int)$p[2]; $days = (int)$p[3]; $u = user($id); if (!$u) return;
            db()->prepare("UPDATE users SET plan='unl', plan_until=?, rem=0 WHERE id=?")->execute([max(now(), $u['plan'] === 'unl' ? (int)$u['plan_until'] : 0) + $days * 86400, $id]);
            say($id, "🎁 Sizga Ultra tarif $days kunga berildi."); admin_user($id); return;
        case 'b': db()->prepare('UPDATE users SET blocked=1-blocked WHERE id=?')->execute([(int)$p[2]]); admin_user((int)$p[2]); return;
        case 'find': save_state($me, 'asearch'); say($me, "Foydalanuvchi ID raqamini yuboring:"); return;
        case 'price': save_state($me, 'aprice'); say($me, "Narxlarni yuboring: <code>standart ultra</code>\nHozir: " . plans()['mid']['price'] . ' ' . plans()['unl']['price'] . "\nMasalan: <code>10000 25000</code>"); return;
        case 'bc': save_state($me, 'abc'); say($me, "Hammaga yuboriladigan xabar matnini yuboring (bekor qilish: «-»):"); return;
        case 'dm': save_state($me, 'abc', ['to' => (int)$p[2]]); say($me, "Shu foydalanuvchiga xabar matnini yuboring (bekor: «-»):"); return;
    }
}
function admin_input(string $state, string $text): void {
    $me = admin_id();
    if ($state === 'asearch') { save_state($me, ''); admin_user((int)preg_replace('/\D/', '', $text)); return; }
    if ($state === 'aprice') {
        if (!preg_match('/^\s*(\d+)\D+(\d+)\s*$/', $text, $m) || (int)$m[1] < 1000 || (int)$m[2] < 1000) { say($me, "❌ Format: <code>10000 25000</code>"); return; }
        set_setting('price_mid', $m[1]); set_setting('price_unl', $m[2]); save_state($me, ''); admin_home(); return;
    }
    $to = (int)(sdata(user($me))['to'] ?? 0); save_state($me, '');
    if ($text === '-' || $text === '') { say($me, 'Bekor qilindi.'); return; }
    if ($to) { say($to, "📢 " . esc($text)); say($me, 'Yuborildi ✅'); return; }
    $ok = 0; foreach (db()->query('SELECT id FROM users WHERE blocked=0')->fetchAll() as $r) { say((int)$r['id'], "📢 " . esc($text)); $ok++; }
    say($me, "Yuborildi ✅ ($ok ta)");
}
function admin_cmd(string $c, int $a, int $b): void {
    $me = admin_id();
    if ($c === 'stat') admin_home();
    elseif ($c === 'narx' && $a > 0 && $b > 0) { set_setting('price_mid', (string)$a); set_setting('price_unl', (string)$b); say($me, "Narxlar: " . uzs($a) . " / " . uzs($b)); }
    elseif ($c === 'ber' && $a && $b) { if ($u = user($a)) { db()->prepare("UPDATE users SET plan='unl', plan_until=? WHERE id=?")->execute([max(now(), $u['plan'] === 'unl' ? (int)$u['plan_until'] : 0) + $b * 86400, $a]); say($me, "OK: $a ga Ultra $b kun"); } }
    elseif ($c === 'blok' && $a) { db()->prepare('UPDATE users SET blocked=1-blocked WHERE id=?')->execute([$a]); say($me, "Blok holati almashtirildi: $a"); }
    else say($me, "/stat · /narx 10000 25000 · /ber ID KUN · /blok ID");
}

// ---------- Business ----------
function handle_business_connection(array $b): void {
    $uid = (int)($b['user']['id'] ?? 0); if (!$uid) return;
    $u = ensure_user($b['user']); $on = !empty($b['is_enabled']) ? 1 : 0;
    db()->prepare('UPDATE users SET biz_conn=?, biz_on=? WHERE id=?')->execute([$b['id'] ?? '', $on, $uid]);
    say($uid, $on ? "🔌 Business ulandi ✅\nEndi kassa kartasini kiriting, to'lovlar avtomatik tasdiqlanadi." : "🔌 Business uzildi. Avtomatik tasdiq to'xtadi.", [[['text' => '🏦 Kassalarim', 'callback_data' => 'ks']]]);
}
function handle_business_message(array $m): void {
    $cid = (string)($m['business_connection_id'] ?? '');
    $s = db()->prepare('SELECT * FROM users WHERE biz_conn=? AND biz_on=1'); $s->execute([$cid]); $u = $s->fetch();
    if (!$u && $cid !== '') {                                         // ulanish hodisasi bizgacha yetmagan: Telegramdan so'raymiz
        $bc = tg('getBusinessConnection', ['business_connection_id' => $cid])['result'] ?? null;
        if ($bc && !empty($bc['is_enabled']) && !empty($bc['user']['id'])) {
            ensure_user($bc['user']);
            db()->prepare('UPDATE users SET biz_conn=?, biz_on=1 WHERE id=?')->execute([$cid, $bc['user']['id']]);
            $s->execute([$cid]); $u = $s->fetch();
        }
    }
    if (!$u) return;
    $chat = (int)($m['chat']['id'] ?? 0); $mid = (int)($m['message_id'] ?? 0);
    // faqat bot (HUMO Card/CardXabar) yozgan xabarlar: odamlar soxta "pul tushdi" yoza olmasin
    if (empty($m['from']['is_bot']) || ($m['from']['id'] ?? 0) !== $chat) return;
    $allow = cfg()['bots'] ?? [];
    if ($allow && !in_array(strtolower((string)($m['from']['username'] ?? '')), array_map('strtolower', $allow), true)) return;
    $ins = db()->prepare('INSERT OR IGNORE INTO seen2(uid,chat_id,msg_id) VALUES(?,?,?)'); $ins->execute([(int)$u['id'], $chat, $mid]);
    if ($ins->rowCount() < 1) return;
    $p = parse_payment((string)($m['text'] ?? $m['caption'] ?? ''));
    logl("biz user={$u['id']} bot=" . ($m['from']['username'] ?? '?') . ' amount=' . ($p['amount'] ?? '-') . ' income=' . (int)($p['income'] ?? 0));
    if (!$p || !$p['income']) return;
    if (!is_active($u)) return;
    on_income((int)$u['id'], $p['amount'], detect_card((string)($m['from']['username'] ?? ''), (string)($m['text'] ?? $m['caption'] ?? '')));
}
