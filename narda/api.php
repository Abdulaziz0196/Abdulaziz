<?php
/* Narda online: xonalar (JSON fayllarda). Zarlarni server tashlaydi.
 * POST JSON: {a: create|join|state|roll|move|resign|rematch, room, token, ...} */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$DIR = getenv('NARDA_DATA') ?: (is_dir('/var/lib/narda') ? '/var/lib/narda' : __DIR__ . '/data');
if (!is_dir($DIR)) @mkdir($DIR, 0770, true);
// Admin hisob(lar)i: faqat shu login(lar) bilan kirgan odam admin bo'ladi (vergul bilan bir nechta).
$ADMINS = array_values(array_filter(array_map(fn($x) => mb_strtolower(trim($x)),
  explode(',', (string)($_SERVER['NARDA_ADMINS'] ?? getenv('NARDA_ADMINS') ?: 'abu_usrri')))));

function out(array $x, int $code = 200): void { http_response_code($code); echo json_encode($x, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $e, int $code = 400): void { out(['error' => $e], $code); }

$in = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($in)) $in = $_GET;
$a = (string)($in['a'] ?? '');
$roomCode = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($in['room'] ?? '')));
$token = preg_replace('/[^a-f0-9]/', '', (string)($in['token'] ?? ''));
$name = mb_substr(trim(strip_tags((string)($in['name'] ?? ''))), 0, 24);

function d6(): int { return random_int(1, 6); }
function opening(array &$r): void {
  do { $x = d6(); $y = d6(); } while ($x === $y);
  $r['opening'] = [$x, $y];          // [oq (xona egasi), qora (mehmon)]
  $r['turn'] = $x > $y ? 0 : 1;
  $r['s'] = $r['init'];
  $r['s']['turn'] = $r['turn'];
  $r['last'] = null; $r['winner'] = null; $r['pts'] = 0; $r['rematch'] = [false, false]; $r['delta'] = null;
  if ($r['v'] === 'short') { $r['phase'] = 'move'; $r['dice'] = [$x, $y]; }
  else { $r['phase'] = 'roll'; $r['dice'] = []; }
  $r['game'] = ($r['game'] ?? 0) + 1;
  $r['ver']++;
}
function pub(array $r, int $me): array {
  $now = time();
  return ['room' => $r['code'], 'v' => $r['v'], 'ver' => $r['ver'], 'me' => $me, 'phase' => $r['phase'], 'turn' => $r['turn'],
    's' => $r['s'], 'dice' => $r['dice'], 'opening' => $r['opening'], 'last' => $r['last'], 'winner' => $r['winner'], 'pts' => $r['pts'],
    'names' => [$r['players'][0]['name'] ?? '', $r['players'][1]['name'] ?? ''],
    'online' => array_map(fn($p) => $p && ($now - ($p['seen'] ?? 0)) < 20, $r['players']),
    'rematch' => $r['rematch'], 'game' => $r['game'] ?? 0, 'rated' => !empty($r['rated']), 'delta' => $r['delta'] ?? null];
}

// xonani qulflab ochish
function withRoom(string $dir, string $code, callable $fn) {
  $f = "$dir/$code.json";
  if (!is_file($f)) fail('room_not_found', 404);
  $h = fopen($f, 'c+');
  flock($h, LOCK_EX);
  $r = json_decode((string)stream_get_contents($h), true);
  if (!is_array($r)) { flock($h, LOCK_UN); fclose($h); fail('room_broken', 500); }
  $res = $fn($r);
  if ($res['save'] ?? false) { ftruncate($h, 0); rewind($h); fwrite($h, json_encode($r, JSON_UNESCAPED_UNICODE)); fflush($h); }
  flock($h, LOCK_UN); fclose($h);
  out($res['out']);
}
function meOf(array $r, string $token): int {
  foreach ($r['players'] as $i => $p) if ($p && hash_equals($p['token'], $token)) return $i;
  fail('bad_token', 403);
  return -1;
}

// hisob tokenini tekshirish: to'g'ri bo'lsa login kaliti
function acctKey(string $dir, array $in): ?string {
  $key = mb_strtolower(trim((string)($in['login'] ?? '')));
  $tok = preg_replace('/[^a-f0-9]/', '', (string)($in['acct'] ?? ''));
  if ($key === '' || $tok === '' || !is_file("$dir/users.json")) return null;
  $u = json_decode((string)file_get_contents("$dir/users.json"), true);
  return (isset($u[$key]) && in_array($tok, $u[$key]['tokens'] ?? [], true)) ? $key : null;
}
// reytingli online o'yin tugaganda ikkala hisobni yangilash (server hisoblaydi)
function applyRating(string $dir, array &$r): void {
  if (empty($r['rated']) || $r['winner'] === null || !empty($r['delta'])) return;
  $w = (int)$r['winner']; $l = 1 - $w;
  $kw = $r['players'][$w]['acct'] ?? null; $kl = $r['players'][$l]['acct'] ?? null;
  if (!$kw || !$kl) return;
  $pts = max(1, (int)$r['pts']); $v = $r['v'];
  $names = [$r['players'][0]['name'] ?? '', $r['players'][1]['name'] ?? ''];
  $r['delta'] = usersDo($dir, function (array &$u) use ($kw, $kl, $w, $l, $pts, $v, $names) {
    $pw = cleanProfile($u[$kw]['profile'] ?? []); $pl = cleanProfile($u[$kl]['profile'] ?? []);
    $g = max(3, min(20, (int)round(10 + ($pl['rating'] - $pw['rating']) / 50))) * $pts;
    $before = $pl['rating'];
    $pl['rating'] = max(0, $pl['rating'] - $g); $dl = $pl['rating'] - $before;
    $pw['rating'] += $g;
    $pw['games']++; $pw['wins']++; $pl['games']++; $pl['losses']++;
    $now = time() * 1000;
    $pw['log'][] = ['v' => $v, 'level' => 'online', 'opp' => $names[$l], 'win' => true, 'd' => $g, 'at' => $now];
    $pl['log'][] = ['v' => $v, 'level' => 'online', 'opp' => $names[$w], 'win' => false, 'd' => $dl, 'at' => $now];
    $u[$kw]['profile'] = cleanProfile($pw); $u[$kl]['profile'] = cleanProfile($pl);
    $d = [0, 0]; $d[$w] = $g; $d[$l] = $dl;
    return [$d, true];
  });
}

if ($a === 'create') {
  $v = ($in['v'] ?? '') === 'long' ? 'long' : 'short';
  $init = $in['init'] ?? null;
  if (!is_array($init) || !isset($init['pos'])) fail('bad_init');
  // eski xonalarni tozalash (2 kun)
  foreach (glob("$DIR/*.json") ?: [] as $old) if (filemtime($old) < time() - 172800) @unlink($old);
  $alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  do { $code = ''; for ($i = 0; $i < 5; $i++) $code .= $alpha[random_int(0, strlen($alpha) - 1)]; } while (is_file("$DIR/$code.json"));
  $tok = bin2hex(random_bytes(16));
  $rated = !empty($in['rated']);
  $acct = acctKey($DIR, $in);
  if ($rated && !$acct) fail('need_account', 403);
  $r = ['code' => $code, 'v' => $v, 'created' => time(), 'ver' => 1, 'init' => $init, 's' => null, 'rated' => $rated, 'delta' => null,
    'players' => [['token' => $tok, 'name' => $name, 'seen' => time(), 'acct' => $acct], null],
    'phase' => 'wait', 'turn' => 0, 'dice' => [], 'opening' => null, 'last' => null, 'winner' => null, 'pts' => 0, 'rematch' => [false, false]];
  if (file_put_contents("$DIR/$code.json", json_encode($r, JSON_UNESCAPED_UNICODE), LOCK_EX) === false) fail('storage', 500);
  out(['room' => $code, 'token' => $tok, 'me' => 0, 'state' => pub($r, 0)]);
}

// ---------- hisoblar: kirish va ro'yxatdan o'tish bitta ----------
function usersDo(string $dir, callable $fn) {
  $h = fopen("$dir/users.json", 'c+');
  flock($h, LOCK_EX);
  $u = json_decode((string)stream_get_contents($h), true);
  if (!is_array($u)) $u = [];
  [$res, $save] = $fn($u);
  if ($save) { ftruncate($h, 0); rewind($h); fwrite($h, json_encode($u, JSON_UNESCAPED_UNICODE)); fflush($h); }
  flock($h, LOCK_UN); fclose($h);
  return $res;
}
function cleanProfile($p): array {
  $p = is_array($p) ? $p : [];
  $n = fn($k) => max(0, (int)($p[$k] ?? 0));
  $log = array_values(array_filter(is_array($p['log'] ?? null) ? $p['log'] : [], 'is_array'));
  return ['rating' => $n('rating'), 'games' => $n('games'), 'wins' => $n('wins'), 'losses' => $n('losses'), 'log' => array_slice($log, -50)];
}
if ($a === 'auth') {
  $login = trim((string)($in['login'] ?? ''));
  $pass = (string)($in['pass'] ?? '');
  if (!preg_match('/^[\p{L}\p{N}_.]{3,20}$/u', $login)) fail('bad_login');
  if (mb_strlen($pass) < 4 || mb_strlen($pass) > 64) fail('bad_pass');
  $key = mb_strtolower($login);
  $local = isset($in['profile']) ? cleanProfile($in['profile']) : null;
  $res = usersDo($DIR, function (array &$u) use ($key, $login, $pass, $local, $ADMINS) {
    $adm = in_array($key, $ADMINS, true);
    $tok = bin2hex(random_bytes(16));
    if (!isset($u[$key])) {
      if (count($u) >= 20000) fail('full', 503);
      $u[$key] = ['name' => $login, 'hash' => password_hash($pass, PASSWORD_DEFAULT), 'tokens' => [$tok], 'profile' => $local, 'created' => time()];
      return [['token' => $tok, 'name' => $login, 'profile' => $local, 'created' => true, 'admin' => $adm], true];
    }
    if (!password_verify($pass, $u[$key]['hash'])) return [null, false];
    $u[$key]['tokens'] = array_slice(array_merge([$tok], $u[$key]['tokens'] ?? []), 0, 8);
    return [['token' => $tok, 'name' => $u[$key]['name'], 'profile' => $u[$key]['profile'], 'created' => false, 'admin' => $adm], true];
  });
  if (!$res) { usleep(500000); fail('wrong_pass', 403); }
  out($res);
}
if ($a === 'profile') {
  $key = mb_strtolower(trim((string)($in['login'] ?? '')));
  $save = isset($in['profile']) ? cleanProfile($in['profile']) : null;
  $adm = in_array($key, $ADMINS, true);
  $res = usersDo($DIR, function (array &$u) use ($key, $token, $save, $adm) {
    if (!isset($u[$key]) || !$token || !in_array($token, $u[$key]['tokens'] ?? [], true)) return [null, false];
    if ($save) { $u[$key]['profile'] = $save; return [['profile' => $save, 'admin' => $adm], true]; }
    return [['profile' => $u[$key]['profile'], 'admin' => $adm], false];
  });
  if (!$res) fail('bad_token', 403);
  out($res);
}

if ($roomCode === '') fail('no_room');

if ($a === 'join') {
  $acct = acctKey($DIR, $in);
  withRoom($DIR, $roomCode, function (array &$r) use ($token, $name, $acct) {
    foreach ($r['players'] as $i => $p) if ($p && $token && hash_equals($p['token'], $token)) return ['out' => ['room' => $r['code'], 'token' => $token, 'me' => $i, 'state' => pub($r, $i)]];
    if ($r['players'][1]) fail('room_full', 409);
    if (!empty($r['rated'])) {
      if (!$acct) fail('need_account', 403);
      if ($acct === ($r['players'][0]['acct'] ?? null)) fail('same_account', 409);
    }
    $tok = bin2hex(random_bytes(16));
    $r['players'][1] = ['token' => $tok, 'name' => $name, 'seen' => time(), 'acct' => $acct];
    opening($r);
    return ['save' => true, 'out' => ['room' => $r['code'], 'token' => $tok, 'me' => 1, 'state' => pub($r, 1)]];
  });
}

withRoom($DIR, $roomCode, function (array &$r) use ($a, $token, $in, $DIR) {
  $me = meOf($r, $token);
  $r['players'][$me]['seen'] = time();
  switch ($a) {
    case 'state':
      return ['save' => true, 'out' => pub($r, $me)];
    case 'roll':
      if ($r['phase'] !== 'roll' || $r['turn'] !== $me) return ['out' => pub($r, $me)];
      $r['dice'] = [d6(), d6()]; $r['phase'] = 'move'; $r['ver']++;
      return ['save' => true, 'out' => pub($r, $me)];
    case 'move':
      if ($r['phase'] !== 'move' || $r['turn'] !== $me) fail('not_your_turn', 409);
      $s = $in['s'] ?? null; $steps = $in['steps'] ?? [];
      if (!is_array($s) || !isset($s['pos'][0], $s['pos'][1]) || !is_array($steps) || count($steps) > 4) fail('bad_move');
      foreach ([0, 1] as $pl) { if (count($s['pos'][$pl]) !== 26 || array_sum($s['pos'][$pl]) !== 15) fail('bad_state'); }
      $r['s'] = $s; $r['last'] = ['pl' => $me, 'steps' => $steps, 'dice' => $r['dice'], 'from' => $in['from'] ?? null];
      if (($s['pos'][$me][0] ?? 0) === 15) {
        $r['phase'] = 'over'; $r['winner'] = $me; $r['pts'] = max(1, min(3, (int)($in['pts'] ?? 1)));
        applyRating($DIR, $r);
      } else {
        $r['turn'] = 1 - $me; $r['phase'] = 'roll'; $r['dice'] = [];
      }
      $r['ver']++;
      return ['save' => true, 'out' => pub($r, $me)];
    case 'resign':
      if ($r['phase'] === 'over' || $r['phase'] === 'wait') return ['out' => pub($r, $me)];
      $r['phase'] = 'over'; $r['winner'] = 1 - $me; $r['pts'] = 1; $r['last'] = null; $r['ver']++;
      applyRating($DIR, $r);
      return ['save' => true, 'out' => pub($r, $me)];
    case 'rematch':
      if ($r['phase'] !== 'over') return ['out' => pub($r, $me)];
      $r['rematch'][$me] = true; $r['ver']++;
      if ($r['rematch'][0] && $r['rematch'][1]) opening($r);
      return ['save' => true, 'out' => pub($r, $me)];
  }
  fail('bad_action');
});
