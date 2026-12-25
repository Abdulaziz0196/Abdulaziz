<?php
// Telegram bot mantiqi. Hammasi bitta "karta"da: /start logoli banner + matn + tugmalar,
// keyingi bosishlarda shu xabar tahrirlanadi (chat toza qoladi).
require_once __DIR__ . '/app.php';
require_once __DIR__ . '/i18n.php';
require_once __DIR__ . '/game.php';

final class Bot {
    private $c; private $chat; private $from; private $cbId; private $msg; private $isPhoto = false;
    function __construct(Core $core) { $this->c = $core; }

    // ===== til va pul birligi
    private $u = null;
    private function lang(): string { return L::ok($this->u['lang'] ?? null) ? $this->u['lang'] : 'uz'; }
    private function t(string $k, ...$a): string { return L::t($this->lang(), $k, ...$a); }
    private function cur(): string { $c = $this->u['cur'] ?? null; return in_array($c, Core::CURRENCIES, true) ? $c : 'RUB'; }
    // Asosiy narx har doim rublda; yoniga mijoz valyutasida taxminiy summa (rublda bo'lsa: uz → so'm, boshqalar → $)
    private function m(int $kop): string { return L::money($kop, 'RUB'); }
    private function approx(int $kop): string {
        $c = $this->cur(); if ($c === 'RUB') $c = $this->lang() === 'uz' ? 'UZS' : 'USD';
        return L::money($kop, $c, $this->c->rateOf($c));
    }
    private function trialLbl(): string { return $this->t('trial_lbl', Price::$trialDays, Price::$trialMb); }
    private function setUser(array $u): void { $this->u = $u; }
    // Telegram tili bo'yicha avtomatik til (birinchi kirishda)
    private function detectLang(?string $code): string {
        $c = strtolower(substr((string)$code, 0, 2));
        return L::ok($c) ? $c : ($c === 'be' || $c === 'mo' ? 'ru' : 'uz');
    }

    // ===== ko'rinish
    private function days(int $ts): int { return max(0, (int)ceil(($ts - $this->c->now()) / DAY)); }
    private function status(array $u): string {
        $s = $this->c->sub((int)$u['id']);
        if ($s && $s['expire'] > $this->c->now()) return $this->t('st_active', $this->days((int)$s['expire']), dmy((int)$s['expire']), $s['devices']);
        if ($s) return $this->t('st_expired');
        return ($u['trial_used'] || $u['paid_once']) ? $this->t('st_none') : $this->t('st_trial', $this->trialLbl());
    }
    private function balance(array $u): string {
        return $this->t('balance', $this->m((int)$u['balance']), $this->approx((int)$u['balance']));
    }
    private function homeText(array $u): string {
        $name = esc($this->from['first_name'] ?? ($u['first_name'] ?: ($u['username'] ?: $this->t('friend'))));
        $p = function ($m) { return $this->m(Price::kop((int)round($this->c->price($m, 1) / $m))); };
        return $this->t('home', $name, $this->status($u), $this->balance($u), $this->promoLine(), $this->m(Price::kop($this->c->price(1, 1))), $p(2), $p(3));
    }
    private function promoLine(): string {
        $s = $this->c->sale(); $b = $this->c->topupBonus(); $t = '';
        if ($s['pct']) $t .= $this->t('sale', $s['pct']) . ($s['until'] ? $this->t('until', dmy($s['until'])) : '') . "\n";
        if ($b) $t .= $this->t('bonus', $b) . "\n";
        return $t ? "$t\n" : '';
    }
    private function menu(array $u): array {
        $k = kb();
        if (webapp_url()) $k->app($this->t('b_app'), webapp_url())->row();
        if (alt_webapp_url()) $k->app($this->t('b_app2'), alt_webapp_url())->row();
        if (!$u['trial_used'] && !$u['paid_once']) $k->btn($this->t('b_trial'), 'trial');
        if ($this->c->freeAvailable((int)$u['id'])) $k->btn($this->t('b_free'), 'free')->row();
        $k->btn($this->t('b_plans'), 'buy')->row();
        if ((new Game($this->c))->server()) $k->btn($this->t('b_game'), 'game')->row();
        $k->btn($this->t('b_keys'), 'keys')->btn($this->t('b_bal'), 'bal')->row()
          ->url($this->t('b_dl'), cfg('site_url'))->btn($this->t('b_guide'), 'guide')->row()
          ->btn($this->t('b_ref', $this->m(Price::kop(Price::$referral))), 'ref')->btn($this->t('b_promo'), 'promo')->row()
          ->btn($this->t('b_countries'), 'countries')->btn($this->langBtn(), 'lang')->row()
          ->btn($this->t('b_help'), 'help');
        if (xabarchi_url()) $k->row()->url($this->t('b_xab'), xabarchi_url());
        if (is_admin($u['id']) && admin_url()) { $k->row()->app(alt_url() ? "🛠 Admin (VPN'siz)" : $this->t('b_admin'), admin_url()); if (alt_url()) $k->app('🛠 Admin (VPN bilan)', admin_url(alt_url())); }
        return $k->get();
    }
    private function appKb() { $k = kb()->app($this->t('b_app'), webapp_url())->row(); if (alt_webapp_url()) $k->app($this->t('b_app2'), alt_webapp_url())->row(); return $k; }
    private function langBtn(): string { [$f, $n] = L::LANGS[$this->lang()]; return "$f $n"; }
    private function supportUrl(): string { $s = cfg('support'); return $s ? 'https://t.me/' . ltrim($s, '@') : ''; }
    private function back(string $to = 'menu', ?string $label = null): array { return kb()->btn($label ?? $this->t('b_back'), $to)->get(); }
    private function cancelKb(): array { return $this->back('menu', $this->t('b_cancel')); }
    private function keysText(array $keys, array $sub): string {
        $lines = implode("\n\n", array_map(function ($k) { return '📱 <b>' . $this->t('dev') . " {$k['idx']}</b>\n<code>" . esc($k['sub_url']) . '</code>'; }, $keys));
        return "$lines\n\n" . $this->t('keys_foot', dmy((int)$sub['expire']), $this->days((int)$sub['expire']));
    }
    // Pastdagi doimiy menyu (reply keyboard)
    private function replyKb(): array {
        return ['keyboard' => [[['text' => $this->t('rk_menu')], ['text' => $this->t('rk_plans')]], [['text' => $this->t('rk_keys')], ['text' => $this->t('rk_bal')]], [['text' => $this->t('rk_set')], ['text' => $this->t('rk_help')]]],
            'resize_keyboard' => true, 'is_persistent' => true];
    }
    // Pastki menyuni (kerak bo'lsa) yangilaydi; til o'zgarsa qayta yuboriladi
    private function ensureReplyKb(bool $force = false): void {
        $id = (int)$this->u['id'];
        if (!$force && $this->c->get("rk_$id") === $this->lang()) return;
        $this->send($this->t('rk_hint'), $this->replyKb());
        $this->c->set("rk_$id", $this->lang());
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
        if (isset($up['pre_checkout_query'])) {   // Stars: 10 soniya ichida tasdiqlash shart
            $q = $up['pre_checkout_query'];
            tg('answerPreCheckoutQuery', ['pre_checkout_query_id' => $q['id'], 'ok' => ($q['currency'] ?? '') === 'XTR' && (int)$q['total_amount'] > 0]);
            return;
        }
        if (isset($up['callback_query'])) {
            $q = $up['callback_query']; $this->from = $q['from']; $this->cbId = $q['id'];
            $this->chat = $q['message']['chat']['id'] ?? $q['from']['id'];
            $this->msg = $q['message']['message_id'] ?? null; $this->isPhoto = !empty($q['message']['photo']);
            $u = $this->me();
            if ($u['blocked']) { $this->answer($this->t('blocked'), true); return; }
            try { $this->callback($q['data'] ?? '', $u); } finally { $this->answer(); }
            return;
        }
        $m = $up['message'] ?? null;
        if (!$m || ($m['chat']['type'] ?? '') !== 'private') return;
        $this->from = $m['from']; $this->chat = $m['chat']['id']; $this->msg = null; $this->isPhoto = false;
        $ref0 = preg_match('/^\/start ref_(\d+)/', (string)($m['text'] ?? ''), $rr) ? (int)$rr[1] : null;
        $u0 = $this->c->ensureUser((int)$this->from['id'], $this->from['username'] ?? null, $ref0, $this->from['first_name'] ?? null);
        $u0 = $this->initLang($u0);
        $this->setUser($u0);
        if ($u0['blocked']) { $this->send($this->t('blocked2', esc(cfg('support') ?: 'admin'))); return; }
        if (!empty($m['successful_payment'])) { $this->starsPaid($m['successful_payment']); return; }
        if (!empty($m['photo'])) { $this->photo($m); return; }
        $text = trim($m['text'] ?? '');
        if ($text === '') return;
        if (preg_match('#^/start(?:@\w+)?(?:\s+(\S+))?#', $text, $mm)) {
            $ref = (isset($mm[1]) && preg_match('/^ref_(\d+)$/', $mm[1], $r)) ? (int)$r[1] : null;
            $u = $this->c->ensureUser((int)$this->from['id'], $this->from['username'] ?? null, $ref, $this->from['first_name'] ?? null);
            $this->c->setState((int)$u['id'], null);
            ref_join_check((int)$u['id']);
            $this->ensureReplyKb();
            if (($mm[1] ?? '') === 'game' && (new Game($this->c))->server()) { $this->callback('game', $this->me()); return; }   // havola: t.me/bot?start=game
            $this->sendHome($this->me()); return;
        }
        $u = $this->me();
        if (preg_match('#^/(\w+)(?:@\w+)?\s*(.*)$#s', $text, $cm)) { $this->command($cm[1], trim($cm[2]), $u); return; }
        // pastki doimiy menyu tugmalari (istalgan tilda)
        foreach (['rk_menu' => 'menu', 'rk_plans' => 'buy', 'rk_keys' => 'keys', 'rk_bal' => 'bal', 'rk_set' => 'set', 'rk_help' => 'help'] as $k => $cb) {
            if (in_array($text, L::all($k), true)) { $this->c->setState((int)$u['id'], null); $cb === 'menu' ? $this->sendHome($u) : $this->callback($cb, $u); return; }
        }
        if ($u['state'] === 'promo') { $this->c->setState((int)$u['id'], null); $this->redeem($text); return; }
        if (preg_match('/^amt:(humo|uz|ru|stars)$/', (string)$u['state'], $am)) {
            $n = (int)preg_replace('/\D+/', '', explode(',', str_replace(['.', ' '], ['', ''], $text))[0]);
            [$lo, $hi] = self::amtRange($am[1]);
            if ($n < $lo || $n > $hi) { $this->send($this->t('bad_amt', $lo, $hi)); return; }
            $this->c->setState((int)$u['id'], null); $this->setUser($u); $this->payAmount($am[1], $n, $u); return;
        }
        if ($u['state'] === 'support') { $this->c->setState((int)$u['id'], null); $this->toAdmins($u, $text); return; }
        if (is_admin($u['id']) && preg_match('/^reply:(\d+)$/', (string)$u['state'], $rm)) {
            $this->c->setState((int)$u['id'], null);
            $r = admin_message((int)$rm[1], $text);
            $this->send($r ? '✅ Javob yuborildi.' : "❌ Yuborilmadi (mijoz botni bloklagan bo'lishi mumkin).");
            return;
        }
        $this->sendHome($u);
    }
    // Birinchi marta: Telegram tiliga qarab til, valyuta — rubl
    private function initLang(array $u): array {
        if (L::ok($u['lang'] ?? null)) return $u;
        $this->c->setLang((int)$u['id'], $this->detectLang($this->from['language_code'] ?? null));
        return $this->c->user((int)$u['id']);
    }
    private function me(): array {
        $u = $this->initLang($this->c->ensureUser((int)$this->from['id'], $this->from['username'] ?? null, null, $this->from['first_name'] ?? null));
        $this->setUser($u); return $u;
    }

    private function command(string $cmd, string $arg, array $u): void {
        $id = (int)$u['id'];
        switch ($cmd) {
            case 'help':
                $this->c->setState($id, 'support'); $this->send($this->t('help'), $this->cancelKb()); return;
            case 'promo':
                if ($arg !== '') { $this->redeem($arg); return; }
                $this->c->setState($id, 'promo'); $this->send($this->t('promo'), $this->cancelKb()); return;
            case 'game': if ((new Game($this->c))->server()) { $this->callback('game', $u); return; } break;
            case 'lang': $this->callback('lang', $u); return;
            case 'settings': $this->callback('set', $u); return;
            case 'admin':
                if (!is_admin($id)) break;
                $this->send("🛠 <b>Admin panel</b>\nStatistika · cheklar · mijozlar · promokodlar · xabar yuborish", (alt_url() ? kb()->app("🛠 VPN'siz ochish", admin_url())->app('🛠 VPN bilan ochish', admin_url(alt_url())) : kb()->app('🛠 Ochish', admin_url()))->get()); return;
            case 'stats':
                if (!is_admin($id)) break; $s = $this->c->stats();
                $this->send("👥 Foydalanuvchi: {$s['users']}\n🟢 Faol obuna: {$s['active']}\n💰 To'lagan: {$s['paid']}\n💳 Balanslar: " . rub($s['balance']) . "\n📈 Kurs: {$s['rate']}"); return;
            case 'rate':
                if (!is_admin($id)) break;
                if (!((float)$arg > 0)) { $this->send('Foydalanish: /rate 150'); return; }
                $this->c->setRate((float)$arg); $this->send("Kurs: 1 ₽ = $arg so'm"); return;
            case 'grant':   // /grant <id> <kun> [qurilma] — mijozga kalit/obuna berish (limitsiz)
                if (!is_admin($id)) break;
                $a = preg_split('/\s+/', $arg); $to = (int)($a[0] ?? 0); $dv = max(1, (int)($a[2] ?? 1));
                $dur = strtolower($a[1] ?? ''); $days = 0; $min = 0;
                if (preg_match('/^(\d+)(m|h|d)?$/', $dur, $mm)) { $n = (int)$mm[1]; $u = $mm[2] ?? 'd'; if ($u === 'd') $days = $n; else $min = $u === 'h' ? $n * 60 : $n; }
                if (!$to || ($days < 1 && $min < 1) || !$this->c->user($to)) { $this->send('Foydalanish: /grant <user_id> <muddat> [qurilma]  — muddat: 30m (daqiqa), 2h (soat), 7d yoki 7 (kun)'); return; }
                try { $r = admin_grant($to, $days, $dv, $min); $this->send('✅ Berildi: ' . ($min ? dur_lbl($min) : "$days kun") . ", $dv qurilma. Mijozga kalitlar yuborildi."); }
                catch (Throwable $e) { error_log('grant: ' . $e->getMessage()); $this->send('❌ Xato: ' . esc($e->getMessage())); }
                return;
            case 'price':   // /price — ko'rish; /price m1 99 — o'zgartirish (m1 m2 m3 extra referral trial_days trial_mb)
                if (!is_admin($id)) break;
                $a = preg_split('/\s+/', $arg);
                if (count($a) === 2 && is_numeric($a[1]) && array_key_exists($a[0], $this->c->pricesRaw())) $this->c->setPrices([$a[0] => $a[1]]);
                $this->send("💎 Narxlar (₽)\n" . implode("\n", array_map(function ($k, $v) { return "$k = $v"; }, array_keys($this->c->pricesRaw()), $this->c->pricesRaw())) . "\n\nO'zgartirish: /price m1 109"); return;
            case 'give':
                if (!is_admin($id)) break;
                $a = preg_split('/\s+/', $arg); $to = (int)($a[0] ?? 0); $r = (float)($a[1] ?? 0);
                if (!$to || !$r || !$this->c->user($to)) { $this->send('Foydalanish: /give <user_id> <rubl>'); return; }
                $this->c->credit($to, Price::kop($r), 'admin'); $this->send('Bajarildi.'); return;
        }
        $this->sendHome($u);
    }

    private function callback(string $d, array $u): void {
        $id = (int)$u['id']; $c = $this->c; $this->setUser($u);
        if ($u['state']) $c->setState($id, null);
        if ($d === 'menu') { $u = $c->user($id); $this->setUser($u); $this->show($this->homeText($u), $this->menu($u)); return; }

        // ---- til va valyuta
        if ($d === 'set') {
            $this->show($this->t('set', $this->langBtn(), $this->cur()), kb()->btn($this->t('b_lang'), 'lang')->row()->btn($this->t('b_cur'), 'cur')->row()->btn($this->t('b_back'), 'menu')->get());
            return;
        }
        if ($d === 'lang') {
            $k = kb(); $i = 0;
            foreach (L::LANGS as $code => [$flag, $name]) { $k->btn("$flag $name", "lng:$code"); if ($i++ % 2) $k->row(); }
            $this->show($this->t('pick_lang'), $k->row()->btn($this->t('b_back'), 'set')->get());
            return;
        }
        if (preg_match('/^lng:([a-z]{2})$/', $d, $m) && L::ok($m[1])) {
            $c->setLang($id, $m[1]); $u = $c->user($id); $this->setUser($u);
            $this->answer($this->t('saved'));
            $this->ensureReplyKb(true);
            $this->show($this->homeText($u), $this->menu($u));
            return;
        }
        if ($d === 'cur') {
            $k = kb(); $i = 0;
            foreach (Core::CURRENCIES as $cur) { $k->btn(($cur === $this->cur() ? '✅ ' : '') . $cur . ' (' . L::CUR[$cur][0] . ')', "cur:$cur"); if ($i++ % 3 === 2) $k->row(); }
            $this->show($this->t('pick_cur'), $k->row()->btn($this->t('b_back'), 'set')->get());
            return;
        }
        if (preg_match('/^cur:([A-Z]{3})$/', $d, $m) && in_array($m[1], Core::CURRENCIES, true)) {
            $c->setCur($id, $m[1]); $u = $c->user($id); $this->setUser($u);
            $this->answer($this->t('saved'));
            $this->show($this->t('set', $this->langBtn(), $this->cur()), kb()->btn($this->t('b_lang'), 'lang')->row()->btn($this->t('b_cur'), 'cur')->row()->btn($this->t('b_back'), 'menu')->get());
            return;
        }

        if ($d === 'game' || strpos($d, 'game:') === 0) { $this->game(substr($d, 5) ?: '', $u); return; }

        // ---- bepul sinov: IP bo'yicha himoya uchun ilova (Mini App) ichida yoqiladi
        if ($d === 'trial' || $d === 'trial_go') {
            if ($u['trial_used'] || $u['paid_once']) { $this->show($this->t('trial_used'), kb()->btn($this->t('b_plans'), 'buy')->btn($this->t('b_back'), 'menu')->get()); return; }
            if (webapp_url() && $d === 'trial') { $this->show($this->t('trial_app', $this->trialLbl()), $this->appKb()->btn($this->t('b_trial_here'), 'trial_go')->row()->btn($this->t('b_back'), 'menu')->get()); return; }
            try {
                $r = $c->startTrial($id);
                ref_join_check($id);
                $this->show($this->t('trial_on', $this->trialLbl()) . $this->keysText($r['keys'], $r['sub']),
                    kb()->url($this->t('b_dl'), cfg('site_url'))->row()->btn($this->t('b_how'), 'guide')->btn($this->t('b_menu'), 'menu')->get());
            } catch (Throwable $e) { error_log('trial: ' . $e->getMessage()); $this->show($this->t('server_busy'), $this->back()); }
            return;
        }
        if ($d === 'free') {
            try {
                $r = $c->claimFree($id);
                if (!$r['ok']) { $this->show($this->t('free_no'), $this->back()); return; }
                $this->show($this->t('free_on', Core::FREE_MB) . $this->keysText($r['keys'], $r['sub']), kb()->btn($this->t('b_plans'), 'buy')->btn($this->t('b_menu'), 'menu')->get());
            } catch (Throwable $e) { error_log('free: ' . $e->getMessage()); $this->show($this->t('server_busy'), $this->back()); }
            return;
        }
        if ($d === 'buy') {
            $k = kb(); $base = Price::$monthly[1];
            foreach (Price::PLANS as $m) {
                $save = $base * $m - $c->price($m, 1);
                $k->btn($this->t('plan_btn', $m === 3 ? '🔥' : '💎', $m, $this->m(Price::kop($c->price($m, 1))), $save > 0 ? '  (−' . $this->m(Price::kop($save)) . ')' : ''), "buy:m:$m")->row();
            }
            $this->show($this->t('plans', $this->promoLine(), $this->m(Price::kop(Price::$extra))), $k->btn($this->t('b_back'), 'menu')->get());
            return;
        }
        if (preg_match('/^buy:m:([123])$/', $d, $m)) {
            $mo = (int)$m[1]; $k = kb();
            for ($i = 1; $i <= Price::MAX_DEVICES; $i++) { $k->btn("$i 📱 — " . $this->m(Price::kop($c->price($mo, $i))), "buy:c:$mo:$i"); if ($i % 2 === 0) $k->row(); }
            $this->show($this->t('devq', $mo), $k->row()->btn($this->t('b_back'), 'buy')->get());
            return;
        }
        if (preg_match('/^buy:c:([123]):([1-5])$/', $d, $m)) {
            $mo = (int)$m[1]; $dv = (int)$m[2]; $cost = Price::kop($c->price($mo, $dv)); $k = kb(); $full = Price::rub($mo, $dv);
            $old = $full * 100 > $cost ? ' <s>' . $this->m(Price::kop($full)) . '</s>' : '';
            $t = $this->t('order', $mo, $dv, $this->m($cost), $old, $this->approx($cost), $this->balance($u));
            if ($u['balance'] >= $cost) $k->btn($this->t('b_paybal'), "buy:ok:$mo:$dv")->row();
            else { $t .= $this->t('short', $this->m($cost - (int)$u['balance'])); $k->btn($this->t('b_topup2'), 'top')->row(); }
            $this->show($t, $k->btn($this->t('b_back'), "buy:m:$mo")->get());
            return;
        }
        if (preg_match('/^buy:ok:([123]):([1-5])$/', $d, $m)) {
            $this->answer($this->t('working'));
            try {
                $r = $c->purchase($id, (int)$m[1], (int)$m[2]);
                if (!$r['ok']) { $this->show($this->t('need', $this->m($r['need'])), kb()->btn($this->t('b_topup'), 'top')->btn($this->t('b_menu'), 'menu')->get()); return; }
                $this->show($this->t('paid', $this->m($r['cost'])) . $this->keysText($r['keys'], $c->sub($id)),
                    kb()->url($this->t('b_dl'), cfg('site_url'))->row()->btn($this->t('b_guide'), 'guide')->btn($this->t('b_menu'), 'menu')->get());
                if ($r['bonusTo']) $this->notifyRef((int)$r['bonusTo']);
            } catch (Throwable $e) { error_log('buy: ' . $e->getMessage()); $this->show($this->t('srv_err'), $this->back()); }
            return;
        }
        if ($d === 'keys') {
            $s = $c->sub($id);
            if (!$s) { $this->show($this->t('nokeys'), kb()->btn($this->t('b_trial'), 'trial')->btn($this->t('b_plans'), 'buy')->row()->btn($this->t('b_back'), 'menu')->get()); return; }
            $st = $s['expire'] > $c->now() ? $this->t('keys_h') : $this->t('keys_exp');
            $this->show($st . $this->keysText($c->keys($id), $s), kb()->btn($this->t('b_extend'), 'buy')->btn($this->t('b_guide'), 'guide')->row()->btn($this->t('b_back'), 'menu')->get());
            return;
        }
        if ($d === 'guide') {
            $this->show($this->t('guide', apk_url(), apk_mirror_url()), kb()->url($this->t('b_dl'), cfg('site_url'))->row()->btn($this->t('b_keys'), 'keys')->btn($this->t('b_back'), 'menu')->get());
            return;
        }
        if ($d === 'ref') {
            $link = 'https://t.me/' . cfg('bot_username') . "?start=ref_$id";
            $share = 'https://t.me/share/url?url=' . rawurlencode($link) . '&text=' . rawurlencode($this->t('share_txt'));
            $this->show($this->t('ref', $this->m(Price::kop(Price::$referral)), $link) . (Price::$refJoin > 0 ? $this->t('ref_note', $this->m(Price::kop(Price::$refJoin))) : ''), kb()->url($this->t('b_share'), $share)->row()->btn($this->t('b_back'), 'menu')->get());
            return;
        }
        if ($d === 'countries') {
            $this->show($this->t('countries', implode("\n", array_map(function ($x) { return '▫️ ' . esc($x); }, cfg('countries')))), $this->back());
            return;
        }
        if ($d === 'help') { $c->setState($id, 'support'); $this->show($this->t('help'), $this->cancelKb()); return; }
        if (preg_match('/^rep:(\d+)$/', $d, $m)) {
            if (!is_admin($id)) return;
            $c->setState($id, 'reply:' . $m[1]);
            $this->send("✍️ <b>{$m[1]}</b> ga javobingizni yozing:", $this->cancelKb());
            return;
        }
        if ($d === 'promo') { $c->setState($id, 'promo'); $this->show($this->t('promo'), $this->cancelKb()); return; }
        if ($d === 'bal') {
            $this->show($this->t('bal', $this->balance($u), $this->promoLine(), $c->rate() . " so'm"), kb()->btn($this->t('b_topup'), 'top')->btn($this->t('b_promo'), 'promo')->row()->btn($this->t('b_back'), 'menu')->get());
            return;
        }
        if ($d === 'top') {
            if (($ex = $c->pendingAuto($id))) { $this->showAuto($ex, true); return; }
            $k = kb()->btn($this->t('pm_stars'), 'tm:stars')->row()->btn($this->t('pm_humo'), 'tm:humo')->row()->btn($this->t('pm_uz'), 'tm:uz')->row();
            if (cfg('ru_on')) $k->btn($this->t('pm_ru'), 'tm:ru')->row();
            $this->show($this->t('pay_h'), $k->btn($this->t('b_back'), 'bal')->get());
            return;
        }
        if (preg_match('/^pcx:(\d+)$/', $d, $m)) {
            $c->cancelInvoice((int)$m[1], $id);
            $this->show($this->t('pay_cancel'), kb()->btn($this->t('b_topup'), 'top')->btn($this->t('b_menu'), 'menu')->get());
            return;
        }
        if (preg_match('/^tm:(humo|uz|ru|stars)$/', $d, $m)) {
            if ($m[1] === 'ru' && !cfg('ru_on')) return;
            if (in_array($m[1], ['humo', 'uz'], true) && ($m[1] === 'humo' || cfg('uz_auto')) && ($ex = $c->pendingAuto($id))) { $this->showAuto($ex, true); return; }
            $k = kb();
            $amts = $m[1] === 'ru' ? [100, 200, 300, 500] : ($m[1] === 'stars' ? [50, 100, 250, 500] : [20000, 30000, 50000, 100000]);
            foreach ($amts as $i => $a) {
                $lbl = $m[1] === 'ru' ? "$a ₽" : ($m[1] === 'stars' ? "$a ⭐ → " . $this->m((int)floor($a * $c->starsRub() * 100)) : uzs($a));
                $k->btn($lbl, "ta:{$m[1]}:$a"); if ($i % 2) $k->row();
            }
            $this->show($this->t('amt_h'), $k->row()->btn($this->t('b_other'), "to:{$m[1]}")->row()->btn($this->t('b_back'), 'top')->get());
            return;
        }
        if (preg_match('/^to:(humo|uz|ru|stars)$/', $d, $m)) {
            [$lo, $hi, $ex] = self::amtRange($m[1]);
            $c->setState($id, 'amt:' . $m[1]);
            $f = function ($n) use ($m) { return $m[1] === 'ru' ? "$n ₽" : ($m[1] === 'stars' ? "$n ⭐" : uzs($n)); };
            $this->show($this->t('ask_amt', $ex, $f($lo), $f($hi)), kb()->btn($this->t('b_back'), 'tm:' . $m[1])->get());
            return;
        }
        if (preg_match('/^ta:(humo|uz|ru|stars):(\d+)$/', $d, $m)) { $this->payAmount($m[1], (int)$m[2], $u); return; }
        if (preg_match('/^adm:(ok|no):(\d+)(?::(\d+))?$/', $d, $m)) {
            if (!is_admin($id)) { $this->answer("Ruxsat yo'q", true); return; }
            $res = admin_decide((int)$m[2], $m[1] === 'ok', (int)($m[3] ?? 0));
            $this->answer($res ? ($m[1] === 'ok' ? 'Tasdiqlandi' : 'Rad etildi') : "Allaqachon ko'rilgan");
            if ($this->msg) tg('editMessageReplyMarkup', ['chat_id' => $this->chat, 'message_id' => $this->msg, 'reply_markup' => ['inline_keyboard' => []]]);
            return;
        }
    }
    // ===== O'yin VPN (CS, PUBG)
    private function game(string $a, array $u): void {
        $id = (int)$u['id']; $g = new Game($this->c); $cost = Price::kop($g->price()); $back = kb()->btn($this->t('b_back'), 'game')->get();
        $fail = ['server' => 'g_busy', 'used' => 'g_used', 'off' => 'g_off'];
        if ($a === 'trial' || $a === 'ok') {
            try { $r = $a === 'trial' ? $g->startTrial($id) : $g->buy($id); }
            catch (Throwable $e) { error_log('game: ' . $e->getMessage()); $r = ['ok' => false, 'reason' => 'server']; }
            if (!$r['ok']) {
                if ($r['reason'] === 'balance') $this->show($this->t('need', $this->m($r['need'])), kb()->btn($this->t('b_topup'), 'top')->btn($this->t('b_back'), 'game')->get());
                else $this->show($this->t($fail[$r['reason']]), $back);
                return;
            }
            $this->show($this->t($a === 'trial' ? 'g_trial_on' : 'g_paid', dmyhm((int)$r['peer']['expire'])), $back);
            // kalit faqat birinchi marta yuboriladi: uzaytirganda ilovadagi eski kalit o'zi ishlaydi
            if ($r['new']) $this->gameKey($g, $r['peer']);
            return;
        }
        $p = $g->peer($id);
        if ($a === 'key' && $p && $g->server()) { $this->gameKey($g, $p); return; }
        if ($a === 'buy') {
            $k = kb(); $t = $this->t('g_order', $this->m($cost), $this->approx($cost), $this->balance($u));
            if ($u['balance'] >= $cost) $k->btn($this->t('b_paybal'), 'game:ok')->row();
            else { $t .= $this->t('short', $this->m($cost - (int)$u['balance'])); $k->btn($this->t('b_topup2'), 'top')->row(); }
            $this->show($t, $k->btn($this->t('b_back'), 'game')->get()); return;
        }
        $st = !$p || !$p['expire'] ? '' : ($p['off'] ? $this->t('g_off') : ($g->active($p) ? $this->t('g_act', dmyhm((int)$p['expire'])) : $this->t('g_end')));
        $k = kb();
        if ($g->trialLeft($id)) $k->btn($this->t('g_b_trial'), 'game:trial')->row();
        $k->btn($this->t($p && $p['paid'] ? 'g_b_ext' : 'g_b_buy', $this->m($cost)), 'game:buy')->row();
        if ($p) $k->btn($this->t('g_b_key'), 'game:key')->row();
        $this->show($this->t('g_h', $this->m($cost), $this->approx($cost)) . ($st ? "\n\n$st" : ''), $k->btn($this->t('b_back'), 'menu')->get());
    }
    private function gameKey(Game $g, array $p): void {
        $f = tempnam(sys_get_temp_dir(), 'gg'); file_put_contents($f, $g->conf($p));
        try { $r = tg('sendDocument', ['chat_id' => $this->chat, 'document' => new CURLFile($f, 'application/octet-stream', 'GegoGame.conf'), 'caption' => $this->t('g_key'), 'parse_mode' => 'HTML',
            'reply_markup' => kb()->url('📲 iPhone', 'https://apps.apple.com/app/wireguard/id1441195209')->url('📲 Android', 'https://play.google.com/store/apps/details?id=com.wireguard.android')->get()]); }
        finally { @unlink($f); }
        if (empty($r['ok'])) $this->send($this->t('srv_err'));
    }
    // Chegaralar: [eng kami, eng ko'pi, namuna]
    static function amtRange(string $m): array {
        return $m === 'ru' ? [10, 1000000, '350'] : ($m === 'stars' ? [1, 10000, '75'] : [1000, 100000000, '40000']);
    }
    // Tanlangan usul va summa bo'yicha hisob-faktura yaratish
    private function payAmount(string $meth, int $amount, array $u): void {
        $id = (int)$u['id']; $c = $this->c;
        [$lo, $hi] = self::amtRange($meth);
        if ($amount < $lo || $amount > $hi) { $this->send($this->t('bad_amt', $lo, $hi), kb()->btn($this->t('b_back'), 'tm:' . $meth)->get()); return; }
        if ($meth === 'stars') {
            $this->answer();
            tg('sendInvoice', ['chat_id' => $this->chat, 'title' => $this->t('stars_t'), 'description' => $this->t('stars_d', $amount, $this->m((int)floor($amount * $c->starsRub() * 100))),
                'payload' => "stars:$id:$amount", 'currency' => 'XTR', 'prices' => [['label' => 'GegoVPN', 'amount' => $amount]]]);
            return;
        }
        if ($meth === 'humo' || ($meth === 'uz' && cfg('uz_auto'))) {
            try { $inv = $c->createAutoInvoice($id, $meth === 'humo' ? 'humo' : 'uzauto', $amount); } catch (Throwable $e) { $this->show($this->t('server_busy'), $this->back()); return; }
            $this->showAuto($inv, !empty($inv['reused']));
            return;
        }
        $inv = $c->createManualInvoice($id, $meth === 'ru' ? 'RUB' : 'UZS', $amount);
        $card = $meth === 'ru' ? '<code>' . esc(pay_cfg('ru_card')) . "</code>\n👤 " . esc(pay_cfg('ru_owner')) : '<code>' . esc(pay_cfg('uz_card')) . '</code>';
        $this->show($this->t('manual_t', (int)$inv['id'], $card, $meth === 'ru' ? "$amount ₽" : uzs($amount)), $this->back());
        return;
    }
    // Ochiq avto-to'lov ma'lumoti: karta, aniq summa, qolgan vaqt va "Bekor qilish" tugmasi
    private function showAuto(array $inv, bool $again = false): void {
        $uz = $inv['method'] === 'uzauto';
        $card = esc(pay_cfg($uz ? 'uz_card' : 'humo_card')); $owner = $uz ? '—' : esc(pay_cfg('humo_owner'));
        $min = max(1, (int)ceil(((int)$inv['expires'] - $this->c->now()) / 60));
        $txt = ($again ? $this->t('auto_again') : '') . $this->t('auto_t', $uz ? 'Uzcard' : 'Humo', $card, $owner, uzs($inv['amount']), $min);
        $this->show($txt, kb()->btn($this->t('b_cancelpay'), 'pcx:' . (int)$inv['id'])->row()->btn($this->t('b_menu'), 'menu')->get());
    }
    // Do'st birinchi xarid qilganda — taklif qilgan odamga (uning tilida) xabar
    private function notifyRef(int $to): void {
        $ru = $this->c->user($to); $lang = L::ok($ru['lang'] ?? null) ? $ru['lang'] : 'uz';
        tg('sendMessage', ['chat_id' => $to, 'parse_mode' => 'HTML', 'text' => L::t($lang, 'ref_bonus', L::money(Price::kop(Price::$referral)))]);
    }
    // Telegram Stars to'lovi muvaffaqiyatli bo'ldi
    private function starsPaid(array $sp): void {
        if (($sp['currency'] ?? '') !== 'XTR') return;
        $id = (int)$this->from['id']; $stars = (int)($sp['total_amount'] ?? 0);
        $r = $this->c->creditStars($id, $stars, (string)($sp['telegram_payment_charge_id'] ?? ''));
        if (!$r) return;
        $this->send($this->t('stars_ok', $this->m($r['kop'] + $r['bonus'])), kb()->btn($this->t('b_choose'), 'buy')->get());
        foreach (cfg('admin_ids') as $a) tg('sendMessage', ['chat_id' => $a, 'text' => "⭐ Stars: {$stars} ⭐ · mijoz $id · +" . rub($r['kop'] + $r['bonus'])]);
    }

    // Mijoz xabari -> bazaga va adminlarga (javob tugmasi bilan)
    private function toAdmins(array $u, string $text): void {
        $this->c->addMessage((int)$u['id'], 'in', $text);
        $who = esc($u['first_name'] ?: 'Mijoz') . ($u['username'] ? ' @' . esc($u['username']) : '') . " · <code>{$u['id']}</code> · " . strtoupper($this->lang());
        foreach (cfg('admin_ids') as $a) tg('sendMessage', ['chat_id' => $a, 'parse_mode' => 'HTML', 'text' => "📩 <b>Yangi xabar</b>\n$who\n\n" . esc($text),
            'reply_markup' => kb()->btn('↩️ Javob berish', "rep:{$u['id']}")->get()]);
        $this->send($this->t('help_sent'), $this->back('menu', $this->t('b_menu')));
    }
    private function redeem(string $code): void {
        $r = $this->c->redeemPromo((int)$this->from['id'], $code);
        $err = ['none' => $this->t('promo_none'), 'used' => $this->t('promo_used'), 'empty' => $this->t('promo_empty')];
        $this->send($r['ok'] ? $this->t('promo_ok', $this->m($r['kop'])) : $err[$r['reason']], $this->back('menu', $this->t('b_menu')));
    }
    private function photo(array $m): void {
        $inv = $this->c->awaitingProof((int)$this->from['id']);
        if (!$inv) { $this->send($this->t('no_pending'), $this->back('menu', $this->t('b_menu'))); return; }
        $ph = end($m['photo'])['file_id'];
        $this->c->attachProof((int)$inv['id'], $ph);
        $auto = in_array($inv['method'], Core::AUTO_METHODS, true); $near = $this->c->nearIncomes($inv); $k = kb(); $info = '';
        foreach ($near as $n) { $k->btn('✅ Kartaga tushgani: ' . uzs($n['amount']) . ' · ' . date('H:i', (int)$n['at']), "adm:ok:{$inv['id']}:{$n['id']}")->row(); }
        if ($auto) $info = "\n⚠️ " . ($inv['method'] === 'uzauto' ? 'Uzcard' : 'Humo') . " avto-to'lovi o'zi tushmadi (summa farq qilgan yoki kechikkan). Chekdagi summani tekshiring." . ($near ? '' : " Boshqa summa tushsa: Admin panel → Cheklar.");
        $k = $k->btn($auto ? '✅ Hisobdagi: ' . uzs($inv['amount']) : '✅ Tasdiqlash', "adm:ok:{$inv['id']}")->row()->btn('❌ Rad etish', "adm:no:{$inv['id']}")->get();
        foreach (cfg('admin_ids') as $a) {
            tg('sendPhoto', ['chat_id' => $a, 'photo' => $ph, 'reply_markup' => $k,
                'caption' => "🧾 Chek #{$inv['id']}\n👤 {$this->from['id']} @" . ($this->from['username'] ?? '-') . "\n💰 {$inv['amount']} {$inv['currency']}$info"]);
        }
        $this->send($this->t('proof_sent'));
    }
}

function user_lang(array $u): string { return L::ok($u['lang'] ?? null) ? $u['lang'] : 'uz'; }

// Chekni tasdiqlash/rad etish (bot tugmasi va admin panel uchun umumiy)
function admin_decide(int $invId, bool $ok, int $incomeId = 0): bool {
    $c = core(); $inv = $c->invoice($invId);
    if (!$inv) return false;
    $lang = user_lang($c->user((int)$inv['user_id']) ?: []);
    if ($ok) {
        $r = $c->settle($invId, 'manual', $incomeId);
        if (!$r) return false;
        tg('sendMessage', ['chat_id' => $inv['user_id'], 'parse_mode' => 'HTML', 'reply_markup' => kb()->btn(L::t($lang, 'b_choose'), 'buy')->get(),
            'text' => L::t($lang, 'pay_ok', rub($r['kop'])) . (!empty($r['bonus']) ? L::t($lang, 'pay_bonus', rub($r['bonus'])) : '')]);
        return true;
    }
    if (!$c->reject($invId)) return false;
    tg('sendMessage', ['chat_id' => $inv['user_id'], 'text' => L::t($lang, 'pay_no')]);
    return true;
}

// Admin -> mijoz xabari (bot orqali keladi)
function admin_message(int $userId, string $text): bool {
    $text = trim($text);
    if ($text === '' || !core()->user($userId)) return false;
    $lang = user_lang(core()->user($userId));
    $r = tg('sendMessage', ['chat_id' => $userId, 'parse_mode' => 'HTML', 'text' => L::t($lang, 'admin_msg') . "\n" . esc($text), 'reply_markup' => kb()->btn(L::t($lang, 'b_reply'), 'help')->get()]);
    if (empty($r['ok'])) return false;
    core()->addMessage($userId, 'out', $text);
    return true;
}

function dur_lbl(int $m): string { return $m >= 1440 && $m % 1440 === 0 ? ($m / 1440) . ' kun' : ($m >= 60 && $m % 60 === 0 ? ($m / 60) . ' soat' : $m . ' daqiqa'); }
// Admin: mijozga kalit/obuna berish (limitsiz) va unga kalitlarni yuborish
function admin_grant(int $userId, int $days, int $devices = 1, int $minutes = 0): array {
    $c = core(); $r = $c->grant($userId, $days, $devices, $minutes);
    $lang = user_lang($c->user($userId));
    $keys = implode("\n\n", array_map(function ($k) use ($lang) { return '📱 <b>' . L::t($lang, 'dev') . " {$k['idx']}</b>\n<code>" . esc($k['sub_url']) . '</code>'; }, $r['keys']));
    tg('sendMessage', ['chat_id' => $userId, 'parse_mode' => 'HTML', 'reply_markup' => kb()->url(L::t($lang, 'b_dl'), cfg('site_url'))->row()->btn(L::t($lang, 'b_guide'), 'guide')->get(),
        'text' => "🎁 <b>GegoVPN</b>\n\n$keys\n\n" . ($minutes > 0 ? '⏳ ' . dur_lbl($minutes) . "\n\n<i>GegoVPN ilovasida «Kalitni qo'yish» ni bosing.</i>" : L::t($lang, 'keys_foot', dmy($r['expire']), max(0, (int)ceil(($r['expire'] - $c->now()) / DAY))))]);
    return $r;
}
