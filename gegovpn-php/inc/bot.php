<?php
// Telegram bot mantiqi. Hammasi bitta "karta"da: /start logoli banner + matn + tugmalar,
// keyingi bosishlarda shu xabar tahrirlanadi (chat toza qoladi).
require_once __DIR__ . '/app.php';

final class Bot {
    private $c; private $chat; private $from; private $cbId; private $msg; private $isPhoto = false;
    function __construct(Core $core) { $this->c = $core; }

    // ===== ko'rinish
    private function days(int $ts): int { return max(0, (int)ceil(($ts - $this->c->now()) / DAY)); }
    private function status(array $u): string {
        $s = $this->c->sub((int)$u['id']);
        if ($s && $s['expire'] > $this->c->now()) return "🟢 <b>Obuna faol</b> · {$this->days((int)$s['expire'])} kun qoldi\n└ " . dmy((int)$s['expire']) . " gacha · {$s['devices']} qurilma";
        if ($s) return '🔴 <b>Obuna tugagan</b> — uzaytiring';
        return ($u['trial_used'] || $u['paid_once']) ? "⚪️ Obuna yo'q" : '🎁 Sizga <b>3 kun bepul</b> sinov tayyor!';
    }
    private function balance(array $u): string {
        return '💳 Balans: <b>' . rub((int)$u['balance']) . '</b> <i>(≈ ' . uzs($u['balance'] / 100 * $this->c->rate()) . ')</i>';
    }
    private function homeText(array $u): string {
        $name = esc($this->from['first_name'] ?? ($u['first_name'] ?: ($u['username'] ?: "do'st")));
        return "<b>GegoVPN</b> — tez, xavfsiz va reklamasiz VPN ⚡️\n\n👋 Salom, <b>$name</b>!\n\n" . $this->status($u) . "\n" . $this->balance($u) . "\n\n" .
            "<blockquote>💎 1 oy — <b>99 ₽</b>\n💎 2 oy — <b>83 ₽/oy</b>\n💎 3 oy — <b>75 ₽/oy</b> 🔥 eng foydali</blockquote>\n👇 <i>Ilovani oching yoki menyudan tanlang</i>";
    }
    private function menu(array $u): array {
        $k = kb();
        if (webapp_url()) $k->app('🚀 GegoVPN ilovasini ochish', webapp_url())->row();
        if (!$u['trial_used'] && !$u['paid_once']) $k->btn('🎁 3 kun bepul', 'trial');
        $k->btn('💎 Tariflar', 'buy')->row()
          ->btn('🔑 Kalitlarim', 'keys')->btn('💳 Balans', 'bal')->row()
          ->url('📲 Ilovani yuklab olish', cfg('site_url'))->btn("📖 Qo'llanma", 'guide')->row()
          ->btn("🤝 Do'stlar +" . Price::REFERRAL_BONUS . ' ₽', 'ref')->btn('🎟 Promokod', 'promo')->row()
          ->btn('🌍 Davlatlar', 'countries');
        $sup = $this->supportUrl();
        $sup ? $k->url('💬 Yordam', $sup) : $k->btn('💬 Yordam', 'help');
        if (is_admin($u['id']) && admin_url()) $k->row()->app('🛠 Admin panel', admin_url());
        return $k->get();
    }
    private function supportUrl(): string { $s = cfg('support'); return $s ? 'https://t.me/' . ltrim($s, '@') : ''; }
    private function back(string $to = 'menu', string $label = '‹ Orqaga'): array { return kb()->btn($label, $to)->get(); }
    private function keysText(array $keys, array $sub): string {
        $lines = implode("\n\n", array_map(function ($k) { return "📱 <b>Qurilma {$k['idx']}</b>\n<code>" . esc($k['sub_url']) . '</code>'; }, $keys));
        return "$lines\n\n⏳ Muddat: <b>" . dmy((int)$sub['expire']) . '</b> gacha (' . $this->days((int)$sub['expire']) . " kun)\n\n" .
            "<i>Kalitni bosing — nusxalanadi. GegoVPN ilovasida «Kalitni qo'yish» ni bosing.</i>";
    }

    // ===== yuborish
    private function send(string $text, ?array $kb = null, ?int $chat = null) {
        $p = ['chat_id' => $chat ?? $this->chat, 'text' => $text, 'parse_mode' => 'HTML', 'link_preview_options' => ['is_disabled' => true]];
        if ($kb) $p['reply_markup'] = $kb;
        return tg('sendMessage', $p);
    }
    // Rasmli kartada caption'ni, oddiy xabarda matnni tahrirlaydi; bo'lmasa yangisini yuboradi
    private function show(string $text, array $kb) {
        if ($this->msg) {
            $p = ['chat_id' => $this->chat, 'message_id' => $this->msg, 'parse_mode' => 'HTML', 'reply_markup' => $kb];
            $r = $this->isPhoto ? tg('editMessageCaption', $p + ['caption' => $text]) : tg('editMessageText', $p + ['text' => $text, 'link_preview_options' => ['is_disabled' => true]]);
            if (!empty($r['ok']) || strpos($r['description'] ?? '', 'not modified') !== false) return $r;
        }
        return $this->send($text, $kb);
    }
    private function sendHome(array $u) {
        $p = ['chat_id' => $this->chat, 'caption' => $this->homeText($u), 'parse_mode' => 'HTML', 'reply_markup' => $this->menu($u)];
        $fid = $this->c->get('banner_file_id');
        $r = tg('sendPhoto', $p + ['photo' => $fid ?: new CURLFile(__DIR__ . '/../assets/banner.jpg', 'image/jpeg', 'gegovpn.jpg')]);
        if (!empty($r['ok'])) { $ph = end($r['result']['photo']); if (!$fid && $ph) $this->c->set('banner_file_id', $ph['file_id']); return; }
        if ($fid) $this->c->set('banner_file_id', '');
        $this->send($p['caption'], $p['reply_markup']);
    }
    private function answer(string $text = '', bool $alert = false): void {
        if ($this->cbId) { tg('answerCallbackQuery', ['callback_query_id' => $this->cbId, 'text' => $text, 'show_alert' => $alert]); $this->cbId = null; }
    }

    // ===== kirish nuqtasi
    function handle(array $up): void {
        if (isset($up['callback_query'])) {
            $q = $up['callback_query']; $this->from = $q['from']; $this->cbId = $q['id'];
            $this->chat = $q['message']['chat']['id'] ?? $q['from']['id'];
            $this->msg = $q['message']['message_id'] ?? null; $this->isPhoto = !empty($q['message']['photo']);
            $u = $this->me();
            try { $this->callback($q['data'] ?? '', $u); } finally { $this->answer(); }
            return;
        }
        $m = $up['message'] ?? null;
        if (!$m || ($m['chat']['type'] ?? '') !== 'private') return;
        $this->from = $m['from']; $this->chat = $m['chat']['id'];
        if (!empty($m['photo'])) { $this->me(); $this->photo($m); return; }
        $text = trim($m['text'] ?? '');
        if ($text === '') return;
        if (preg_match('#^/start(?:@\w+)?(?:\s+(\S+))?#', $text, $mm)) {
            $ref = (isset($mm[1]) && preg_match('/^ref_(\d+)$/', $mm[1], $r)) ? (int)$r[1] : null;
            $u = $this->c->ensureUser((int)$this->from['id'], $this->from['username'] ?? null, $ref, $this->from['first_name'] ?? null);
            $this->c->setState((int)$u['id'], null);
            $this->sendHome($u); return;
        }
        $u = $this->me();
        if (preg_match('#^/(\w+)(?:@\w+)?\s*(.*)$#s', $text, $cm)) { $this->command($cm[1], trim($cm[2]), $u); return; }
        if ($u['state'] === 'promo') { $this->c->setState((int)$u['id'], null); $this->redeem($text); return; }
        $this->sendHome($u);
    }
    private function me(): array { return $this->c->ensureUser((int)$this->from['id'], $this->from['username'] ?? null, null, $this->from['first_name'] ?? null); }

    private function command(string $cmd, string $arg, array $u): void {
        $id = (int)$u['id'];
        switch ($cmd) {
            case 'promo':
                if ($arg !== '') { $this->redeem($arg); return; }
                $this->c->setState($id, 'promo'); $this->send('🎟 Promokodni yozib yuboring 👇'); return;
            case 'admin':
                if (!is_admin($id)) break;
                $this->send("🛠 <b>Admin panel</b>\nStatistika · cheklar · mijozlar · promokodlar · xabar yuborish", kb()->app('🛠 Ochish', admin_url())->get()); return;
            case 'stats':
                if (!is_admin($id)) break; $s = $this->c->stats();
                $this->send("👥 Foydalanuvchi: {$s['users']}\n🟢 Faol obuna: {$s['active']}\n💰 To'lagan: {$s['paid']}\n💳 Balanslar: " . rub($s['balance']) . "\n📈 Kurs: {$s['rate']}"); return;
            case 'rate':
                if (!is_admin($id)) break;
                if (!((float)$arg > 0)) { $this->send('Foydalanish: /rate 150'); return; }
                $this->c->setRate((float)$arg); $this->send("Kurs: 1 ₽ = $arg so'm"); return;
            case 'give':
                if (!is_admin($id)) break;
                $a = preg_split('/\s+/', $arg); $to = (int)($a[0] ?? 0); $r = (float)($a[1] ?? 0);
                if (!$to || !$r || !$this->c->user($to)) { $this->send('Foydalanish: /give <user_id> <rubl>'); return; }
                $this->c->credit($to, Price::kop($r), 'admin'); $this->send('Bajarildi.'); return;
        }
        $this->sendHome($u);
    }

    private function callback(string $d, array $u): void {
        $id = (int)$u['id']; $c = $this->c;
        if ($d !== 'promo' && $u['state']) $c->setState($id, null);
        if ($d === 'menu') { $this->show($this->homeText($c->user($id)), $this->menu($c->user($id))); return; }

        if ($d === 'trial') {
            if ($u['trial_used'] || $u['paid_once']) { $this->show("🎁 Bepul sinov faqat yangi foydalanuvchilarga, bir marta beriladi.", kb()->btn('💎 Tariflar', 'buy')->btn('‹ Orqaga', 'menu')->get()); return; }
            try {
                $r = $c->startTrial($id);
                $this->show('🎉 <b>' . Price::TRIAL_DAYS . " kunlik bepul sinov yoqildi!</b>\n\n" . $this->keysText($r['keys'], $r['sub']),
                    kb()->url('📲 Ilovani yuklab olish', cfg('site_url'))->row()->btn('📖 Qanday ulanadi?', 'guide')->btn('‹ Menyu', 'menu')->get());
            } catch (Throwable $e) { error_log('trial: ' . $e->getMessage()); $this->show("⚠️ Server hozir band. Birozdan keyin urinib ko'ring.", $this->back()); }
            return;
        }
        if ($d === 'buy') {
            $k = kb(); $base = Price::MONTHLY[1];
            foreach (Price::PLANS as $m) {
                $save = ($base - Price::monthly($m)) * $m;
                $k->btn(($m === 3 ? '🔥' : '💎') . " $m oy — " . Price::rub($m, 1) . ' ₽' . ($save ? "  (−$save ₽)" : ''), "buy:m:$m")->row();
            }
            $this->show("💎 <b>Tarifni tanlang</b>\n\n<blockquote>✓ Cheksiz trafik\n✓ Barcha davlatlar bitta kalitda\n✓ Reklamasiz, loglarsiz</blockquote>\nNarx 1 ta qurilma uchun. Qo'shimcha qurilma: <b>+" . Price::EXTRA_DEVICE . ' ₽/oy</b>.', $k->btn('‹ Orqaga', 'menu')->get());
            return;
        }
        if (preg_match('/^buy:m:([123])$/', $d, $m)) {
            $mo = (int)$m[1]; $k = kb();
            for ($i = 1; $i <= Price::MAX_DEVICES; $i++) { $k->btn("$i 📱 — " . Price::rub($mo, $i) . ' ₽', "buy:c:$mo:$i"); if ($i % 2 === 0) $k->row(); }
            $this->show("📱 <b>$mo oy</b> — nechta qurilmada ishlatasiz?", $k->row()->btn('‹ Orqaga', 'buy')->get());
            return;
        }
        if (preg_match('/^buy:c:([123]):([1-5])$/', $d, $m)) {
            $mo = (int)$m[1]; $dv = (int)$m[2]; $cost = Price::kop(Price::rub($mo, $dv)); $k = kb();
            $t = "🧾 <b>Buyurtma</b>\n\n├ Muddat: <b>$mo oy</b>\n├ Qurilma: <b>$dv ta</b>\n└ Narx: <b>" . rub($cost) . '</b> <i>(≈ ' . uzs(Price::rub($mo, $dv) * $c->rate()) . ")</i>\n\n" . $this->balance($u);
            if ($u['balance'] >= $cost) $k->btn("✅ Balansdan to'lash", "buy:ok:$mo:$dv")->row();
            else { $t .= "\n\n❗️ Yetmaydi: <b>" . rub($cost - (int)$u['balance']) . '</b>'; $k->btn("💳 Balansni to'ldirish", 'top')->row(); }
            $this->show($t, $k->btn('‹ Orqaga', "buy:m:$mo")->get());
            return;
        }
        if (preg_match('/^buy:ok:([123]):([1-5])$/', $d, $m)) {
            $this->answer('Bajarilmoqda…');
            try {
                $r = $c->purchase($id, (int)$m[1], (int)$m[2]);
                if (!$r['ok']) { $this->show('❗️ Balans yetmaydi: <b>' . rub($r['need']) . '</b> kerak.', kb()->btn("💳 To'ldirish", 'top')->btn('‹ Menyu', 'menu')->get()); return; }
                $this->show("✅ <b>Tayyor! To'lov qabul qilindi</b> (" . rub($r['cost']) . ")\n\n" . $this->keysText($r['keys'], $c->sub($id)),
                    kb()->url('📲 Ilovani yuklab olish', cfg('site_url'))->row()->btn("📖 Qo'llanma", 'guide')->btn('‹ Menyu', 'menu')->get());
                if ($r['bonusTo']) $this->send("🎉 Do'stingiz birinchi xaridni qildi! Balansingizga <b>+" . Price::REFERRAL_BONUS . " ₽</b> qo'shildi.", null, $r['bonusTo']);
            } catch (Throwable $e) { error_log('buy: ' . $e->getMessage()); $this->show("⚠️ Server xatosi. Pul yechilmadi — birozdan keyin qayta urinib ko'ring.", $this->back()); }
            return;
        }
        if ($d === 'keys') {
            $s = $c->sub($id);
            if (!$s) { $this->show("🔑 Sizda hali kalit yo'q.\n\nAvval <b>3 kun bepul</b> sinab ko'ring yoki tarif tanlang.", kb()->btn('🎁 3 kun bepul', 'trial')->btn('💎 Tariflar', 'buy')->row()->btn('‹ Orqaga', 'menu')->get()); return; }
            $st = $s['expire'] > $c->now() ? "🔑 <b>Kalitlaringiz</b>\n\n" : "🔴 <b>Muddat tugagan.</b> Uzaytirsangiz kalit yana ishlaydi.\n\n";
            $this->show($st . $this->keysText($c->keys($id), $s), kb()->btn('🔄 Uzaytirish', 'buy')->btn("📖 Qo'llanma", 'guide')->row()->btn('‹ Orqaga', 'menu')->get());
            return;
        }
        if ($d === 'guide') {
            $this->show("📖 <b>Qanday ulanadi? — 1 daqiqa</b>\n\n<b>1.</b> 📲 GegoVPN ilovasini yuklab oling (pastdagi tugma)\n<b>2.</b> 🔑 «Kalitlarim» dan kalitni bosing — nusxalanadi\n" .
                "<b>3.</b> 📋 Ilovada <b>«Kalitni qo'yish»</b> ni bosing\n<b>4.</b> ⚡️ Katta tugmani bosing — ulandingiz!\n\n<i>iPhone: App Store'dan Hiddify yoki Streisand ilovasiga xuddi shu kalitni qo'shing.</i>",
                kb()->url('📲 Ilovani yuklab olish', cfg('site_url'))->row()->btn('🔑 Kalitlarim', 'keys')->btn('‹ Orqaga', 'menu')->get());
            return;
        }
        if ($d === 'ref') {
            $link = 'https://t.me/' . cfg('bot_username') . "?start=ref_$id";
            $share = 'https://t.me/share/url?url=' . rawurlencode($link) . '&text=' . rawurlencode('GegoVPN — tez va reklamasiz VPN. 3 kun bepul 🎁');
            $this->show("🤝 <b>Do'stlarni taklif qiling</b>\n\nHar bir do'stingiz birinchi xaridini qilsa — sizga <b>+" . Price::REFERRAL_BONUS . " ₽</b>.\nCheklov yo'q! 🚀\n\n🔗 Havolangiz:\n<code>$link</code>",
                kb()->url("📤 Do'stga yuborish", $share)->row()->btn('‹ Orqaga', 'menu')->get());
            return;
        }
        if ($d === 'countries') {
            $this->show("🌍 <b>Davlatlar</b>\n\n" . implode("\n", array_map(function ($x) { return '▫️ ' . esc($x); }, cfg('countries'))) . "\n\n<i>Hammasi bitta kalitda — ilovada ro'yxatdan tanlaysiz.</i>", $this->back());
            return;
        }
        if ($d === 'help') { $this->show("💬 <b>Yordam</b>\n\nSavol yoki muammo bo'lsa: " . esc(cfg('support') ?: 'admin'), kb()->btn("📖 Qo'llanma", 'guide')->btn('‹ Orqaga', 'menu')->get()); return; }
        if ($d === 'promo') { $c->setState($id, 'promo'); $this->show("🎟 <b>Promokod</b>\n\nPromokodni shu chatga yozib yuboring 👇", $this->back('menu', '✖️ Bekor qilish')); return; }
        if ($d === 'bal') {
            $this->show($this->balance($u) . "\n\n📈 Kurs: 1 ₽ = <b>" . $c->rate() . " so'm</b>\n<i>To'lov so'mda yoki rublda, balans rublda.</i>", kb()->btn("➕ To'ldirish", 'top')->btn('🎟 Promokod', 'promo')->row()->btn('‹ Orqaga', 'menu')->get());
            return;
        }
        if ($d === 'top') {
            $this->show("💳 <b>To'lov usuli</b>", kb()->btn('⚡️ Humo — avtomatik', 'tm:humo')->row()->btn('🇺🇿 Uzcard / Humo — chek bilan', 'tm:uz')->row()->btn('🇷🇺 Rus karta (₽) — chek bilan', 'tm:ru')->row()->btn('‹ Orqaga', 'bal')->get());
            return;
        }
        if (preg_match('/^tm:(humo|uz|ru)$/', $d, $m)) {
            $k = kb(); $amts = $m[1] === 'ru' ? [100, 200, 300, 500] : [20000, 30000, 50000, 100000];
            foreach ($amts as $i => $a) { $k->btn($m[1] === 'ru' ? "$a ₽" : uzs($a), "ta:{$m[1]}:$a"); if ($i % 2) $k->row(); }
            $this->show('💰 <b>Summani tanlang</b>', $k->row()->btn('‹ Orqaga', 'top')->get());
            return;
        }
        if (preg_match('/^ta:(humo|uz|ru):(\d+)$/', $d, $m)) {
            $meth = $m[1]; $amount = (int)$m[2];
            if (!in_array($amount, [100, 200, 300, 500, 20000, 30000, 50000, 100000], true)) return;
            if ($meth === 'humo') {
                $inv = $c->createHumoInvoice($id, $amount);
                $this->show("⚡️ <b>Humo orqali to'lov</b>\n\n💳 Karta: <code>" . esc(cfg('humo_card')) . "</code>\n👤 " . esc(cfg('humo_owner')) . "\n\n💰 Aynan <b>" . uzs($inv['amount']) .
                    "</b> o'tkazing\n<i>(so'migacha bir xil bo'lishi shart!)</i>\n\n⏱ 30 daqiqa ichida avtomatik tushadi.", $this->back());
                return;
            }
            $inv = $c->createManualInvoice($id, $meth === 'ru' ? 'RUB' : 'UZS', $amount);
            $card = $meth === 'ru' ? '<code>' . esc(cfg('ru_card')) . "</code>\n👤 " . esc(cfg('ru_owner')) : '<code>' . esc(cfg('uz_card')) . '</code>';
            $this->show("🧾 <b>To'lov #{$inv['id']}</b>\n\n💳 Karta: $card\n💰 Summa: <b>" . ($meth === 'ru' ? "$amount ₽" : uzs($amount)) .
                "</b>\n\n📸 To'lagach, <b>chek rasmini shu chatga yuboring</b>. Admin tasdiqlagach balansga tushadi.", $this->back());
            return;
        }
        if (preg_match('/^adm:(ok|no):(\d+)$/', $d, $m)) {
            if (!is_admin($id)) { $this->answer("Ruxsat yo'q", true); return; }
            $res = admin_decide((int)$m[2], $m[1] === 'ok');
            $this->answer($res ? ($m[1] === 'ok' ? 'Tasdiqlandi' : 'Rad etildi') : "Allaqachon ko'rilgan");
            if ($this->msg) tg('editMessageReplyMarkup', ['chat_id' => $this->chat, 'message_id' => $this->msg, 'reply_markup' => ['inline_keyboard' => []]]);
            return;
        }
    }

    private function redeem(string $code): void {
        $r = $this->c->redeemPromo((int)$this->from['id'], $code);
        $err = ['none' => "❌ Bunday promokod yo'q", 'used' => '⚠️ Siz bu promokodni ishlatgansiz', 'empty' => '⌛️ Promokod tugagan'];
        $this->send($r['ok'] ? "🎉 Promokod qabul qilindi! Balansga <b>+" . rub($r['kop']) . '</b>' : $err[$r['reason']], $this->back('menu', '‹ Menyu'));
    }
    private function photo(array $m): void {
        $inv = $this->c->awaitingProof((int)$this->from['id']);
        if (!$inv) { $this->send("🤔 Hozir kutilayotgan to'lov yo'q. Avval «💳 Balans → To'ldirish» ni tanlang.", $this->back('menu', '‹ Menyu')); return; }
        $ph = end($m['photo'])['file_id'];
        $this->c->attachProof((int)$inv['id'], $ph);
        $k = kb()->btn('✅ Tasdiqlash', "adm:ok:{$inv['id']}")->btn('❌ Rad etish', "adm:no:{$inv['id']}")->get();
        foreach (cfg('admin_ids') as $a) {
            tg('sendPhoto', ['chat_id' => $a, 'photo' => $ph, 'reply_markup' => $k,
                'caption' => "🧾 Chek #{$inv['id']}\n👤 {$this->from['id']} @" . ($this->from['username'] ?? '-') . "\n💰 {$inv['amount']} {$inv['currency']}"]);
        }
        $this->send("📨 Chek adminga yuborildi. Odatda 5–30 daqiqada tasdiqlanadi.");
    }
}

// Chekni tasdiqlash/rad etish (bot tugmasi va admin panel uchun umumiy)
function admin_decide(int $invId, bool $ok): bool {
    $c = core(); $inv = $c->invoice($invId);
    if (!$inv) return false;
    if ($ok) {
        $r = $c->settle($invId, 'manual');
        if (!$r) return false;
        tg('sendMessage', ['chat_id' => $inv['user_id'], 'parse_mode' => 'HTML', 'text' => "✅ To'lov tasdiqlandi: <b>+" . rub($r['kop']) . '</b> balansga tushdi.', 'reply_markup' => kb()->btn('💎 Tarif tanlash', 'buy')->get()]);
        return true;
    }
    if (!$c->reject($invId)) return false;
    tg('sendMessage', ['chat_id' => $inv['user_id'], 'text' => "❌ To'lov tasdiqlanmadi. Savol bo'lsa yordamga yozing."]);
    return true;
}
