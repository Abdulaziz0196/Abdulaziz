<?php
// AvtoTolov — bot (Uzbekcha). Pastki doimiy menyu + kassalar.
const BTN_K = '🏦 Kassalarim', BTN_S = '⚙️ Sozlamalar', BTN_A = '🛠 API / Integratsiya', BTN_C = '👤 Kabinet', BTN_M = '✍️ Murojaat', BTN_ADM = '👑 Admin';

function reply_kb(int $uid): array {
    $rows = [[['text' => BTN_K]], [['text' => BTN_S], ['text' => BTN_A]], [['text' => BTN_C], ['text' => BTN_M]]];
    if ($uid === admin_id()) $rows[] = [['text' => BTN_ADM]];
    return ['keyboard' => $rows, 'resize_keyboard' => true, 'is_persistent' => true];
}
function status_line(array $u): string {
    if ((int)$u['id'] === admin_id()) return '👑 Egasi (cheksiz)';
    if ($u['blocked']) return '⛔ Bloklangan';
    $e = active_until($u);
    if (now() >= $e) return "⏳ Muddat tugagan. Obuna to'lang.";
    return ((int)$u['sub_until'] > now() ? '✅ Obuna' : '✅ Sinov') . ': ' . date('d.m.Y', $e) . ' gacha (' . max(1, (int)ceil(($e - now()) / 86400)) . ' kun)';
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
    $biz = $u['biz_on'] ? '✅ Ulangan (Business)' : '❌ Ulanmagan';
    $t = "🏦 <b>Kassa: " . esc($k['name']) . "</b> (#{$k['id']})\n\n🔑 <b>Kassa KEY:</b>\n<code>{$k['api_key']}</code>\n" .
        "💳 Karta: " . ($k['card'] ? '<code>' . card_fmt($k['card']) . '</code>' : '❌ Kiritilmagan') . "\n📱 Telegram: $biz\n" .
        "🔗 Webhook: " . ($k['webhook_url'] ? esc($k['webhook_url']) : '—') . "\n⚡️ Kassa holati: " . ($k['active'] ? '🟢 Faol' : '🔴 To\'xtatilgan') . "\n📅 Ochilgan: " . date('d.m.Y', (int)$k['created']) .
        "\n\n📊 <b>Moliyaviy ko'rsatkichlar:</b>\n• Bugun: " . $f($s['today']) . "\n• Oxirgi 7 kun: " . $f($s['week']) . "\n• Shu oy: " . $f($s['month']) . "\n• Jami tushum: " . $f($s['all']) .
        "\n• To'lov muvaffaqiyati: {$s['rate']}% (O'rtacha chek: " . uzs($s['avg']) . " so'm)\n• Oxirgi to'lov: " . ($s['last'] ? date('d.m.Y H:i', $s['last']) : 'mavjud emas') .
        "\n\n⚙️ <b>Sozlamalar va navbat:</b>\n• Kutish vaqti: {$k['wait_min']} daqiqa\n• Limitlar: " . uzs((int)$k['min_amt']) . ' - ' . uzs((int)$k['max_amt']) . " so'm\n• Hozir kutilmoqda: {$s['pending']} ta to'lov";
    $id = $k['id'];
    say((int)$u['id'], $t, [
        [['text' => '📱 Telegram ulash', 'callback_data' => "kb:$id"], ['text' => '💳 Karta sozlash', 'callback_data' => "kc:$id"]],
        [['text' => $k['active'] ? '🛑 Kassani to\'xtatish' : '▶️ Kassani yoqish', 'callback_data' => "kt:$id"], ['text' => '💰 To\'lovlar', 'callback_data' => "kp:$id"]],
        [['text' => "⏱ Vaqt: {$k['wait_min']} daq", 'callback_data' => "kw:$id"], ['text' => '📏 Limitlar', 'callback_data' => "kl:$id"]],
        [['text' => '🧾 To\'lov yaratish', 'callback_data' => "ki:$id"], ['text' => '📥 Excel hisobot', 'callback_data' => "kx:$id"]],
        [['text' => '🔗 Webhook URL', 'callback_data' => "kh:$id"], ['text' => '✏️ Nomni o\'zgartirish', 'callback_data' => "kr:$id"]],
        [['text' => '🔄 Kalitni yangilash', 'callback_data' => "kk:$id"], ['text' => '⬅️ Orqaga', 'callback_data' => 'ks']],
    ]);
}
function show_help(int $uid, ?array $k = null): void {
    $base = rtrim((string)(cfg()['public'] ?? ''), '/');
    say($uid, "📱 <b>Telegram ulash</b>\n\n<b>1) Premium bo'lsa (Business):</b>\nTelegram → Sozlamalar → Business → Chatbots → botni tanlang, faqat <b>HUMO Card</b> / <b>CardXabar</b> chatlariga ruxsat bering. Bot boshqa yozishmalaringizni o'qimaydi.\n\n" .
        "<b>2) Premium bo'lmasa (SMS/bildirishnoma):</b>\nTelefon to'lov xabarini bizga o'zi yuboradi:\n• Android: MacroDroid/Tasker «Bildirishnoma keldi» → HTTP POST\n• iPhone: Buyruqlar → Avtomatlashtirish → «Xabar» → «URL tarkibini olish» (POST)\nManzil: <code>$base/api.php?a=notify</code>\nSarlavha <code>X-Api-Key: KASSA KEY</code>, tana <code>{\"text\":\"xabar matni\"}</code>\n\n" .
        "<b>3)</b> Qo'lda: to'lov xabaridagi «✅ Qo'lda tasdiq» tugmasi.", back_kb($k ? 'k:' . $k['id'] : 'ks'));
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
function show_cabinet(array $u): void {
    $n = count(kassas_of((int)$u['id'])); $p = price();
    say((int)$u['id'], "👤 <b>Kabinet</b>\n🆔 ID: <code>{$u['id']}</code>\nIsm: " . esc($u['name']) . "\nKassalar: <b>$n</b>\nBusiness: " . ($u['biz_on'] ? '✅' : '❌') . "\n\n" . status_line($u) . "\nObuna narxi: <b>" . uzs($p) . " so'm / 30 kun</b>",
        [[['text' => "💳 Obunani to'lash (" . uzs($p) . ')', 'callback_data' => 'subpay']]]);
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
    say((int)$u['id'], "⏳ Sinov/obuna muddati tugagan. Davom etish uchun obuna to'lang.", [[['text' => '💳 Obuna', 'callback_data' => 'subpay']]]);
    return false;
}

function handle_message(array $msg): void {
    $from = $msg['from'] ?? []; if (empty($from['id']) || ($from['is_bot'] ?? false)) return;
    $text = trim((string)($msg['text'] ?? ''));
    $u = ensure_user($from); $id = (int)$u['id'];
    if ($text === '/start' || $text === '/menu') { save_state($id, ''); show_welcome($u); return; }
    if ($id === admin_id() && preg_match('~^/(stat|narx|ber|blok)\b\s*(\d+)?\s*(\d+)?~u', $text, $mm)) { admin_cmd($mm[1], (int)($mm[2] ?? 0), (int)($mm[3] ?? 0)); return; }
    // pastki menyu tugmalari
    $menu = [BTN_K => 'k', BTN_S => 's', BTN_A => 'a', BTN_C => 'c', BTN_M => 'm', BTN_ADM => 'adm'];
    if (isset($menu[$text])) {
        save_state($id, '');
        switch ($menu[$text]) {
            case 'k': show_kassas($u); break;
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
        case 'subpay':
            $own = kassas_of(admin_id())[0] ?? null;
            if (!$own || !$own['card']) { say($id, "Obuna to'lovi hozircha sozlanmagan. Egasiga murojaat qiling."); return; }
            $inv = create_invoice((int)$own['id'], price(), 600, 'sub', '', (string)$id);
            if (is_string($inv)) { say($id, "❌ $inv"); return; }
            send_invoice($id, $inv, $own); return;
        case 'ok': case 'x':
            $inv = invoice($x); if (!$inv) return;
            $isSubPayer = $inv['kind'] === 'sub' && (int)$inv['note'] === $id;
            if (invoice_owner($inv) !== $id && !$isSubPayer) return;
            if ($inv['kind'] === 'sub') { if ($a === 'x') cancel_invoice($x, invoice_owner($inv)); else say($id, "Obuna to'lovi faqat avtomatik tasdiqlanadi (to'lagandan keyin 1 daqiqa kuting)."); return; }
            if ($a === 'ok') say($id, mark_paid($x, 'manual') ? "✅ Qo'lda tasdiqlandi." : 'Bu hisob allaqachon yopilgan.');
            else say($id, cancel_invoice($x, $id) ? '✖️ Bekor qilindi.' : 'Bu hisob allaqachon yopilgan.');
            return;
    }
    $k = own_kassa($x, $id); if (!$k) return;                                   // quyidagilar kassa egasiga tegishli
    $kid = (int)$k['id'];
    switch ($a) {
        case 'k': save_state($id, ''); show_kassa($u, $k); return;
        case 'kb': show_help($id, $k); return;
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
    [$act] = $q('SELECT COUNT(*) FROM users WHERE MAX(trial_until,sub_until)>? AND blocked=0', [$n]);
    [$paidSub] = $q('SELECT COUNT(*) FROM users WHERE sub_until>?', [$n]); [$biz] = $q('SELECT COUNT(*) FROM users WHERE biz_on=1');
    [$c1, $s1] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='pay' AND status='paid' AND paid_at>=?", [$day]);
    [$c30, $s30] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='pay' AND status='paid' AND paid_at>=?", [$n - 30 * 86400]);
    [$ic, $is] = $q("SELECT COUNT(*), COALESCE(SUM(amount),0) FROM invoices WHERE kind='sub' AND status='paid' AND paid_at>=?", [$n - 30 * 86400]);
    say(admin_id(), "👑 <b>Admin panel</b>\n\nFoydalanuvchilar: <b>$all</b> · kassalar: <b>$ks</b>\nFaol: <b>$act</b> · obunali: <b>$paidSub</b> · Business: <b>$biz</b>\n\n" .
        "Bugun to'lovlar: <b>$c1</b> ta · " . uzs((int)$s1) . " so'm\n30 kun: <b>$c30</b> ta · " . uzs((int)$s30) . " so'm\n" .
        "Obuna daromadi (30 kun): <b>$ic</b> ta · " . uzs((int)$is) . " so'm\nObuna narxi: <b>" . uzs(price()) . "</b> so'm",
        [[['text' => '👥 Foydalanuvchilar', 'callback_data' => 'adm:l:0'], ['text' => '🔎 ID bo\'yicha', 'callback_data' => 'adm:find']],
         [['text' => '💲 Obuna narxi', 'callback_data' => 'adm:price'], ['text' => '📢 Hammaga xabar', 'callback_data' => 'adm:bc']]]);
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
        [[['text' => '+7 kun', 'callback_data' => "adm:g:$id:7"], ['text' => '+30 kun', 'callback_data' => "adm:g:$id:30"], ['text' => '+90 kun', 'callback_data' => "adm:g:$id:90"]],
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
            db()->prepare('UPDATE users SET sub_until=?, rem=0 WHERE id=?')->execute([max(now(), active_until($u)) + $days * 86400, $id]);
            say($id, "🎁 Obunangiz $days kunga uzaytirildi."); admin_user($id); return;
        case 'b': db()->prepare('UPDATE users SET blocked=1-blocked WHERE id=?')->execute([(int)$p[2]]); admin_user((int)$p[2]); return;
        case 'find': save_state($me, 'asearch'); say($me, "Foydalanuvchi ID raqamini yuboring:"); return;
        case 'price': save_state($me, 'aprice'); say($me, "Yangi obuna narxini yuboring (so'm, hozir " . uzs(price()) . "):"); return;
        case 'bc': save_state($me, 'abc'); say($me, "Hammaga yuboriladigan xabar matnini yuboring (bekor qilish: «-»):"); return;
        case 'dm': save_state($me, 'abc', ['to' => (int)$p[2]]); say($me, "Shu foydalanuvchiga xabar matnini yuboring (bekor: «-»):"); return;
    }
}
function admin_input(string $state, string $text): void {
    $me = admin_id();
    if ($state === 'asearch') { save_state($me, ''); admin_user((int)preg_replace('/\D/', '', $text)); return; }
    if ($state === 'aprice') {
        $n = (int)preg_replace('/\D/', '', $text);
        if ($n < 1000) { say($me, "❌ Kamida 1 000 so'm. Qayta yuboring:"); return; }
        set_setting('price', (string)$n); save_state($me, ''); admin_home(); return;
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
    elseif ($c === 'narx' && $a > 0) { set_setting('price', (string)$a); say($me, "Narx: " . uzs($a) . " so'm"); }
    elseif ($c === 'ber' && $a && $b) { if ($u = user($a)) { db()->prepare('UPDATE users SET sub_until=? WHERE id=?')->execute([max(now(), active_until($u)) + $b * 86400, $a]); say($me, "OK: $a ga $b kun"); } }
    elseif ($c === 'blok' && $a) { db()->prepare('UPDATE users SET blocked=1-blocked WHERE id=?')->execute([$a]); say($me, "Blok holati almashtirildi: $a"); }
    else say($me, "/stat · /narx 10000 · /ber ID KUN · /blok ID");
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
    $ins = db()->prepare('INSERT OR IGNORE INTO seen(chat_id,msg_id) VALUES(?,?)'); $ins->execute([$chat, $mid]);
    if ($ins->rowCount() < 1) return;
    $p = parse_payment((string)($m['text'] ?? $m['caption'] ?? ''));
    logl("biz user={$u['id']} bot=" . ($m['from']['username'] ?? '?') . ' amount=' . ($p['amount'] ?? '-') . ' income=' . (int)($p['income'] ?? 0));
    if (!$p || !$p['income']) return;
    if (!is_active($u)) { say((int)$u['id'], "⏳ Obuna tugagan: tushum {$p['amount']} so'm tasdiqlanmadi. Obuna to'lang."); return; }
    on_income((int)$u['id'], $p['amount']);
}
