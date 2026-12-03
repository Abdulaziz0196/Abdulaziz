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
        switch ($r) {
            case 'me': json_out(200, me_json($c, $u)); return;
            case 'trial':
                $res = $c->startTrial($id);
                $res['ok'] ? json_out(200, me_json($c, $c->user($id))) : json_out(400, ['error' => 'trial_used']); return;
            case 'buy':
                $res = $c->purchase($id, (int)($body['months'] ?? 0), (int)($body['devices'] ?? 0));
                if (!$res['ok']) { json_out(402, ['error' => 'balance', 'need_rub' => $res['need'] / 100]); return; }
                if ($res['bonusTo']) tg('sendMessage', ['chat_id' => $res['bonusTo'], 'parse_mode' => 'HTML', 'text' => "🎉 Do'stingiz birinchi xaridni qildi! Balansingizga <b>+" . Price::REFERRAL_BONUS . " ₽</b> qo'shildi."]);
                json_out(200, me_json($c, $c->user($id))); return;
            case 'topup':
                $meth = (string)($body['method'] ?? ''); $amount = (int)floor((float)($body['amount'] ?? 0));
                if (!($amount >= 1000 || ($meth === 'ru' && $amount >= 10)) || $amount > 5000000) { json_out(400, ['error' => 'amount']); return; }
                if ($meth === 'humo') { $inv = $c->createHumoInvoice($id, $amount); json_out(200, ['method' => $meth, 'invoice' => (int)$inv['id'], 'card' => cfg('humo_card'), 'owner' => cfg('humo_owner'), 'amount' => (int)$inv['amount'], 'currency' => 'UZS']); return; }
                if ($meth === 'uz' || $meth === 'ru') {
                    $inv = $c->createManualInvoice($id, $meth === 'ru' ? 'RUB' : 'UZS', $amount);
                    json_out(200, ['method' => $meth, 'invoice' => (int)$inv['id'], 'card' => cfg($meth === 'ru' ? 'ru_card' : 'uz_card'), 'owner' => $meth === 'ru' ? cfg('ru_owner') : '', 'amount' => $amount, 'currency' => $inv['currency']]); return;
                }
                json_out(400, ['error' => 'method']); return;
            case 'invoice':
                $inv = $c->invoice((int)($body['id'] ?? 0));
                json_out(200, ['status' => ($inv && (int)$inv['user_id'] === $id) ? $inv['status'] : 'none']); return;
            case 'promo':
                $res = $c->redeemPromo($id, $body['code'] ?? '');
                if (!$res['ok']) { json_out(400, ['error' => $res['reason']]); return; }
                json_out(200, me_json($c, $c->user($id)) + ['added' => $res['kop'] / 100]); return;
        }
        json_out(404, ['error' => 'not_found']);
    } catch (InvalidArgumentException $e) { json_out(400, ['error' => 'bad']); }
    catch (Throwable $e) { error_log('api ' . $r . ': ' . $e->getMessage()); json_out(500, ['error' => 'server']); }
}

function me_json(Core $c, array $u): array {
    $rate = $c->rate(); $sub = $c->sub((int)$u['id']);
    $kind = function ($r) {
        foreach (['buy' => 'buy', 'promo' => 'promo', 'referral' => 'ref', 'refund' => 'refund', 'admin' => 'bonus'] as $p => $k) if (strpos($r, $p) === 0) return $k;
        return 'topup';
    };
    return [
        'id' => (int)$u['id'], 'name' => $u['first_name'] ?: ($u['username'] ?: ''),
        'balance_rub' => $u['balance'] / 100, 'balance_uzs' => (int)round($u['balance'] / 100 * $rate), 'rate' => $rate,
        'sub' => $sub ? ['expire' => (int)$sub['expire'], 'devices' => (int)$sub['devices'], 'active' => $sub['expire'] > $c->now()] : null,
        'keys' => array_map(function ($k) { return ['idx' => (int)$k['idx'], 'url' => $k['sub_url']]; }, $c->keys((int)$u['id'])),
        'trial_available' => !$u['trial_used'] && !$u['paid_once'],
        'ref_link' => 'https://t.me/' . cfg('bot_username') . '?start=ref_' . $u['id'],
        'prices' => ['monthly' => Price::MONTHLY, 'extra_device' => Price::EXTRA_DEVICE, 'max_devices' => Price::MAX_DEVICES, 'referral' => Price::REFERRAL_BONUS, 'trial_days' => Price::TRIAL_DAYS],
        'countries' => cfg('countries'), 'support' => cfg('support'), 'site' => cfg('site_url'),
        'history' => array_map(function ($h) use ($kind) { return ['rub' => $h['delta'] / 100, 'ts' => (int)$h['ts'], 'kind' => $kind($h['reason'])]; }, $c->history((int)$u['id'])),
    ];
}

function api_admin(string $op, array $b, Core $c): void {
    switch ($op) {
        case 'stats': $s = $c->stats(); foreach (['balance', 'income7', 'income30'] as $k) $s[$k] /= 100; json_out(200, $s); return;
        case 'invoices':
            json_out(200, array_map(function ($i) { return ['id' => (int)$i['id'], 'user_id' => (int)$i['user_id'], 'username' => $i['username'], 'amount' => (int)$i['amount'], 'currency' => $i['currency'], 'created' => (int)$i['created']]; }, $c->pendingInvoices())); return;
        case 'invoice':
            if (!$c->invoice((int)($b['id'] ?? 0))) { json_out(404, ['error' => 'not_found']); return; }
            admin_decide((int)$b['id'], ($b['action'] ?? '') === 'ok') ? json_out(200, ['ok' => true]) : json_out(409, ['error' => 'done']); return;
        case 'proof':
            $inv = $c->invoice((int)($b['id'] ?? 0));
            if (!$inv || !$inv['proof']) { json_out(404, []); return; }
            $f = tg('getFile', ['file_id' => $inv['proof']]);
            if (empty($f['ok'])) { json_out(502, []); return; }
            $img = @file_get_contents((cfg('tg_api') ?: 'https://api.telegram.org') . '/file/bot' . cfg('bot_token') . '/' . $f['result']['file_path']);
            if ($img === false) { json_out(502, []); return; }
            header('Content-Type: image/jpeg'); header('Cache-Control: private, max-age=3600'); echo $img; return;
        case 'users':
            $t = $c->now();
            json_out(200, array_map(function ($u) use ($t) {
                return ['id' => (int)$u['id'], 'username' => $u['username'], 'name' => $u['first_name'], 'balance' => $u['balance'] / 100, 'paid' => (bool)$u['paid_once'], 'trial' => (bool)$u['trial_used'],
                    'created' => (int)$u['created'], 'expire' => $u['expire'] ? (int)$u['expire'] : null, 'devices' => (int)$u['devices'], 'active' => $u['expire'] && $u['expire'] > $t];
            }, $c->findUsers($b['q'] ?? ''))); return;
        case 'credit':
            $id = (int)($b['id'] ?? 0); $r = (float)($b['rub'] ?? 0);
            if (!$c->user($id) || !$r || abs($r) > 100000) { json_out(400, ['error' => 'bad']); return; }
            $c->credit($id, Price::kop($r), 'admin panel');
            if ($r > 0) tg('sendMessage', ['chat_id' => $id, 'parse_mode' => 'HTML', 'text' => "🎁 Balansingizga <b>+$r ₽</b> qo'shildi."]);
            json_out(200, ['ok' => true, 'balance' => $c->user($id)['balance'] / 100]); return;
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
            $ids = $c->userIds(); $c->set('bc_until', time() + 30 + count($ids) / 20);
            json_out(200, ['ok' => true, 'count' => count($ids)]);
            finish_request();   // javob ketdi, endi fonda yuboramiz (~25 ta/soniya)
            foreach ($ids as $i) { tg('sendMessage', ['chat_id' => $i, 'text' => $text]); usleep(40000); }
            $c->set('bc_until', 0); return;
    }
    json_out(404, ['error' => 'not_found']);
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) api_main();
