<?php
// Testlar: php tests/run.php   (hostingga yuklash shart emas)
require_once __DIR__ . '/../inc/bot.php';
require_once __DIR__ . '/../inc/ijaragaol.php';

$pass = 0; $fail = 0; $GLOBALS['PUBLIC_URL'] = 'https://gego.test';
function t(string $name, callable $fn) {
    global $pass, $fail;
    try { $fn(); $pass++; echo "✓ $name\n"; }
    catch (Throwable $e) { $fail++; $l = $e->getTrace()[0]['line'] ?? $e->getLine(); echo "✗ $name\n   " . $e->getMessage() . ' @qator ' . $l . "\n"; }
}
function eq($a, $b, string $m = '') { if ($a != $b) throw new Exception("$m: kutilgan " . var_export($b, true) . ', keldi ' . var_export($a, true)); }
function ok($v, string $m = 'shart bajarilmadi') { if (!$v) throw new Exception($m); }

final class FakeMz { public $users = []; public $limits = []; public $down = false;
    function upsert($n, $e, $limit = 0) { if ($this->down) throw new RuntimeException('down'); $this->users[$n] = $e; $this->limits[$n] = $limit; return "https://sub.test/$n"; }
    function remove($n) { unset($this->users[$n]); } }
function mk(&$t = null, &$mz = null): Core { $t = 1700000000; $mz = new FakeMz(); return new Core(gego_db(':memory:'), $mz, 150, function () use (&$t) { return $t; }); }

t('narxlar', function () {
    eq(Price::rub(1, 1), 99); eq(Price::rub(2, 1), 166); eq(Price::rub(3, 1), 225); eq(Price::rub(1, 2), 149); eq(Price::rub(3, 3), 525);
    $thr = false; try { Price::rub(5, 1); } catch (InvalidArgumentException $e) { $thr = true; } ok($thr, '5 oy rad etilishi kerak');
});
t('1 kunlik 500 MB sinov bir marta, paketli (limitsiz) xarid', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a');
    $r = $c->startTrial(1); ok($r['ok']); eq($r['sub']['expire'] - $t, DAY); eq($r['keys'][0]['sub_url'], 'https://sub.test/g1_1');
    eq($mz->limits['g1_1'], 500 * 1048576, 'sinov 500 MB bilan cheklangan');
    eq($c->startTrial(1)['ok'], false);
    $c->credit(1, 20000, 't'); $c->purchase(1, 1, 1); eq($mz->limits['g1_1'], 0, 'pullik — limitsiz');
});
t('sinov: bitta IP dan 30 kunda 2 tadan ortiq emas', function () {
    $c = mk($t); foreach ([1, 2, 3] as $i) $c->ensureUser($i, 'u' . $i);
    ok($c->startTrial(1, '1.2.3.4')['ok']); ok($c->startTrial(2, '1.2.3.4')['ok']);
    eq($c->startTrial(3, '1.2.3.4')['reason'], 'device'); ok($c->startTrial(3, '5.6.7.8')['ok'], 'boshqa IP');
    $t += 31 * DAY; $c->ensureUser(4, 'x'); ok($c->startTrial(4, '1.2.3.4')['ok'], '30 kundan keyin');
});
t('admin kalit beradi: muddatga qo\'shiladi, limitsiz', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a');
    $r = $c->grant(1, 30, 2); eq($r['expire'] - $t, 30 * DAY); eq(count($r['keys']), 2); eq($mz->limits['g1_2'], 0);
    $r = $c->grant(1, 10, 2); eq($r['expire'] - $t, 40 * DAY);
    $c2 = null; $r = $c->grant(1, 0, 1, 5); eq($r['expire'] - $t, 40 * DAY + 300, 'daqiqa test');
    $thr = false; try { $c->grant(1, 0, 1); } catch (InvalidArgumentException $e) { $thr = true; } ok($thr);
});
t('narxlarni admin o\'zgartiradi; xato qiymat standartni buzmaydi', function () {
    $c = mk(); eq($c->price(1, 1), 99);
    $c->setPrices(['m1' => 129, 'extra' => 60, 'trial_days' => 2, 'trial_mb' => 300]);
    eq($c->price(1, 1), 129); eq($c->price(1, 2), 189); eq(Price::$trialDays, 2);
    $c->setPrices(['m1' => -5, 'm2' => 'abc']); eq($c->price(1, 1), 129, 'xato qiymat e\'tiborsiz');
    $c2 = new Core($c->db, new FakeMz()); eq($c2->price(1, 1), 129, 'bazadan yuklanadi');
    Price::reset(); $c->set('prices', ''); $c->loadPrices(); eq($c->price(1, 1), 99);
});
t('Stars: balansga tushadi, ikki marta hisoblanmaydi, kurs', function () {
    $c = mk(); $c->ensureUser(1, 'a');
    eq($c->creditStars(1, 100, 'ch1')['kop'], 10000); eq($c->creditStars(1, 100, 'ch1'), null); eq($c->user(1)['balance'], 10000);
    $c->setStarsRub(1.5); eq($c->creditStars(1, 100, 'ch2')['kop'], 15000);
    ok($c->stats()['balance'] > 0); eq($c->finance(30)['all']['in'], 25000, 'kirimga kiradi');
});
t('valyuta kurslari va til', function () {
    $c = mk(); eq($c->rateOf('RUB'), 1.0); eq($c->rateOf('UZS'), 150.0); $c->setRateOf('KZT', 6); eq($c->rateOf('KZT'), 6.0);
    eq(L::money(9900, 'UZS', 150), '14 850 so\'m'); eq(L::money(9900, 'KZT', 6), '594 ₸'); eq(L::money(9900), '99 ₽');
    eq(L::t('ru', 'rk_menu'), '🏠 Главная'); eq(L::t('tg', 'b_admin'), '🛠 Админ-панель', 'tg → ru zanjiri'); eq(L::t('xx', 'rk_menu'), '🏠 Bosh sahifa');
    foreach (array_keys(L::table()) as $k) { ok(isset(L::table()[$k]['uz']) || isset(L::table()[$k]['en']), "$k: uz/en yo'q"); }
    // har bir sprintf shabloni uz/ru/en da bir xil o'rinbosarlar soniga ega
    foreach (L::table() as $k => $v) { $n = null; foreach ($v as $l => $tx) { $c2 = preg_match_all('/%(?!%)[sd]/', $tx); if ($n === null) $n = $c2; eq($c2, $n, "$k/$l o'rinbosarlar soni"); } }
});
t('sotib olish, uzaytirish, qurilma kamaytirish', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a');
    eq($c->purchase(1, 1, 1)['reason'], 'balance');
    $c->credit(1, Price::kop(800), 't');
    $a = $c->purchase(1, 1, 2); ok($a['ok']); eq($c->user(1)['balance'], Price::kop(651)); eq(count($mz->users), 2);
    $b = $c->purchase(1, 2, 2); eq($b['expire'] - $a['expire'], 60 * DAY);
    $c->purchase(1, 1, 1); eq(count($c->keys(1)), 1); eq(count($mz->users), 1);
    $c->shortFn = function () { return 'https://x.ru/gego'; };
    $k = $c->keys(1)[0]; ok(preg_match('#^https://x\.ru/gego/s\\.php\\?[A-Za-z0-9]{7}$#', $k['sub_url']) === 1, 'qisqa havola');
    eq($c->keys(1)[0]['sub_url'], $k['sub_url'], 'kod barqaror'); eq($c->keyByCode(substr($k['sub_url'], -7)), $k['real_url']); eq($c->keyByCode('zzzzzzz'), null);
});
t('referal 30 ₽ faqat birinchi xaridda', function () {
    $c = mk(); $c->ensureUser(10, 'i'); $c->ensureUser(11, 'f', 10); $c->ensureUser(12, 's', 12);
    eq($c->user(12)['ref_by'], null); $c->credit(11, Price::kop(1000), 't');
    eq($c->purchase(11, 1, 1)['bonusTo'], 10); eq($c->purchase(11, 1, 1)['bonusTo'], null); eq($c->user(10)['balance'], 3000);
});
t('referal: do\'st qo\'shilganda +5 ₽ (bir marta, 50 tagacha)', function () {
    $c = mk(); $c->ensureUser(10, 'i'); $c->ensureUser(11, 'f', 10);
    eq($c->refJoinPay(11), 10); eq($c->user(10)['balance'], 500); eq($c->refJoinPay(11), null, 'ikkinchi marta yo\'q'); eq($c->user(10)['balance'], 500);
    $c->ensureUser(12, 'g'); eq($c->refJoinPay(12), null, 'taklifsiz');
    for ($i = 100; $i < 160; $i++) { $c->ensureUser($i, 'u' . $i, 10); $c->refJoinPay($i); }
    eq($c->user(10)['balance'], 500 + 49 * 500, 'jami 50 ta bilan cheklangan');
});
t('Marzban xatosida pul qaytadi', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a'); $c->credit(1, 20000, 't'); $mz->down = true;
    $thr = false; try { $c->purchase(1, 1, 1); } catch (RuntimeException $e) { $thr = true; }
    ok($thr); eq($c->user(1)['balance'], 20000); eq($c->user(1)['paid_once'], 0);
});
t('Humo: noyob summa, bir marta, muddat', function () {
    $c = mk($t); $c->ensureUser(1, 'a'); $c->ensureUser(2, 'b');
    $i1 = $c->createHumoInvoice(1, 30000); $i2 = $c->createHumoInvoice(2, 30000);
    eq($i1['amount'], 30000, 'aniq summa'); ok($i2['amount'] > 30000 && $i2['amount'] < 30100, 'band bo\'lsa +1..99');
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
    $c = mk($t); $c->ensureUser(1, 'a'); $c->setPrices(['trial_days' => 3]); $c->startTrial(1);
    eq(count($c->dueReminders()), 0); $t += 2 * DAY + 3600; eq(count($c->dueReminders()), 1); eq(count($c->dueReminders()), 0);
});
t('bepul kun: faqat tugagach, eslatma, bosish soni', function () {
    $c = mk($t); $c->ensureUser(1, 'a'); $c->setPrices(['trial_days' => 1]);
    ok(!$c->freeAvailable(1), 'sinovsiz mumkin emas'); $c->startTrial(1);
    ok(!$c->freeAvailable(1), 'faol obunada mumkin emas'); eq($c->claimFree(1)['ok'], false);
    $t += 2 * DAY; ok($c->freeAvailable(1)); ok($c->claimFree(1)['ok']); ok(!$c->freeAvailable(1));
    eq(count($c->dueReminders()), 0, 'bepul kunga eski eslatma yuborilmaydi');
    $t += DAY + 60; eq(count($c->freeEnded()), 1); eq(count($c->freeEnded()), 0); ok($c->freeAvailable(1));
    $c->bcClick(5, 1); $c->bcClick(5, 1); eq($c->bcClicks(5), 1);
    eq(count($c->monthly(2)), 2);
});
t('Humo va Uzcard: faqat aniq summa avtomatik; farq qilgani chek bilan, aslida tushgan summa bo\'yicha', function () {
    foreach (['humo', 'uzauto'] as $meth) {
        $c = mk($t); $c->ijOn = true; $c->ensureUser(1, 'a'); $c->ensureUser(2, 'b'); $a = $c->createAutoInvoice(1, $meth, 20000); $id = (int)$a['id'];
        foreach ([19700, 19999, 20001, 20099] as $x) { eq($c->matchHumo($x, $meth), null, "$x tushmasligi kerak"); $c->noteIncome($x, $meth); }
        $c->noteIncome(5000, $meth); eq($c->user(1)['balance'], 0); eq($c->pendingInvoices(), [], 'cheksiz ko\'rinmaydi');
        $t += 600; $c->createAutoInvoice(2, $meth, 50000); eq($c->invoice($id)['status'], 'expired');
        $c->attachProof((int)$c->awaitingProof(1)['id'], 'F'); eq($c->awaitingProof(1), null); eq(count($c->pendingInvoices()), 1); eq($c->stats()['pending'], 1);
        $c->createAutoInvoice(1, $meth, 60000); eq($c->invoice($id)['status'], 'pending', 'chekli hisob yopilib qolmaydi'); ok(!$c->cancelInvoice($id, 1));
        $n = $c->nearIncomes($c->invoice($id)); eq(count($n), 3); eq(array_filter($n, function ($r) { return $r['amount'] == 5000; }), []);
        $pick = array_values(array_filter($n, function ($r) { return $r['amount'] == 20099; }))[0]; $at = (int)$pick['at'];
        ok($c->settle($id, 'manual', (int)$pick['id']) !== null); eq($c->user(1)['balance'], (int)floor(20099 * 100 / 150), 'aslida tushgan summa'); eq($c->settle($id, 'manual'), null, 'bir marta');
        eq($c->db->query('SELECT amount, at FROM ij_used')->fetchAll(), $meth === 'humo' ? [['amount' => 20099, 'at' => $at]] : [], 'IjaragaOl\'ga faqat Humo');
        $b = $c->createAutoInvoice(2, $meth, 1); ok($c->matchHumo((int)$b['amount'], $meth) !== null, 'aniq summa ishlaydi');
    }
});
t('bot: avto-to\'lov cheki adminga keladi, tushgan summa tugmasi bilan', function () {
    $c = mk($t, $mz); $GLOBALS['CORE'] = $c; $calls = []; $adm = (int)cfg('admin_ids')[0];
    $GLOBALS['TG_HOOK'] = function ($m, $p) use (&$calls) { $calls[] = [$m, $p]; return ['ok' => true, 'result' => ['message_id' => 1, 'photo' => [['file_id' => 'B']]]]; };
    $bot = new Bot($c); $c->ensureUser(31, 'u'); $inv = $c->createHumoInvoice(31, 30000); $c->noteIncome(29600, 'humo');
    $bot->handle(['message' => ['message_id' => 3, 'chat' => ['id' => 31, 'type' => 'private'], 'from' => ['id' => 31, 'first_name' => 'U'], 'photo' => [['file_id' => 'P']]]]);
    $s = array_values(array_filter($calls, function ($x) use ($adm) { return $x[0] === 'sendPhoto' && $x[1]['chat_id'] === $adm; }))[0][1] ?? null; ok($s && $s['photo'] === 'P', 'adminga chek');
    $d = $s['reply_markup']['inline_keyboard'][0][0]['callback_data']; eq($d, "adm:ok:{$inv['id']}:1");
    $press = function ($who) use ($bot, $d) { $bot->handle(['callback_query' => ['id' => 'q', 'from' => ['id' => $who], 'data' => $d, 'message' => ['message_id' => 1, 'chat' => ['id' => $who]]]]); };
    $press(31); eq($c->user(31)['balance'], 0, 'admin emas'); $press($adm); $press($adm); eq($c->user(31)['balance'], (int)floor(29600 * 100 / 150));
    foreach (['uz', 'ru', 'en'] as $l) ok(strpos(L::t($l, 'auto_t', 'Humo', '1', 'A', '5', 5), '2%') === false);
    $GLOBALS['TG_HOOK'] = null; unset($GLOBALS['CORE']);
});
t('avto-to\'lov: bitta ochiq hisob, 5 daqiqa, bekor qilish, Uzcard', function () {
    $c = mk($t); $c->ensureUser(1, 'a'); $c->ensureUser(2, 'b');
    $a = $c->createAutoInvoice(1, 'humo', 30000); $again = $c->createAutoInvoice(1, 'humo', 50000);
    eq($again['id'], $a['id']); ok(!empty($again['reused']), 'qayta ochilmaydi');
    $b = $c->createAutoInvoice(2, 'humo', 30000); eq($a['amount'], 30000, 'aniq summa'); ok($b['amount'] != $a['amount'], 'summa boshqaniki bilan bir xil emas');
    ok($c->cancelInvoice((int)$a['id'], 2) === false, 'boshqaning hisobini bekor qilib bo\'lmaydi'); ok($c->cancelInvoice((int)$a['id'], 1));
    eq($c->matchHumo((int)$a['amount']), null, 'bekor qilingan hisob to\'lanmaydi');
    $u = $c->createAutoInvoice(1, 'uzauto', 40000); eq($c->matchHumo((int)$u['amount'], 'humo'), null, 'Humo Uzcard hisobiga tushmaydi');
    ok($c->matchHumo((int)$u['amount'], 'uzauto') !== null);
    $x = $c->createAutoInvoice(1, 'humo', 20000); $t += 6 * 60; eq($c->matchHumo((int)$x['amount']), null, '5 daqiqadan keyin tushmaydi');
    ok(!empty($c->createAutoInvoice(1, 'humo', 20000)['id']) && empty($c->pendingAuto(2)['reused']), 'muddat tugagach yangisi ochiladi');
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
    $bot->handle($cb('trial')); ok(strpos($last(), 'ilova ichida') !== false, 'sinov ilovada yoqiladi'); ok(strpos(json_encode($calls[count($calls) - 2][1]['reply_markup']), 'web_app') !== false);
    ok(strpos(json_encode($calls[count($calls) - 2][1]['reply_markup']), 'trial_go') !== false, 'botda yoqish tugmasi');
    $bot->handle($cb('trial_go')); ok(strpos($last(), 'Qurilma') !== false || strpos($last(), 'faol') !== false || strpos($last(), 'sinov') !== false, 'sinov botda yoqildi: ' . mb_substr(strip_tags($last()), 0, 80));
    ok((int)$c->user(5)['trial_used'] === 1, 'trial_used');
    $bot->handle($cb('trial')); ok(strpos($last(), 'faqat yangi') !== false);
    $bot->handle($cb('buy:c:1:1')); ok(strpos($last(), 'Yetmaydi') !== false);
    $bot->handle($cb('ta:humo:30000')); $inv = $c->db->query('SELECT * FROM invoices')->fetch(); $c->matchHumo((int)$inv['amount']);
    $bot->handle($cb('buy:ok:1:1'));
    ok(array_filter($calls, function ($x) { return strpos($x[1]['text'] ?? '', "To'lov qabul qilindi") !== false; }), 'xarid');
    ok(array_filter($calls, function ($x) { return ($x[1]['chat_id'] ?? 0) === 7 && strpos($x[1]['text'] ?? '', '+30 ₽') !== false; }), 'referal xabari');
    eq($c->user(7)['balance'], 3000);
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
t("bot: til, valyuta, pastki menyu, Stars, admin /grant", function () {
    $calls = [];
    $GLOBALS['TG_HOOK'] = function ($m, $p) use (&$calls) { $calls[] = [$m, $p]; return ['ok' => true, 'result' => ['message_id' => 1, 'photo' => [['file_id' => 'B']]]]; };
    $c = mk($t, $mz); $GLOBALS['CORE'] = $c; $bot = new Bot($c); $adm = cfg('admin_ids')[0];
    $msg = function ($id, $text, $lc = null) { return ['message' => ['message_id' => 9, 'chat' => ['id' => $id, 'type' => 'private'], 'from' => ['id' => $id, 'first_name' => 'U' . $id, 'language_code' => $lc], 'text' => $text]]; };
    $cb = function ($id, $d) { return ['callback_query' => ['id' => 'q', 'from' => ['id' => $id, 'first_name' => 'U'], 'data' => $d, 'message' => ['message_id' => 1, 'chat' => ['id' => $id]]]]; };
    $last = function () use (&$calls) { for ($i = count($calls) - 1; $i >= 0; $i--) { $p = $calls[$i][1]; if (isset($p['text']) || isset($p['caption'])) return $p['text'] ?? $p['caption']; } return ''; };
    $bot->handle($msg(21, '/start', 'ru')); eq($c->user(21)['lang'], 'ru', 'Telegram tilidan');
    ok(strpos(json_encode(array_column($calls, 1), JSON_UNESCAPED_UNICODE), 'Привет') !== false, 'ruscha salom'); ok(strpos(json_encode(array_column($calls, 1), JSON_UNESCAPED_UNICODE), '"keyboard"') !== false, 'pastki menyu');
    $bot->handle($msg(21, '💎 Купить подписку')); ok(strpos($last(), 'Выберите подписку') !== false, 'pastki tugma rus tilida');
    $bot->handle($cb(21, 'to:stars')); eq($c->user(21)['state'], 'amt:stars'); $bot->handle($msg(21, 'abc')); ok(strpos($last(), '10') !== false, 'noto\'g\'ri summa');
    $n0 = count($calls); $bot->handle($msg(21, '77')); $inv = null; foreach (array_slice($calls, $n0) as $cl) if ($cl[0] === 'sendInvoice') $inv = $cl[1];
    ok($inv && $inv['prices'][0]['amount'] === 77 && $inv['payload'] === 'stars:21:77', 'ixtiyoriy Stars summa'); eq($c->user(21)['state'], null);
    $bot->handle($cb(21, 'lng:tg')); eq($c->user(21)['lang'], 'tg'); ok(strpos($last(), 'Салом') !== false, 'tojikcha');
    $bot->handle($cb(21, 'lng:zz')); eq($c->user(21)['lang'], 'tg', 'noto\'g\'ri til rad');
    $bot->handle($cb(21, 'cur:KZT')); eq($c->user(21)['cur'], 'KZT');
    $bot->handle($msg(22, '/start', 'fr')); eq($c->user(22)['lang'], 'uz', "noma'lum til → uz");
    $bot->handle($msg(23, '/start', 'en')); eq($c->user(23)['lang'], 'en');
    $calls = []; $bot->handle($cb(23, 'ta:stars:100'));
    $inv = array_values(array_filter($calls, function ($x) { return $x[0] === 'sendInvoice'; }))[0][1] ?? null;
    ok($inv && $inv['currency'] === 'XTR' && $inv['prices'][0]['amount'] === 100 && $inv['payload'] === 'stars:23:100', 'Stars hisob-fakturasi');
    $calls = []; $bot->handle(['pre_checkout_query' => ['id' => 'pc', 'from' => ['id' => 23], 'currency' => 'XTR', 'total_amount' => 100]]);
    eq($calls[0][0], 'answerPreCheckoutQuery'); eq($calls[0][1]['ok'], true);
    $pay = ['message' => ['message_id' => 9, 'chat' => ['id' => 23, 'type' => 'private'], 'from' => ['id' => 23, 'first_name' => 'U', 'language_code' => 'en'], 'successful_payment' => ['currency' => 'XTR', 'total_amount' => 100, 'telegram_payment_charge_id' => 'C1', 'invoice_payload' => 'stars:23:100']]];
    $bot->handle($pay); $bot->handle($pay); eq($c->user(23)['balance'], 10000, 'bir marta hisoblanadi');
    ok(strpos($last(), 'Stars') !== false);
    $c->ensureUser($adm, 'adm'); $calls = [];
    $bot->handle($msg($adm, "/grant 23 30 2")); eq(count($c->keys(23)), 2); eq($mz->limits['g23_1'], 0);
    ok(array_filter($calls, function ($x) { return ($x[1]['chat_id'] ?? 0) === 23 && strpos($x[1]['text'] ?? '', 'sub.test/g23_1') !== false; }), 'mijozga kalit keldi');
    $bot->handle($msg($adm, '/price m1 120')); eq($c->price(1, 1), 120);
    $bot->handle($msg(23, '/grant 21 5')); eq(count($c->keys(21)), 0, 'admin emas');
    $bot->handle($msg(23, '/price m1 1')); eq($c->price(1, 1), 120, 'admin emas');
    Price::reset(); $GLOBALS['TG_HOOK'] = null; unset($GLOBALS['CORE']);
});
t('admin: server_info (Marzban javob bermasa ham ishlaydi)', function () {
    require_once __DIR__ . '/../api.php'; $c = mk(); $c->ensureUser(1, 'a');
    $r = server_info($c); ok(array_key_exists('vpn', $r) && $r['vpn'] === null, 'vpn null'); eq($r['users'], 1); ok($r['per_user'] >= 4096); ok(is_array($r['top']));
});
t('admin: to\'liq tozalash faqat to\'g\'ri kod bilan, 5 xato urinishdan keyin bloklanadi', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a'); $c->credit(1, 5000, 't'); $c->grant(1, 30, 1); $c->set('rate', 123);
    $code = $c->resetRequest(); ok(strlen($code) === 6);
    eq($c->resetConfirm('000000' === $code ? '111111' : '000000', true)['ok'], false); ok(count($mz->users) === 1, 'noto\'g\'ri kodda hech narsa o\'chmasin');
    $r = $c->resetConfirm($code, true); ok($r['ok']); eq($r['vpn_removed'], 1); eq(count($mz->users), 0); eq($c->stats()['users'], 0); eq((float)$c->get('rate'), 123.0, 'sozlama qoladi');
    eq($c->resetConfirm($code, true)['ok'], false, 'kod bir marta ishlaydi');
    $c->ensureUser(2, 'b'); $code = $c->resetRequest(); $t += 301; eq($c->resetConfirm($code, false)['ok'], false, 'muddati tugagan'); eq($c->stats()['users'], 1);
    $code = $c->resetRequest(); for ($i = 0; $i < 5; $i++) $c->resetConfirm('x' . $i, false); eq($c->resetConfirm($code, false)['ok'], false, '5 xatodan keyin kod bekor'); eq($c->stats()['users'], 1);
});
// ---- IjaragaOl
function ij($c, $b, $key = 'K') { return (new Ijaragaol($c))->handle('K', $key, 'POST', json_encode($b)); }
t('ijaragaol: noto\'g\'ri kalit 401, ping, xato so\'rov', function () {
    $c = mk($t, $mz); $new = ['action' => 'create', 'order_id' => 'ijaragaol-1', 'days' => 30, 'gb' => 0];
    eq(ij($c, $new, 'X')[0], 401); eq(ij($c, $new, '')[0], 401); eq(count($mz->users), 0, 'hech narsa ochilmasin');
    eq((new Ijaragaol($c))->handle('', '', 'POST', '{"action":"ping"}')[0], 401, 'kalit sozlanmagan');
    eq(ij($c, ['action' => 'ping']), [200, ['ok' => true]]); eq(ij($c, ['action' => 'x'])[0], 400);
    eq((new Ijaragaol($c))->handle('K', 'K', 'GET', '')[0], 405); eq((new Ijaragaol($c))->handle('K', 'K', 'POST', 'zz')[0], 400);
});
t('ijaragaol: takror order_id bitta VPN; Marzban o\'chiq bo\'lsa 500 va qayta urinish', function () {
    $c = mk($t, $mz); $c->shortFn = 'public_url'; $new = ['action' => 'create', 'order_id' => 'ijaragaol-12', 'days' => 30, 'gb' => 0]; $t0 = $t;
    $mz->down = true; eq(ij($c, $new)[0], 500); $mz->down = false; $t += 30;
    [$h, $r] = ij($c, $new); eq($h, 200); ok($r['ok'] === true); eq($r['expires_at'], $t0 + 30 * DAY); eq($mz->users, ['ij_12' => $t0 + 30 * DAY]); eq($mz->limits['ij_12'], 0);
    ok(preg_match('#^https://gego\.test/s\.php\?([A-Za-z0-9]{12})$#', $r['link'], $m), $r['link']); eq($c->keyByCode($m[1]), 'https://sub.test/ij_12');
    $t += 5 * DAY; eq(ij($c, $new)[1], $r, 'avvalgi havola'); eq(count($mz->users), 1); eq($mz->users['ij_12'], $t0 + 30 * DAY); eq($c->stats()['users'], 0);
    $u = false; try { $c->db->exec("INSERT INTO ij_orders(order_id,root,days,gb,status,created) VALUES('ijaragaol-12','x',1,0,'done',1)"); } catch (PDOException $e) { $u = true; } ok($u, 'UNIQUE');
    eq(ij($c, ['action' => 'create', 'order_id' => 'ijaragaol-13', 'days' => 0])[1]['ok'], false); eq(ij($c, ['action' => 'create', 'order_id' => 'ijaragaol-13', 'days' => 30])[1]['ok'], false, 'rad etilgan qayta ochilmaydi');
});
t('ijaragaol: uzaytirish bir marta qo\'shiladi, yangi VPN ochilmaydi', function () {
    $c = mk($t, $mz); $t0 = $t; $mkO = function ($n, $d, $gb = 0, $rn = null) { return ['action' => 'create', 'order_id' => "ijaragaol-$n", 'days' => $d, 'gb' => $gb] + ($rn ? ['renew' => "ijaragaol-$rn"] : []); };
    $a = ij($c, $mkO(5, 30, 10))[1]; $t += 10 * DAY;
    $mz->down = true; eq(ij($c, $mkO(6, 30, 10, 5))[0], 500); eq(ij($c, $mkO(6, 30, 10, 5))[0], 500); $mz->down = false;
    $b = ij($c, $mkO(6, 30, 10, 5))[1]; eq(ij($c, $mkO(6, 30, 10, 5))[1], $b);
    eq($b['link'], $a['link']); eq($b['expires_at'], $t0 + 60 * DAY); eq($mz->users, ['ij_5' => $t0 + 60 * DAY]); eq($mz->limits['ij_5'], 20 * 1073741824);
    $t = $t0 + 100 * DAY; $r = ij($c, $mkO(7, 7, 0, 6))[1]; eq($r['expires_at'], $t + 7 * DAY, 'tugagan bo\'lsa bugundan'); eq($mz->limits['ij_5'], 0);
    eq(ij($c, $mkO(8, 30, 0, 99))[1]['ok'], false, 'noma\'lum buyurtma'); eq(count($mz->users), 1);
});
t('ijaragaol: bekor qilish', function () {
    $c = mk($t, $mz); $t0 = $t; $cr = function ($n, $rn = null) use ($c) { return ij($c, ['action' => 'create', 'order_id' => "ijaragaol-$n", 'days' => 30, 'gb' => 0] + ($rn ? ['renew' => "ijaragaol-$rn"] : [])); };
    $x = function ($n) use ($c) { return ij($c, ['action' => 'cancel', 'order_id' => "ijaragaol-$n"]); };
    $cr(1); $cr(2, 1); eq($mz->users['ij_1'], $t0 + 60 * DAY);
    eq($x(2), [200, ['ok' => true]]); eq($mz->users['ij_1'], $t0 + 30 * DAY, 'faqat uzaytirish olinadi'); eq($cr(2, 1)[1]['ok'], false);
    eq($x(1)[1]['ok'], true); eq(count($mz->users), 0); eq($x(1)[1]['ok'], true); eq($cr(1)[1]['ok'], false); eq($cr(3, 1)[1]['ok'], false); eq(count($mz->users), 0);
    eq($x(9)[1]['ok'], true); eq($cr(9)[1]['ok'], false, 'create kech keldi'); eq(count($mz->users), 0);
});
t('ijaragaol: plans — botdagi narx, kurs va chegirma bilan', function () {
    $c = mk($t); $get = function ($key = 'K') use ($c) { return ij($c, ['action' => 'plans'], $key); };
    eq($get('X')[0], 401); ok(!isset($get('X')[1]['plans']));
    ok($get() === [200, ['ok' => true, 'plans' => [['days' => 30, 'gb' => 0, 'price' => 14850], ['days' => 60, 'gb' => 0, 'price' => 24900], ['days' => 90, 'gb' => 0, 'price' => 33750]]]], json_encode($get()));
    $c->setPrices(['m1' => 129]); $c->setRate(151.7); eq($get()[1]['plans'][0]['price'], 19569);
    $c->setSale(20, 1); $p = $get()[1]['plans'];
    foreach ([1, 2, 3] as $i => $m) { ok(is_int($p[$i]['price'])); eq(number_format($p[$i]['price'], 0, '.', ' ') . " so'm", L::money(Price::kop($c->price($m, 1)), 'UZS', $c->rateOf('UZS')), 'bot ko\'rsatadigan summa'); }
    $t += 2 * DAY; eq($get()[1]['plans'][0]['price'], 19569, 'chegirma tugadi');
    $c->set('prices', ''); $c->loadPrices();
});
t('ijaragaol: card-used qayta yuborish va ping', function () {
    $c = mk($t, $mz); $c->ijOn = true; $c->ensureUser(1, 'a'); $up = false; $log = [];
    $n = new IjNotify($c, function ($b) use (&$up, &$log) { $log[] = $b; return $up; });
    $n->tick(); eq($log, [['ping' => true]]); $up = true; $t += 30; $n->tick(); eq(count($log), 2, 'ping qayta'); $t += 1799; $n->tick(); eq(count($log), 2); $t += 1; $n->tick(); eq(count($log), 3);
    $log = []; $up = false; $i = $c->createHumoInvoice(1, 30000); $c->matchHumo(30000); $t1 = $t;
    $want = ['id' => "gego-{$i['id']}-{$i['created']}", 'amount' => 30000, 'at' => $t1];
    $n->tick(); $t += 10; $n->tick(); eq($log, [$want], '30 soniyagacha kutadi'); $t += 20; $up = true; $n->tick(); $t += 60; $n->tick(); eq($log, [$want, $want], 'ok kelgach to\'xtaydi');
    $log = []; $c->matchHumo(77777); $c->createAutoInvoice(1, 'uzauto', 40000); $c->matchHumo(40000, 'uzauto'); $c->settle((int)$c->createManualInvoice(1, 'RUB', 100)['id']); $n->tick(); eq($log, [], 'begona, Uzcard va rubl yuborilmaydi');
    $m = $c->createManualInvoice(1, 'UZS', 55000); $t += 60; $c->noteIncome(55000, 'humo'); $ta = $t; $t += 3600; $c->settle((int)$m['id'], 'manual'); $up = true; $log = []; $n->tick();
    ok(in_array(['id' => "gego-{$m['id']}-{$m['created']}", 'amount' => 55000, 'at' => $ta], $log), 'chek: pul tushgan vaqt');
    $c2 = mk(); $c2->ensureUser(1, 'a'); $c2->createHumoInvoice(1, 30000); $c2->matchHumo(30000); eq((int)$c2->db->query('SELECT COUNT(*) FROM ij_used')->fetchColumn(), 0, 'kalit yo\'q — navbat yo\'q');
});
// ---- O'yin VPN
function gsrv(Core $c): string { $g = new Game($c); $r = $g->sync('', ['action' => 'pair', 'code' => $g->newCode()]); $k = $r[1]['secret']; $g->sync($k, ['pub' => str_repeat('A', 43) . '=', 'endpoint' => 'ru.test:443']); return $k; }
function gpeers(Core $c, string $k, array $seen = []): array { return (new Game($c))->sync($k, ['pub' => str_repeat('A', 43) . '=', 'endpoint' => 'ru.test:443', 'seen' => $seen])[1]['peers']; }
t('o\'yin VPN: ulash kodi va kalit', function () {
    $c = mk($t); $g = new Game($c); eq($g->sync('', [])[0], 401); eq($g->sync('x', ['pub' => 'a'])[0], 401);
    $code = $g->newCode(); $bad = $code === '11111111' ? '22222222' : '11111111';
    eq($g->sync('', ['action' => 'pair', 'code' => $bad])[0], 403); $r = $g->sync('', ['action' => 'pair', 'code' => $code]); eq($r[0], 200);
    eq($g->sync('', ['action' => 'pair', 'code' => $code])[0], 403, 'bir martalik'); eq($g->sync($r[1]['secret'], ['pub' => "x\nEvil", 'endpoint' => 'a:1'])[0], 400); ok(!$g->ready());
    $code = $g->newCode(); for ($i = 0; $i < 5; $i++) $g->sync('', ['action' => 'pair', 'code' => 'x']); eq($g->sync('', ['action' => 'pair', 'code' => $code])[0], 403, '5 xatodan keyin');
    $code = $g->newCode(); $t += 1801; eq($g->sync('', ['action' => 'pair', 'code' => $code])[0], 403, '30 daqiqadan keyin');
});
t('o\'yin VPN: 1 kun bepul, 99 ₽, kalit o\'zgarmaydi', function () {
    $c = mk($t); $c->ensureUser(1, 'a'); $g = new Game($c); eq($g->startTrial(1)['reason'], 'server', 'server ulanmagan'); eq($g->peer(1), null);
    $k = gsrv($c); ok($g->startTrial(1)['ok']); $p = $g->peer(1); eq($p['expire'] - $t, DAY); eq($g->startTrial(1)['reason'], 'used'); $conf = $g->conf($p);
    ok(strpos($conf, 'Endpoint = ru.test:443') && strpos($conf, 'Address = 10.77.0.10/32')); eq($p['pub'], base64_encode(sodium_crypto_scalarmult_base(base64_decode($p['priv']))));
    eq(gpeers($c, $k), [['pub' => $p['pub'], 'psk' => $p['psk'], 'ip' => 10, 'expire' => $t + DAY]]);
    $t += DAY + 1; eq(gpeers($c, $k), [], 'muddat tugadi'); eq($g->buy(1)['reason'], 'balance'); eq($g->buy(1)['need'], 9900);
    $c->credit(1, 10000, 'humo'); $r = $g->buy(1); ok($r['ok']); eq($c->user(1)['balance'], 100); eq($r['peer']['expire'], $t + 30 * DAY); eq($g->conf($r['peer']), $conf, 'o\'sha kalit'); eq(count(gpeers($c, $k)), 1);
    $c->credit(1, 9900, 'humo'); $g->buy(1); eq($g->peer(1)['expire'], $t + 60 * DAY, 'qo\'shiladi'); eq($c->user(1)['paid_once'], 0); eq($c->sub(1), null, 'oddiy VPN ga tegmaydi');
    $t += 700; $c->credit(1, 9900, 'humo'); eq($g->buy(1)['reason'], 'server', 'server jim'); eq($c->user(1)['balance'], 10000, 'pul yechilmaydi');
});
t('o\'yin VPN: admin o\'chirish/yoqish, bloklash, onlayn, eslatma, joy tugashi', function () {
    $c = mk($t); $k = gsrv($c); $g = new Game($c); foreach ([1, 2, 3] as $i) $c->ensureUser($i, "u$i"); $g->grant(1, 30); $g->startTrial(2);
    $g->setOff(1, true); eq(count(gpeers($c, $k)), 1); $c->credit(1, 9900, 'x'); eq($g->buy(1)['reason'], 'off'); $g->setOff(1, false); eq(count(gpeers($c, $k)), 2); eq($g->peer(1)['expire'], $t + 30 * DAY, 'kunlar saqlanadi');
    $c->block(2, true); eq(count(gpeers($c, $k)), 1); $c->block(2, false); gpeers($c, $k, [$g->peer(1)['pub'] => $t - 5, 'begona' => $t]); eq($g->peer(1)['seen'], $t - 5);
    eq($g->due(), [], 'sinovda oldindan eslatma yo\'q'); $t += DAY; eq(count($g->due()), 1, 'sinov tugadi'); eq($g->due(), []);
    gpeers($c, $k); $g->buy(1); $t = $g->peer(1)['expire'] - 3600; $d = $g->due(); eq([$d[0]['user_id'], $d[0]['end']], [1, false]); eq($g->due(), []); $t += 7200; eq($g->due()[0]['end'], true); eq($g->due(), []);
    for ($i = 100; $i < 339; $i++) { $c->ensureUser($i, "x$i"); $g->grant($i, 400); } eq(count(array_unique(array_column($g->all(), 'ip'))), 241); $ip2 = $g->peer(2)['ip'];
    $g->grant(3, 5); eq($g->peer(2), null, 'eski sinov o\'rni'); eq($g->peer(3)['ip'], $ip2);
    $c->ensureUser(4, 'd'); $thr = false; try { $g->grant(4, 5); } catch (RuntimeException $e) { $thr = true; } ok($thr, 'joy yo\'q');
});
t('admin: oddiy VPN\'ni o\'chirish, keyin o\'sha kalit bilan qayta berish', function () {
    $c = mk($t, $mz); $c->ensureUser(1, 'a'); ok(!$c->endSub(1)); $c->grant(1, 30, 2); $url = $c->keys(1)[0]['sub_url'];
    $mz->down = true; $thr = false; try { $c->endSub(1); } catch (RuntimeException $e) { $thr = true; } ok($thr); ok($c->isActive(1), 'server o\'chiq bo\'lsa holat o\'zgarmaydi'); $mz->down = false;
    ok($c->endSub(1)); ok(!$c->isActive(1)); eq($mz->users, ['g1_1' => $t, 'g1_2' => $t]); ok(!$c->endSub(1)); $c->grant(1, 5, 2); eq($mz->users['g1_1'], $t + 5 * DAY); eq($c->keys(1)[0]['sub_url'], $url);
});
t('bot: o\'yin VPN oqimi ruscha', function () {
    $c = mk($t, $mz); $GLOBALS['CORE'] = $c; $calls = []; $file = '';
    $GLOBALS['TG_HOOK'] = function ($m, $p) use (&$calls, &$file) { $calls[] = [$m, $p]; if ($m === 'sendDocument') $file = file_get_contents($p['document']->getFilename()); return ['ok' => true, 'result' => ['message_id' => 1, 'photo' => [['file_id' => 'B']]]]; };
    $bot = new Bot($c); $from = ['id' => 41, 'first_name' => 'И', 'language_code' => 'ru'];
    $msg = function ($x) use ($bot, $from) { $bot->handle(['message' => ['message_id' => 3, 'chat' => ['id' => 41, 'type' => 'private'], 'from' => $from, 'text' => $x]]); };
    $cb = function ($d) use ($bot, $from) { $bot->handle(['callback_query' => ['id' => 'q', 'from' => $from, 'data' => $d, 'message' => ['message_id' => 1, 'chat' => ['id' => 41]]]]); };
    $txt = function () use (&$calls) { return implode("\n", array_map(function ($x) { return ($x[1]['text'] ?? '') . ($x[1]['caption'] ?? '') . json_encode($x[1]['reply_markup'] ?? '', JSON_UNESCAPED_UNICODE); }, $calls)); };
    $msg('/start'); ok(strpos($txt(), 'Игровой') === false, 'server ulanmaguncha ko\'rinmaydi'); gsrv($c);
    $calls = []; $msg('/start'); ok(strpos($txt(), 'Игровой VPN') !== false); $calls = []; $msg('/start game'); ok(strpos($txt(), '99 ₽') !== false && strpos($txt(), 'game:trial') !== false, $txt());
    $calls = []; $cb('game:trial'); ok(strpos($txt(), 'Бесплатный день включён') !== false); $f1 = $file; ok(strpos($f1, '[Interface]') === 0);
    $c->credit(41, 9900, 'x'); $file = ''; $cb('game:buy'); $cb('game:ok'); eq($c->user(41)['balance'], 0); eq($file, '', 'uzaytirganda kalit qayta yuborilmaydi'); $cb('game:key'); eq($file, $f1);
    $calls = []; $cb('game:ok'); ok(strpos($txt(), 'Не хватает') !== false);
    $GLOBALS['TG_HOOK'] = null; unset($GLOBALS['CORE']);
});
echo "\n$pass ta o'tdi, $fail ta xato\n";
exit($fail ? 1 : 0);
