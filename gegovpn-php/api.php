<?php
// Mini App va admin panel uchun API: api.php?r=me, api.php?r=admin/stats ...
// Foydalanuvchi Telegram initData orqali tanib olinadi (parol kerak emas).
require_once __DIR__ . '/inc/bot.php';

function api_main(): void {
    $r = (string)($_GET['r'] ?? '');
    $tgu = verify_init_data((string)($_SERVER['HTTP_X_INIT_DATA'] ?? ''), (string)cfg('bot_token'));
    if (!$tgu) { json_out(401, ['error' => 'auth']); return; }
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 5000) { json_out(413, ['error' => 'big']); return; }
    $body = $raw !== '' ? json_decode($raw, true) : [];
    if (!is_array($body)) { json_out(400, ['error' => 'json']); return; }
    $c = core();
    try {
        if (strpos($r, 'admin/') === 0) {
            if (!is_admin($tgu['id'])) { json_out(403, ['error' => 'admin']); return; }
            api_admin(substr($r, 6), $body, $c); return;
        }
        $ref = preg_match('/^ref_(\d+)$/', $tgu['start'], $m) ? (int)$m[1] : null;
        $u = $c->ensureUser($tgu['id'], $tgu['username'], $ref, $tgu['first_name']);
        $id = (int)$u['id'];
        if ($u['blocked']) { json_out(403, ['error' => 'blocked', 'support' => cfg('support')]); return; }
        switch ($r) {
            case 'me': json_out(200, me_json($c, $u)); return;
            case 'trial':
                $res = $c->startTrial($id, client_ip());
                if ($res['ok']) ref_join_check($id);
                $res['ok'] ? json_out(200, me_json($c, $c->user($id))) : json_out(400, ['error' => $res['reason'] === 'device' ? 'trial_device' : 'trial_used']); return;
            case 'buy':
                $res = $c->purchase($id, (int)($body['months'] ?? 0), (int)($body['devices'] ?? 0));
                if (!$res['ok']) { json_out(402, ['error' => 'balance', 'need_rub' => $res['need'] / 100]); return; }
                if ($res['bonusTo']) { $ru = $c->user((int)$res['bonusTo']); tg('sendMessage', ['chat_id' => $res['bonusTo'], 'parse_mode' => 'HTML', 'text' => L::t(user_lang($ru ?: []), 'ref_bonus', L::money(Price::kop(Price::$referral)))]); }
                json_out(200, me_json($c, $c->user($id))); return;
            case 'topup':
                $meth = (string)($body['method'] ?? ''); $amount = (int)floor((float)($body['amount'] ?? 0));
                [$lo, $hi] = Bot::amtRange($meth);
                if ($amount < $lo || $amount > $hi) { json_out(400, ['error' => 'amount', 'min' => $lo, 'max' => $hi]); return; }
                if ($meth === 'stars') {
                    $r = tg('createInvoiceLink', ['title' => 'GegoVPN', 'description' => "$amount ⭐ → balans", 'payload' => "stars:$id:$amount", 'currency' => 'XTR', 'prices' => [['label' => 'GegoVPN', 'amount' => $amount]]]);
                    if (empty($r['ok'])) { json_out(502, ['error' => 'tg']); return; }
                    json_out(200, ['method' => 'stars', 'link' => $r['result'], 'stars' => $amount, 'rub' => (int)floor($amount * $c->starsRub())]); return;
                }
                if ($meth === 'humo') { $inv = $c->createHumoInvoice($id, $amount); json_out(200, ['method' => $meth, 'invoice' => (int)$inv['id'], 'card' => pay_cfg('humo_card'), 'owner' => pay_cfg('humo_owner'), 'amount' => (int)$inv['amount'], 'currency' => 'UZS']); return; }
                if ($meth === 'ru' && !cfg('ru_on')) { json_out(400, ['error' => 'method']); return; }
                if ($meth === 'uz' || $meth === 'ru') {
                    $inv = $c->createManualInvoice($id, $meth === 'ru' ? 'RUB' : 'UZS', $amount);
                    json_out(200, ['method' => $meth, 'invoice' => (int)$inv['id'], 'card' => pay_cfg($meth === 'ru' ? 'ru_card' : 'uz_card'), 'owner' => $meth === 'ru' ? pay_cfg('ru_owner') : '', 'amount' => $amount, 'currency' => $inv['currency']]); return;
                }
                json_out(400, ['error' => 'method']); return;
            case 'prefs':
                if (isset($body['lang']) && L::ok((string)$body['lang'])) $c->setLang($id, (string)$body['lang']);
                if (isset($body['cur']) && in_array($body['cur'], Core::CURRENCIES, true)) $c->setCur($id, (string)$body['cur']);
                json_out(200, ['ok' => true]); return;
            case 'invoice':
                $inv = $c->invoice((int)($body['id'] ?? 0));
                json_out(200, ['status' => ($inv && (int)$inv['user_id'] === $id) ? $inv['status'] : 'none']); return;
            case 'support':
                $text = trim((string)($body['text'] ?? ''));
                if ($text === '' || mb_strlen($text) > 2000) { json_out(400, ['error' => 'bad']); return; }
                if ((int)$c->get("sup_$id", 0) > time()) { json_out(429, ['error' => 'wait']); return; }
                $c->set("sup_$id", time() + 10);
                $c->addMessage($id, 'in', $text);
                $who = esc($u['first_name'] ?: 'Mijoz') . ($u['username'] ? ' @' . esc($u['username']) : '') . " · <code>$id</code>";
                foreach (cfg('admin_ids') as $a) tg('sendMessage', ['chat_id' => $a, 'parse_mode' => 'HTML', 'text' => "📩 <b>Yangi xabar</b> (ilova)\n$who\n\n" . esc($text), 'reply_markup' => kb()->btn('↩️ Javob berish', "rep:$id")->get()]);
                json_out(200, ['ok' => true]); return;
            case 'messages':
                json_out(200, array_map(function ($m) { return ['dir' => $m['dir'], 'text' => $m['text'], 'ts' => (int)$m['ts']]; }, $c->db->query('SELECT dir,text,ts FROM messages WHERE user_id=' . $id . ' ORDER BY id DESC LIMIT 30')->fetchAll())); return;
            case 'promo':
                $res = $c->redeemPromo($id, $body['code'] ?? '');
                if (!$res['ok']) { json_out(400, ['error' => $res['reason']]); return; }
                json_out(200, me_json($c, $c->user($id)) + ['added' => $res['kop'] / 100]); return;
        }
        json_out(404, ['error' => 'not_found']);
    } catch (InvalidArgumentException $e) { json_out(400, ['error' => 'bad']); }
    catch (Throwable $e) { error_log('api ' . $r . ': ' . $e->getMessage()); json_out(500, ['error' => 'server', 'detail' => is_admin($tgu['id']) ? $e->getMessage() : null]); }
}

// Mijozning IP manzili (sinov uchun). Faqat serverning o'zi ko'rgan manzil — sarlavhalarga ishonilmaydi.
function client_ip(): ?string { $ip = $_SERVER['REMOTE_ADDR'] ?? ''; return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : null; }

function me_json(Core $c, array $u): array {
    $rate = $c->rate(); $sub = $c->sub((int)$u['id']);
    $kind = function ($r) {
        foreach (['buy' => 'buy', 'promo' => 'promo', 'referral' => 'ref', 'refund' => 'refund', 'admin' => 'bonus'] as $p => $k) if (strpos($r, $p) === 0) return $k;
        return 'topup';
    };
    return [
        'id' => (int)$u['id'], 'name' => $u['first_name'] ?: ($u['username'] ?: ''),
        'ru_on' => (bool)cfg('ru_on'), 'balance_rub' => $u['balance'] / 100, 'balance_uzs' => (int)round($u['balance'] / 100 * $rate), 'rate' => $rate, 'stars_rub' => $c->starsRub(),
        'sub' => $sub ? ['expire' => (int)$sub['expire'], 'devices' => (int)$sub['devices'], 'active' => $sub['expire'] > $c->now()] : null,
        'keys' => array_map(function ($k) { return ['idx' => (int)$k['idx'], 'url' => $k['sub_url']]; }, $c->keys((int)$u['id'])),
        'trial_available' => !$u['trial_used'] && !$u['paid_once'],
        'ref_link' => 'https://t.me/' . cfg('bot_username') . '?start=ref_' . $u['id'],
        'is_admin' => is_admin($u['id']),
        'sale' => $c->sale(), 'topup_bonus' => $c->topupBonus(),
        'price_table' => array_map(function ($m) use ($c) { return array_map(function ($d) use ($c, $m) { return $c->price($m, $d); }, range(1, Price::MAX_DEVICES)); }, array_combine(Price::PLANS, Price::PLANS)),
        'prices' => ['monthly' => Price::$monthly, 'extra_device' => Price::$extra, 'max_devices' => Price::MAX_DEVICES, 'referral' => Price::$referral, 'ref_join' => Price::$refJoin, 'trial_days' => Price::$trialDays, 'trial_mb' => Price::$trialMb],
        'langs' => L::LANGS, 'curs' => Core::CURRENCIES, 'username' => $u['username'] ?? '', 'lang' => user_lang($u), 'cur' => in_array($u['cur'] ?? '', Core::CURRENCIES, true) ? $u['cur'] : 'RUB',
        'countries' => cfg('countries'), 'support' => cfg('support'), 'site' => cfg('site_url'), 'apk' => apk_url(), 'apk2' => apk_mirror_url(),
        'history' => array_map(function ($h) use ($kind) { return ['rub' => $h['delta'] / 100, 'ts' => (int)$h['ts'], 'kind' => $kind($h['reason'])]; }, $c->history((int)$u['id'])),
    ];
}

/** Server holati: VPN trafigi, eng ko'p ishlatganlar, baza, disk, xotira, taxminiy sig'im */
function server_info(Core $c): array {
    $mz = $c->mz; $sys = method_exists($mz, 'fetch') ? $mz->fetch('/api/system') : null;
    $top = []; $topRes = method_exists($mz, 'fetch') ? $mz->fetch('/api/users?sort=-used_traffic&limit=15') : null;
    foreach (($topRes['users'] ?? []) as $x) {
        $tid = preg_match('/^g(\d+)_/', (string)$x['username'], $m) ? (int)$m[1] : 0; $u = $tid ? $c->user($tid) : null;
        $top[] = ['id' => $tid, 'name' => $u ? ($u['username'] ? '@' . $u['username'] : $u['first_name']) : $x['username'], 'used' => (int)($x['used_traffic'] ?? 0),
            'limit' => (int)($x['data_limit'] ?? 0), 'status' => $x['status'] ?? '', 'online' => $x['online_at'] ?? null];
    }
    $mem = ['total' => 0, 'free' => 0];
    if (is_readable('/proc/meminfo')) { $t = (string)@file_get_contents('/proc/meminfo'); if (preg_match('/MemTotal:\s+(\d+)/', $t, $a)) $mem['total'] = (int)$a[1] * 1024; if (preg_match('/MemAvailable:\s+(\d+)/', $t, $a)) $mem['free'] = (int)$a[1] * 1024; }
    $dir = dirname(cfg('db_path')); $db = (int)@filesize(cfg('db_path')); $users = max(1, (int)$c->stats()['users']);
    $free = (int)@disk_free_space($dir); $perUser = max(4096, (int)($db / $users));
    $load = function_exists('sys_getloadavg') ? sys_getloadavg() : [0, 0, 0];
    return ['vpn' => $sys ? ['version' => $sys['version'] ?? '', 'users' => (int)($sys['total_user'] ?? 0), 'active' => (int)($sys['users_active'] ?? 0), 'online' => (int)($sys['online_users'] ?? 0),
            'in' => (int)($sys['incoming_bandwidth'] ?? 0), 'out' => (int)($sys['outgoing_bandwidth'] ?? 0), 'cpu' => (float)($sys['cpu_usage'] ?? 0), 'cores' => (int)($sys['cpu_cores'] ?? 0),
            'mem_used' => (int)($sys['mem_used'] ?? 0), 'mem_total' => (int)($sys['mem_total'] ?? 0)] : null,
        'top' => $top, 'db' => $db, 'disk_free' => $free, 'disk_total' => (int)@disk_total_space($dir), 'mem' => $mem, 'load' => array_map(function ($v) { return round($v, 2); }, $load),
        'users' => $users, 'per_user' => $perUser, 'room_users' => (int)($free / $perUser)];
}

function api_admin(string $op, array $b, Core $c): void {
    switch ($op) {
        case 'stats': $s = $c->stats(); foreach (['balance', 'income7', 'income30'] as $k) $s[$k] /= 100; $s['bc_last'] = json_decode((string)$c->get('bc_last', 'null'), true); if ($s['bc_last'] && !empty($s['bc_last']['id'])) $s['bc_last']['clicks'] = $c->bcClicks((int)$s['bc_last']['id']); $s['sale'] = $c->sale(); $s['topup_bonus'] = $c->topupBonus(); json_out(200, $s); return;
        case 'invoices':
            json_out(200, array_map(function ($i) use ($c) { return ['id' => (int)$i['id'], 'user_id' => (int)$i['user_id'], 'username' => $i['username'], 'amount' => (int)$i['amount'], 'currency' => $i['currency'], 'created' => (int)$i['created'],
                'near' => array_map(function ($n) { return ['id' => (int)$n['id'], 'amount' => (int)$n['amount'], 'at' => (int)$n['at']]; }, $c->nearIncomes($i))]; }, $c->pendingInvoices())); return;
        case 'invoice':
            if (!$c->invoice((int)($b['id'] ?? 0))) { json_out(404, ['error' => 'not_found']); return; }
            admin_decide((int)$b['id'], ($b['action'] ?? '') === 'ok', (int)($b['income'] ?? 0)) ? json_out(200, ['ok' => true]) : json_out(409, ['error' => 'done']); return;
        case 'proof':
            $inv = $c->invoice((int)($b['id'] ?? 0));
            if (!$inv || !$inv['proof']) { json_out(404, []); return; }
            $f = tg('getFile', ['file_id' => $inv['proof']]);
            if (empty($f['ok'])) { json_out(502, []); return; }
            $img = @file_get_contents((cfg('tg_api') ?: 'https://api.telegram.org') . '/file/bot' . cfg('bot_token') . '/' . $f['result']['file_path']);
            if ($img === false) { json_out(502, []); return; }
            header('Content-Type: image/jpeg'); header('Cache-Control: private, max-age=3600'); echo $img; return;
        case 'users':
            $t = $c->now(); $off = (int)($b['offset'] ?? 0);
            json_out(200, array_map(function ($u) use ($t) {
                return ['id' => (int)$u['id'], 'username' => $u['username'], 'name' => $u['first_name'], 'balance' => $u['balance'] / 100, 'paid' => (bool)$u['paid_once'], 'trial' => (bool)$u['trial_used'],
                    'blocked' => (bool)$u['blocked'], 'bot_blocked' => (bool)$u['bot_blocked'], 'seen' => (int)$u['last_seen'],
                    'created' => (int)$u['created'], 'lang' => $u['lang'], 'expire' => $u['expire'] ? (int)$u['expire'] : null, 'devices' => (int)$u['devices'], 'active' => $u['expire'] && $u['expire'] > $t];
            }, $c->findUsers($b['q'] ?? '', (int)($b['limit'] ?? 100), $off))); return;
        case 'credit':
            $id = (int)($b['id'] ?? 0); $r = (float)($b['rub'] ?? 0);
            if (!$c->user($id) || !$r || abs($r) > 100000) { json_out(400, ['error' => 'bad']); return; }
            $c->credit($id, Price::kop($r), 'admin panel');
            if ($r > 0) tg('sendMessage', ['chat_id' => $id, 'parse_mode' => 'HTML', 'text' => "🎁 Balansingizga <b>+$r ₽</b> qo'shildi."]);
            json_out(200, ['ok' => true, 'balance' => $c->user($id)['balance'] / 100]); return;
        case 'grant':
            $id = (int)($b['id'] ?? 0);
            if (!$c->user($id)) { json_out(404, ['error' => 'not_found']); return; }
            try { $r = admin_grant($id, (int)($b['days'] ?? 0), (int)($b['devices'] ?? 1), (int)($b['minutes'] ?? 0)); json_out(200, ['ok' => true, 'expire' => $r['expire'], 'keys' => count($r['keys'])]); }
            catch (InvalidArgumentException $e) { json_out(400, ['error' => 'bad']); }
            catch (Throwable $e) { error_log('grant: ' . $e->getMessage()); json_out(502, ['error' => 'server', 'detail' => $e->getMessage()]); }
            return;
        case 'vpn_off':     // oddiy VPN obunasini hozir tugatish
            $id = (int)($b['id'] ?? 0);
            try { $c->endSub($id) ? json_out(200, ['ok' => true]) : json_out(409, ['error' => 'inactive']); }
            catch (Throwable $e) { error_log('vpn_off: ' . $e->getMessage()); json_out(502, ['error' => 'server', 'detail' => $e->getMessage()]); }
            return;
        case 'game':
            $g = new Game($c); if (isset($b['price']) && !$g->setPrice((int)$b['price'])) { json_out(400, ['error' => 'bad']); return; }
            json_out(200, ['ready' => $g->ready(), 'linked' => (bool)$g->server(), 'price' => $g->price(), 'link' => 'https://t.me/' . cfg('bot_username') . '?start=game', 'users' => array_map(function ($p) use ($g, $c) {
                return ['id' => (int)$p['user_id'], 'username' => $p['username'], 'name' => $p['first_name'], 'expire' => (int)$p['expire'], 'off' => (bool)$p['off'], 'active' => $g->active($p), 'paid' => (bool)$p['paid'],
                    'online' => $p['seen'] && $c->now() - $p['seen'] < 180, 'seen' => (int)$p['seen']]; }, $g->all())]); return;
        case 'game_off': json_out((new Game($c))->setOff((int)($b['id'] ?? 0), !empty($b['off'])) ? 200 : 404, ['ok' => true]); return;
        case 'game_grant':
            try { $p = (new Game($c))->grant((int)($b['id'] ?? 0), (int)($b['days'] ?? 0)); json_out(200, ['ok' => true, 'expire' => (int)$p['expire']]);
                $l = user_lang($c->user((int)$p['user_id']) ?: []);
                tg('sendMessage', ['chat_id' => $p['user_id'], 'parse_mode' => 'HTML', 'text' => "🎮 GegoVPN\n\n" . L::t($l, 'g_act', dmyhm((int)$p['expire'])), 'reply_markup' => kb()->btn(L::t($l, 'g_b_key'), 'game:key')->get()]); }
            catch (Throwable $e) { json_out(400, ['error' => 'bad']); }
            return;
        case 'prices':
            if ($b) {
                $c->setPrices(array_intersect_key($b, $c->pricesRaw()));
                if (isset($b['stars_rub'])) $c->setStarsRub($b['stars_rub']);
                foreach (Core::CURRENCIES as $cur) if ($cur !== 'RUB' && isset($b['rate_' . $cur])) $c->setRateOf($cur, $b['rate_' . $cur]);
            }
            $rates = []; foreach (Core::CURRENCIES as $cur) if ($cur !== 'RUB') $rates[$cur] = $c->rateOf($cur);
            json_out(200, ['prices' => $c->pricesRaw(), 'stars_rub' => $c->starsRub(), 'rates' => $rates]); return;
        case 'rate':
            $v = (float)($b['rate'] ?? 0);
            if (!($v > 0 && $v < 10000)) { json_out(400, ['error' => 'bad']); return; }
            $c->setRate($v); json_out(200, ['ok' => true, 'rate' => $v]); return;
        case 'promos':
            json_out(200, array_map(function ($p) { return ['code' => $p['code'], 'rub' => $p['kop'] / 100, 'left' => (int)$p['uses_left'], 'used' => (int)$p['used']]; }, $c->promos())); return;
        case 'promo_add':
            $p = $c->createPromo($b['code'] ?? '', (float)($b['rub'] ?? 0), (int)($b['uses'] ?? 0));
            json_out(200, ['ok' => true, 'code' => $p['code']]); return;
        case 'promo_del': json_out(200, ['ok' => $c->deletePromo($b['code'] ?? '')]); return;
        case 'broadcast':
            $text = trim((string)($b['text'] ?? ''));
            if ($text === '' || mb_strlen($text) > 3500) { json_out(400, ['error' => 'bad']); return; }
            if ((int)$c->get('bc_until', 0) > time()) { json_out(409, ['error' => 'busy']); return; }
            $btnT = trim((string)($b['btn_text'] ?? '')); $btnU = trim((string)($b['btn_url'] ?? ''));
            if ($btnT !== '' && !preg_match('#^https?://#i', $btnU)) { json_out(400, ['error' => 'bad_url']); return; }
            $ids = $c->userIds(); $c->set('bc_until', time() + 30 + count($ids) / 20);
            $bid = time(); if ($btnT !== '') $c->set("bc_url_$bid", $btnU);
            json_out(200, ['ok' => true, 'count' => count($ids)]);
            finish_request();   // javob ketdi, endi fonda yuboramiz (~25 ta/soniya)
            $okN = 0; $blk = 0;
            foreach ($ids as $i) {
                $p = ['chat_id' => $i, 'text' => $text];
                if ($btnT !== '') $p['reply_markup'] = kb()->url(mb_substr($btnT, 0, 40), public_url() . "/c.php?b=$bid&u=$i")->get();
                $r2 = tg('sendMessage', $p);
                if (!empty($r2['ok'])) $okN++; elseif (($r2['error_code'] ?? 0) == 403) $blk++;
                usleep(40000);
            }
            $c->set('bc_last', json_encode(['id' => $bid, 'ts' => time(), 'ok' => $okN, 'fail' => count($ids) - $okN, 'blocked' => $blk, 'btn' => $btnT !== '']));
            $c->set('bc_until', 0); return;
        case 'block':
            $id = (int)($b['id'] ?? 0); if (is_admin($id)) { json_out(400, ['error' => 'admin']); return; }
            json_out($c->block($id, !empty($b['on'])) ? 200 : 404, ['ok' => true]); return;
        case 'send':
            admin_message((int)($b['id'] ?? 0), (string)($b['text'] ?? '')) ? json_out(200, ['ok' => true]) : json_out(400, ['error' => 'send']); return;
        case 'inbox':
            json_out(200, array_map(function ($m) { return ['id' => (int)$m['user_id'], 'username' => $m['username'], 'name' => $m['first_name'], 'text' => $m['text'], 'dir' => $m['dir'], 'ts' => (int)$m['ts'], 'unread' => (int)$m['unread']]; }, $c->inbox())); return;
        case 'thread':
            json_out(200, array_map(function ($m) { return ['dir' => $m['dir'], 'text' => $m['text'], 'ts' => (int)$m['ts']]; }, $c->thread((int)($b['id'] ?? 0)))); return;
        case 'settings':
            if (isset($b['sale_pct'])) $c->setSale((int)$b['sale_pct'], (int)($b['sale_days'] ?? 0));
            if (isset($b['topup_bonus'])) $c->setTopupBonus((int)$b['topup_bonus']);
            json_out(200, ['sale' => $c->sale(), 'topup_bonus' => $c->topupBonus(), 'rate' => $c->rate()]); return;
        case 'finance':
            $f = $c->finance(30); $k = function ($a) { return array_map(function ($v) { return $v / 100; }, $a); };
            json_out(200, ['days' => array_map($k, $f['days']), 'month' => $k($f['month']), 'all' => $k($f['all']),
                'expenses' => array_map(function ($e) { return ['id' => (int)$e['id'], 'rub' => $e['kop'] / 100, 'note' => $e['note'], 'ts' => (int)$e['ts']]; }, $c->expenses())]); return;
        case 'reset_request':
            $code = $c->resetRequest(); $n = 0;
            foreach (cfg('admin_ids') as $a) { $r = tg('sendMessage', ['chat_id' => $a, 'parse_mode' => 'HTML', 'text' => "🔐 <b>To'liq tozalash kodi:</b> <code>$code</code>\nAmal qiladi: 5 daqiqa. Siz so'ramagan bo'lsangiz — e'tibor bermang."]); if (!empty($r['ok'])) $n++; }
            json_out(200, ['ok' => $n > 0, 'sent' => $n]); return;
        case 'reset_do':
            $r = $c->resetConfirm((string)($b['code'] ?? ''), !empty($b['vpn']));
            json_out($r['ok'] ? 200 : 400, $r); return;
        case 'server': json_out(200, server_info($c)); return;
        case 'monthly': json_out(200, $c->monthly(6)); return;
        case 'cards':
            $keys = ['humo_card', 'humo_owner', 'uz_card', 'ru_card', 'ru_owner'];
            if ($b) {
                $o = [];
                foreach ($keys as $k) if (isset($b[$k])) $o[$k] = mb_substr(trim((string)$b[$k]), 0, 60);
                $c->set('cards', json_encode($o, JSON_UNESCAPED_UNICODE));
            }
            $r = []; foreach ($keys as $k) $r[$k] = pay_cfg($k);
            json_out(200, $r); return;
        case 'online':
            $res = $c->mz->fetch('/api/users?sort=-online_at&limit=100'); $now = time(); $list = [];
            foreach (($res['users'] ?? []) as $x) {
                $at = !empty($x['online_at']) ? strtotime($x['online_at'] . (preg_match('/(Z|[+-]\d\d:?\d\d)$/', $x['online_at']) ? '' : ' UTC')) : 0;
                if (!$at || $now - $at > 180) continue;
                $tid = preg_match('/^g(\d+)_/', (string)$x['username'], $m) ? (int)$m[1] : 0; $u = $tid ? $c->user($tid) : null;
                $list[] = ['id' => $tid, 'name' => $u ? ($u['username'] ? '@' . $u['username'] : $u['first_name']) : $x['username'], 'ago' => $now - $at, 'used' => (int)($x['used_traffic'] ?? 0)];
            }
            json_out(200, ['count' => count($list), 'users' => $list]); return;
        case 'expense_add': $c->addExpense((float)($b['rub'] ?? 0), (string)($b['note'] ?? '')); json_out(200, ['ok' => true]); return;
        case 'expense_del': json_out(200, ['ok' => $c->deleteExpense((int)($b['id'] ?? 0))]); return;
    }
    json_out(404, ['error' => 'not_found']);
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) api_main();
