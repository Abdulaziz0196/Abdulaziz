<?php
// Testlar: php tests/run.php   (hostingga yuklash shart emas)
require_once __DIR__ . '/../inc/bot.php';

$pass = 0; $fail = 0; $GLOBALS['PUBLIC_URL'] = 'https://gego.test';
function t(string $name, callable $fn) {
    global $pass, $fail;
    try { $fn(); $pass++; echo "✓ $name\n"; }
    catch (Throwable $e) { $fail++; $l = $e->getTrace()[0]['line'] ?? $e->getLine(); echo "✗ $name\n   " . $e->getMessage() . ' @qator ' . $l . "\n"; }
}
function eq($a, $b, string $m = '') { if ($a != $b) throw new Exception("$m: kutilgan " . var_export($b, true) . ', keldi ' . var_export($a, true)); }
function ok($v, string $m = 'shart bajarilmadi') { if (!$v) throw new Exception($m); }

final class FakeMz { public $users = []; public $down = false;
    function upsert($n, $e) { if ($this->down) throw new RuntimeException('down'); $this->users[$n] = $e; return "https://sub.test/$n"; }
    function remove($n) { unset($this->users[$n]); } }
function mk(&$t = null, &$mz = null): Core { $t = 1700000000; $mz = new FakeMz(); return new Core(gego_db(':memory:'), $mz, 150, function () use (&$t) { return $t; }); }

t('narxlar', function () {
    eq(Price::rub(1, 1), 99); eq(Price::rub(2, 1), 166); eq(Price::rub(3, 1), 225); eq(Price::rub(1, 2), 149); eq(Price::rub(3, 3), 525);
    $thr = false; try { Price::rub(5, 1); } catch (InvalidArgumentException $e) { $thr = true; } ok($thr, '5 oy rad etilishi kerak');
});
t('3 kun sinov bir marta', function () {
    $c = mk($t); $c->ensureUser(1, 'a');
    $r = $c->startTrial(1); ok($r['ok']); eq($r['sub']['expire'] - $t, 3 * DAY); eq($r['keys'][0]['sub_url'], 'https://sub.test/g1_1');
    eq($c->startTrial(1)['ok'], false);
});
t('sotib olish, uzaytirish, qurilma kamaytirish', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a');
    eq($c->purchase(1, 1, 1)['reason'], 'balance');
    $c->credit(1, Price::kop(800), 't');
    $a = $c->purchase(1, 1, 2); ok($a['ok']); eq($c->user(1)['balance'], Price::kop(651)); eq(count($mz->users), 2);
    $b = $c->purchase(1, 2, 2); eq($b['expire'] - $a['expire'], 60 * DAY);
    $c->purchase(1, 1, 1); eq(count($c->keys(1)), 1); eq(count($mz->users), 1);
});
t('referal 10 ₽ faqat birinchi xaridda', function () {
    $c = mk(); $c->ensureUser(10, 'i'); $c->ensureUser(11, 'f', 10); $c->ensureUser(12, 's', 12);
    eq($c->user(12)['ref_by'], null); $c->credit(11, Price::kop(1000), 't');
    eq($c->purchase(11, 1, 1)['bonusTo'], 10); eq($c->purchase(11, 1, 1)['bonusTo'], null); eq($c->user(10)['balance'], 1000);
});
t('Marzban xatosida pul qaytadi', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a'); $c->credit(1, 20000, 't'); $mz->down = true;
    $thr = false; try { $c->purchase(1, 1, 1); } catch (RuntimeException $e) { $thr = true; }
    ok($thr); eq($c->user(1)['balance'], 20000); eq($c->user(1)['paid_once'], 0);
});
t('Humo: noyob summa, bir marta, muddat', function () {
    $c = mk($t); $c->ensureUser(1, 'a'); $c->ensureUser(2, 'b');
    $i1 = $c->createHumoInvoice(1, 30000); $i2 = $c->createHumoInvoice(2, 30000);
    ok($i1['amount'] != $i2['amount']); ok($i1['amount'] > 30000 && $i1['amount'] < 30100);
    eq($c->matchHumo((int)$i1['amount'])['inv']['user_id'], 1); eq($c->user(1)['balance'], (int)floor($i1['amount'] * 100 / 150));
    eq($c->matchHumo((int)$i1['amount']), null); $t += 31 * 60; eq($c->matchHumo((int)$i2['amount']), null);
});
t("qo'lda to'lov va rad etish", function () {
    $c = mk(); $c->ensureUser(1, 'a');
    $c->settle((int)$c->createManualInvoice(1, 'RUB', 300)['id'], 'manual'); eq($c->user(1)['balance'], 30000);
    $c->settle((int)$c->createManualInvoice(1, 'UZS', 15000)['id'], 'manual'); eq($c->user(1)['balance'], 40000);
    $x = $c->createManualInvoice(1, 'UZS', 99999); ok($c->reject((int)$x['id'])); eq($c->settle((int)$x['id']), null);
});
t('promokod', function () {
    $c = mk(); $c->ensureUser(1, 'a'); $c->ensureUser(2, 'b');
    $c->createPromo('gego50', 50, 1);
    eq($c->redeemPromo(1, 'GEGO50'), ['ok' => true, 'kop' => 5000]); eq($c->redeemPromo(2, 'gego50')['reason'], 'empty');
    $c->createPromo('GEGO50', 50, 5); eq($c->redeemPromo(1, 'gego50')['reason'], 'used'); ok($c->redeemPromo(2, 'gego50')['ok']);
    eq($c->redeemPromo(2, 'yoq')['reason'], 'none'); eq($c->promos()[0]['used'], 2); eq($c->history(1)[0]['reason'], 'promo GEGO50');
});
t('eslatma bir marta', function () {
    $c = mk($t); $c->ensureUser(1, 'a'); $c->startTrial(1);
    eq(count($c->dueReminders()), 0); $t += 2 * DAY + 3600; eq(count($c->dueReminders()), 1); eq(count($c->dueReminders()), 0);
});
t('initData imzosi', function () {
    $tok = '123:ABC';
    $sign = function ($user, $tok, $age = 0) { $p = ['auth_date' => (string)(time() - $age), 'user' => json_encode($user)]; ksort($p);
        $chk = implode("\n", array_map(function ($k, $v) { return "$k=$v"; }, array_keys($p), $p));
        $p['hash'] = hash_hmac('sha256', $chk, hash_hmac('sha256', $tok, 'WebAppData', true)); return http_build_query($p); };
    eq(verify_init_data($sign(['id' => 5, 'username' => 'x'], $tok), $tok)['id'], 5);
    eq(verify_init_data($sign(['id' => 5], 'boshqa:token'), $tok), null);
    eq(verify_init_data(str_replace('%22id%22%3A5', '%22id%22%3A6', $sign(['id' => 5], $tok)), $tok), null);
    eq(verify_init_data($sign(['id' => 5], $tok, 90000), $tok), null);
});
t('bot oqimi: start → banner, menyu, promokod, sinov, humo, xarid, referal', function () {
    $calls = [];
    $GLOBALS['TG_HOOK'] = function ($m, $p) use (&$calls) { $calls[] = [$m, $p];
        if ($m === 'sendPhoto') return ['ok' => true, 'result' => ['message_id' => 1, 'photo' => [['file_id' => 'BANNER']]]];
        return ['ok' => true, 'result' => ['message_id' => 1]]; };
    $c = mk($t); $bot = new Bot($c); $from = ['id' => 5, 'first_name' => 'Ali', 'username' => 'ali'];
    $last = function () use (&$calls) { for ($i = count($calls) - 1; $i >= 0; $i--) { $p = $calls[$i][1]; if ($calls[$i][0] !== "answerCallbackQuery" && (isset($p["text"]) || isset($p["caption"]))) return $p['text'] ?? $p['caption']; } };
    $msg = function ($text) use ($from) { return ['message' => ['message_id' => 9, 'chat' => ['id' => 5, 'type' => 'private'], 'from' => $from, 'text' => $text]]; };
    $cb = function ($d, $photo = false) use ($from) { return ['callback_query' => ['id' => 'q', 'from' => $from, 'data' => $d, 'message' => ['message_id' => 1, 'chat' => ['id' => 5]] + ($photo ? ['photo' => [['file_id' => 'B']]] : [])]]; };
    $c->ensureUser(7, 'inviter');
    $bot->handle($msg('/start ref_7'));
    eq($c->user(5)['ref_by'], 7); eq(end($calls)[0], 'sendPhoto'); ok(end($calls)[1]['photo'] instanceof CURLFile, 'birinchi marta fayl');
    ok(strpos($last(), 'Salom, <b>Ali</b>') !== false, 'salom'); eq($c->get('banner_file_id'), 'BANNER');
    $bot->handle($msg('/start')); eq(end($calls)[1]['photo'], 'BANNER');
    $kb = json_encode(end($calls)[1]['reply_markup']); ok(strpos($kb, 'web_app') !== false, 'web app tugmasi');
    $bot->handle($cb('guide', true)); eq($calls[count($calls) - 2][0], 'editMessageCaption'); ok(strpos($last(), 'Qanday ulanadi') !== false);
    $c->createPromo('SALOM', 5, 10);
    $bot->handle($cb('promo')); $bot->handle($msg('salom')); ok(strpos($last(), '+5 ₽') !== false, 'promo');
    $bot->handle($msg('/promo SALOM')); ok(strpos($last(), 'ishlatgansiz') !== false);
    $c->credit(5, -500, 't');
    $bot->handle($cb('trial')); ok(strpos($last(), 'sinov yoqildi') !== false); ok(strpos($last(), 'sub.test/g5_1') !== false);
    $bot->handle($cb('trial')); ok(strpos($last(), 'faqat yangi') !== false);
    $bot->handle($cb('buy:c:1:1')); ok(strpos($last(), 'Yetmaydi') !== false);
    $bot->handle($cb('ta:humo:30000')); $inv = $c->db->query('SELECT * FROM invoices')->fetch(); $c->matchHumo((int)$inv['amount']);
    $bot->handle($cb('buy:ok:1:1'));
    ok(array_filter($calls, function ($x) { return strpos($x[1]['text'] ?? '', "To'lov qabul qilindi") !== false; }), 'xarid');
    ok(array_filter($calls, function ($x) { return ($x[1]['chat_id'] ?? 0) === 7 && strpos($x[1]['text'] ?? '', '+10 ₽') !== false; }), 'referal xabari');
    eq($c->user(7)['balance'], 1000);
    $bot->handle($msg('/rate 160')); eq($c->rate(), 150.0);       // admin emas
    $bot->handle(['message' => ['message_id' => 3, 'chat' => ['id' => 5, 'type' => 'private'], 'from' => $from, 'photo' => [['file_id' => 'P']]]]);
    ok(strpos($last(), "kutilayotgan to'lov yo'q") !== false);
    $GLOBALS['TG_HOOK'] = null;
});

t('chegirma, bonus, blok, xabarlar, kirim-chiqim', function () {
    $c = mk($t); $c->ensureUser(1, 'a');
    eq($c->price(1, 1), 99); $c->setSale(20, 2); eq($c->sale()['pct'], 20); eq($c->price(1, 1), 79); eq($c->price(3, 1), 180);
    $c->credit(1, 7900, 't'); $r = $c->purchase(1, 1, 1); ok($r['ok'], 'chegirmali xarid'); eq($c->user(1)['balance'], 0);
    $t += 3 * DAY; eq($c->sale()['pct'], 0, 'muddati tugadi'); eq($c->price(1, 1), 99);
    $c->setTopupBonus(10); $inv = $c->createManualInvoice(1, 'RUB', 100); $c->attachProof((int)$inv['id'], 'f');
    $r = $c->settle((int)$inv['id'], 'manual'); eq($r['bonus'], 1000); eq($c->user(1)['balance'], 11000);
    $c->ensureUser(2, 'b'); ok($c->block(2, true)); eq($c->userIds(), [1]); $c->markBotBlocked(1); eq($c->userIds(), []);
    $c->ensureUser(1); eq($c->userIds(), [1], 'qaytib kelsa bot_blocked=0');
    $c->addMessage(1, 'in', 'salom'); $c->addMessage(1, 'in', 'yordam'); eq($c->unread(), 2); eq($c->inbox()[0]['unread'], 2);
    eq(count($c->thread(1)), 2); eq($c->unread(), 0); $c->addMessage(1, 'out', 'javob'); eq($c->inbox()[0]['dir'], 'out');
    $c->addExpense(500, 'Server'); $f = $c->finance(30); eq($f['month']['out'], 50000); eq($f['all']['in'], 10000); eq(count($f['days']), 30);
    eq(array_sum(array_column($f['days'], 'in')), 10000);
    $id = (int)$c->expenses()[0]['id']; ok($c->deleteExpense($id)); eq($c->finance()['all']['out'], 0);
    $s = $c->stats(); eq($s['blocked'], 1);
});
t('bot: blok, adminga yozish va javob', function () {
    $calls = [];
    $GLOBALS['TG_HOOK'] = function ($m, $p) use (&$calls) { $calls[] = [$m, $p];
        if (($p['chat_id'] ?? 0) === 99) return ['ok' => false, 'error_code' => 403, 'description' => 'Forbidden: bot was blocked by the user'];
        return ['ok' => true, 'result' => ['message_id' => 1]]; };
    $c = mk($t); $GLOBALS['CORE'] = $c; $bot = new Bot($c); $adm = cfg('admin_ids')[0];
    $msg = function ($id, $text) { return ['message' => ['message_id' => 9, 'chat' => ['id' => $id, 'type' => 'private'], 'from' => ['id' => $id, 'first_name' => 'U' . $id], 'text' => $text]]; };
    $bot->handle($msg(5, '/help')); eq($c->user(5)['state'], 'support');
    $bot->handle($msg(5, 'Ulanmayapti')); eq($c->unread(), 1);
    $toAdm = array_values(array_filter($calls, function ($x) { return ($x[1]['chat_id'] ?? 0) === cfg('admin_ids')[0]; }));
    ok($toAdm && strpos($toAdm[0][1]['text'], 'Ulanmayapti') !== false, 'adminga keldi');
    ok(strpos(json_encode($toAdm[0][1]['reply_markup']), 'rep:5') !== false, 'javob tugmasi');
    $bot->handle(['callback_query' => ['id' => 'q', 'from' => ['id' => $adm], 'data' => 'rep:5', 'message' => ['message_id' => 1, 'chat' => ['id' => $adm]]]]);
    eq($c->user($adm)['state'], 'reply:5');
    $calls = []; $bot->handle($msg($adm, 'Ilovani yangilang'));
    ok(array_filter($calls, function ($x) { return ($x[1]['chat_id'] ?? 0) === 5 && strpos($x[1]['text'] ?? '', 'Ilovani yangilang') !== false; }), 'mijozga javob');
    $th = $c->thread(5); eq($th[count($th) - 1]['dir'], 'out');
    $c->ensureUser(99); ok(!admin_message(99, 'x'), 'bloklagan'); eq($c->user(99)['bot_blocked'], 1);
    $c->block(5, true); $calls = []; $bot->handle($msg(5, '/start')); ok(strpos($calls[0][1]['text'], 'bloklangansiz') !== false);
    $GLOBALS['TG_HOOK'] = null; unset($GLOBALS['CORE']);
});
echo "\n$pass ta o'tdi, $fail ta xato\n";
exit($fail ? 1 : 0);
