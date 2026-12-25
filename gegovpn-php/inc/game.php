<?php
// "O'yin VPN" (CS, PUBG): Moskva serveridagi WireGuard. Kalit har mijozga BIR MARTA yaratiladi va o'zgarmaydi:
// muddat tugasa server uni o'chirib qo'yadi, to'lansa o'sha kalit yana ishlaydi.
// Moskva serveri (server/game_agent.py) har 5 soniyada game_sync.php dan faol kalitlar ro'yxatini oladi — unga tashqaridan kirish kerak emas.
require_once __DIR__ . '/core.php';

final class Game {
    const DAYS = 30; const TRIAL = 1; const PRICE = 99; const STALE = 600;
    const NET = '10.77.0.'; const FIRST = 10; const LAST = 250;      // 2–9: egasining shaxsiy kalitlari, tegilmaydi
    private $c, $db;
    function __construct(Core $c) { $this->c = $c; $this->db = $c->db; }
    private function q(string $sql, array $a = []): PDOStatement { $s = $this->db->prepare($sql); $s->execute($a); return $s; }

    function price(): int { return max(1, (int)$this->c->get('game_rub', self::PRICE)); }
    function setPrice(int $rub): bool { if ($rub < 1 || $rub > 100000) return false; $this->c->set('game_rub', $rub); return true; }
    function server(): array { $s = json_decode((string)$this->c->get('game_srv', ''), true); return is_array($s) ? $s : []; }
    /** Moskva serveri ulangan va yaqinda xabar berganmi (bo'lmasa sotilmaydi) */
    function ready(): bool { $s = $this->server(); return !empty($s['pub']) && $this->c->now() - (int)$s['at'] < self::STALE; }
    function peer(int $id): ?array { return $this->q('SELECT * FROM game_peers WHERE user_id=?', [$id])->fetch() ?: null; }
    function active(?array $p): bool { return $p && !$p['off'] && $p['expire'] > $this->c->now(); }
    function trialLeft(int $id): bool { $p = $this->peer($id); return !$p || (!$p['trial'] && !$p['paid']); }

    /** Kalitni topadi yoki bir marta yaratadi (tranzaksiya ichida chaqiriladi) */
    private function ensure(int $id): array {
        if ($p = $this->peer($id)) return $p;
        if (!$this->c->user($id)) throw new RuntimeException('Foydalanuvchi topilmadi');
        $used = array_flip(array_column($this->q('SELECT ip FROM game_peers')->fetchAll(), 'ip')); $ip = 0;
        for ($i = self::FIRST; $i <= self::LAST; $i++) if (!isset($used[$i])) { $ip = $i; break; }
        if (!$ip) {     // joy tugadi: sinab ko'rib, 14 kundan beri to'lamagan eng eski kalit o'rni beriladi
            $old = $this->q('SELECT * FROM game_peers WHERE paid=0 AND off=0 AND expire<? ORDER BY expire LIMIT 1', [$this->c->now() - 14 * DAY])->fetch();
            if (!$old) throw new RuntimeException("o'yin VPN: joy tugadi");
            $ip = (int)$old['ip']; $this->q('DELETE FROM game_peers WHERE user_id=?', [$old['user_id']]);
        }
        $priv = random_bytes(32);
        $this->q('INSERT INTO game_peers(user_id,priv,pub,psk,ip,created) VALUES(?,?,?,?,?,?)',
            [$id, base64_encode($priv), base64_encode(sodium_crypto_scalarmult_base($priv)), base64_encode(random_bytes(32)), $ip, $this->c->now()]);
        return $this->peer($id);
    }
    private function extend(int $id, int $days): array {
        $p = $this->ensure($id); $exp = max((int)$p['expire'], $this->c->now()) + $days * DAY;
        $this->q('UPDATE game_peers SET expire=?, rem=0 WHERE user_id=?', [$exp, $id]);
        return $this->peer($id);
    }
    function startTrial(int $id): array {
        if (!$this->ready()) return ['ok' => false, 'reason' => 'server'];
        return $this->c->tx(function () use ($id) {
            if (!$this->trialLeft($id)) return ['ok' => false, 'reason' => 'used'];
            $new = !$this->peer($id); $this->extend($id, self::TRIAL); $this->q('UPDATE game_peers SET trial=1 WHERE user_id=?', [$id]);
            return ['ok' => true, 'new' => $new, 'peer' => $this->peer($id)];
        });
    }
    function buy(int $id): array {
        if (!$this->ready()) return ['ok' => false, 'reason' => 'server'];
        $cost = Price::kop($this->price());
        return $this->c->tx(function () use ($id, $cost) {
            $p = $this->peer($id); if ($p && $p['off']) return ['ok' => false, 'reason' => 'off'];
            $u = $this->c->user($id);
            if ($u['balance'] < $cost) return ['ok' => false, 'reason' => 'balance', 'need' => $cost - $u['balance']];
            $this->c->charge($id, $cost, 'buy game ' . self::DAYS . 'd');
            $this->extend($id, self::DAYS); $this->q('UPDATE game_peers SET paid=1 WHERE user_id=?', [$id]);
            return ['ok' => true, 'new' => !$p, 'cost' => $cost, 'peer' => $this->peer($id)];
        });
    }
    /** Admin: bepul kun qo'shish (o'chirilgan bo'lsa yoqadi) */
    function grant(int $id, int $days): array {
        if ($days < 1 || $days > 3650) throw new InvalidArgumentException('bad');
        return $this->c->tx(function () use ($id, $days) { $p = $this->extend($id, $days); $this->q('UPDATE game_peers SET off=0 WHERE user_id=?', [$id]); return $this->peer($id); });
    }
    /** Admin: o'chirish/yoqish. Qolgan kunlar va kalit saqlanadi. */
    function setOff(int $id, bool $off): bool { return $this->q('UPDATE game_peers SET off=? WHERE user_id=?', [$off ? 1 : 0, $id])->rowCount() > 0; }

    /** WireGuard ilovasi uchun fayl matni */
    function conf(array $p): string {
        $s = $this->server();
        return "[Interface]\nPrivateKey = {$p['priv']}\nAddress = " . self::NET . "{$p['ip']}/32\nDNS = 1.1.1.1, 8.8.8.8\nMTU = 1280\n\n"
            . "[Peer]\nPublicKey = {$s['pub']}\nPresharedKey = {$p['psk']}\nEndpoint = {$s['endpoint']}\nAllowedIPs = 0.0.0.0/0\nPersistentKeepalive = 25\n";
    }
    function all(): array {
        return $this->q('SELECT g.user_id, g.ip, g.expire, g.trial, g.paid, g.off, g.seen, u.username, u.first_name FROM game_peers g LEFT JOIN users u ON u.id=g.user_id
            ORDER BY g.off, g.expire DESC')->fetchAll();
    }
    /** Eslatmalar (cron): pullik — 1 kun qolganda; hammaga — tugaganda. Har biri bir marta. */
    function due(): array {
        $t = $this->c->now(); $out = [];
        foreach ($this->q('SELECT * FROM game_peers WHERE off=0 AND expire>? AND expire<=? AND rem<2', [$t - 2 * DAY, $t + DAY])->fetchAll() as $p) {
            $end = $p['expire'] <= $t;
            if (!$end && (!$p['paid'] || $p['rem'] >= 1)) continue;
            $this->q('UPDATE game_peers SET rem=? WHERE user_id=?', [$end ? 2 : 1, $p['user_id']]);
            $out[] = ['user_id' => (int)$p['user_id'], 'expire' => (int)$p['expire'], 'end' => $end];
        }
        return $out;
    }

    // ---- Moskva serveri bilan aloqa
    /** Bir martalik ulash kodi (30 daqiqa) */
    function newCode(): string {
        $code = sprintf('%08d', random_int(0, 99999999));
        $this->c->set('game_pair', json_encode(['h' => hash('sha256', $code), 'exp' => $this->c->now() + 1800, 'n' => 0]));
        return $code;
    }
    /** @return array [http kod, javob] */
    function sync(string $key, $in): array {
        if (!is_array($in)) return [400, ['ok' => false]];
        if (($in['action'] ?? '') === 'pair') {
            return $this->c->tx(function () use ($in) {
                $p = json_decode((string)$this->c->get('game_pair', ''), true);
                if (!$p || $this->c->now() > $p['exp'] || $p['n'] >= 5) return [403, ['ok' => false, 'error' => 'kod eskirgan']];
                if (!hash_equals($p['h'], hash('sha256', (string)($in['code'] ?? '')))) { $p['n']++; $this->c->set('game_pair', json_encode($p)); return [403, ['ok' => false, 'error' => "kod noto'g'ri"]]; }
                $sec = bin2hex(random_bytes(24)); $this->c->set('game_pair', ''); $this->c->set('game_key', hash('sha256', $sec));
                return [200, ['ok' => true, 'secret' => $sec]];
            });
        }
        $h = (string)$this->c->get('game_key', '');
        if ($h === '' || !hash_equals($h, hash('sha256', $key))) return [401, ['ok' => false]];
        $pub = (string)($in['pub'] ?? ''); $ep = (string)($in['endpoint'] ?? '');
        if (!preg_match('#\A[A-Za-z0-9+/]{43}=\z#', $pub) || !preg_match('/\A[A-Za-z0-9.-]+:\d{2,5}\z/', $ep)) return [400, ['ok' => false]];
        $this->c->set('game_srv', json_encode(['pub' => $pub, 'endpoint' => $ep, 'at' => $this->c->now()]));
        foreach (is_array($in['seen'] ?? null) ? $in['seen'] : [] as $k => $ts)
            if (is_int($ts)) $this->q('UPDATE game_peers SET seen=? WHERE pub=? AND seen<?', [min($ts, $this->c->now()), (string)$k, $ts]);
        $rows = $this->q('SELECT g.pub, g.psk, g.ip, g.expire FROM game_peers g JOIN users u ON u.id=g.user_id WHERE g.off=0 AND u.blocked=0 AND g.expire>?', [$this->c->now()])->fetchAll();
        return [200, ['ok' => true, 'peers' => array_map(function ($r) { return ['pub' => $r['pub'], 'psk' => $r['psk'], 'ip' => (int)$r['ip'], 'expire' => (int)$r['expire']]; }, $rows)]];
    }
}
function game(): Game { return new Game(core()); }
