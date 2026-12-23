<?php
// IjaragaOl (market bot) bilan ulanish: u VPN sotadi, kalitni shu bot beradi. Kalit kodda emas: /etc/gegovpn.env (IJARAGAOL_KEY=...).
require_once __DIR__ . '/app.php';

/** Hozir bajarib bo'lmadi (500): IjaragaOl 30 soniyada qayta so'raydi */
final class IjTemporary extends RuntimeException {}

// Har bir buyurtma = ij_orders qatori. Birinchi buyurtma (root = o'zi) VPN'ni ochadi, uzaytirishlar o'sha root'ga bog'lanadi.
// VPN muddati va hajmi doim bekor qilinmagan buyurtmalardan qayta hisoblanadi — takror so'rov ikki marta uzaytirmaydi.
final class Ijaragaol {
    const BUDGET = 13;      // soniya: Marzban bilan ishlash uchun (javob 20 soniyadan oshmasin)
    private $c, $db, $lock;
    function __construct(Core $c, string $lockFile = '') { $this->c = $c; $this->db = $c->db; $this->lock = $lockFile; }

    /** @return array [http kod, javob] */
    function handle(string $key, string $given, string $method, string $body): array {
        if ($key === '' || !hash_equals($key, $given)) return [401, ['ok' => false, 'error' => 'kalit xato']];
        if ($method !== 'POST') return [405, ['ok' => false, 'error' => 'faqat POST']];
        $in = json_decode($body, true);
        if (!is_array($in)) return [400, ['ok' => false, 'error' => 'JSON xato']];
        $act = $in['action'] ?? '';
        if ($act === 'ping') return [200, ['ok' => true]];
        if ($act === 'plans') return [200, ['ok' => true, 'plans' => $this->plans()]];
        if ($act !== 'create' && $act !== 'cancel') return [400, ['ok' => false, 'error' => 'action xato']];
        $id = $in['order_id'] ?? null;
        if (!is_string($id) || !preg_match('/\A[A-Za-z0-9_.:-]{1,64}\z/', $id)) return [200, ['ok' => false, 'error' => 'order_id xato']];
        $h = null;
        try {
            if (property_exists($this->c->mz, 'deadline')) $this->c->mz->deadline = microtime(true) + self::BUDGET;
            $h = $this->lock();
            return [200, $act === 'create' ? $this->create($id, $in) : $this->cancel($id)];
        } catch (Throwable $e) {
            error_log("ijaragaol $act $id: " . $e->getMessage());
            return [500, ['ok' => false, 'error' => 'vaqtincha xato, qayta urining']];
        } finally {
            if ($h) { flock($h, LOCK_UN); fclose($h); }
        }
    }
    /** Botdagi hozirgi narxlar: 1 qurilma, chegirma bilan, butun so'mda (bot mijozga ko'rsatadigan summa bilan bir xil yaxlitlanadi) */
    function plans(): array {
        return array_map(function ($m) { return ['days' => $m * 30, 'gb' => 0, 'price' => (int)round($this->c->price($m, 1) * $this->c->rate())]; }, Price::PLANS);
    }
    // So'rovlar navbat bilan: bir xil order_id bir vaqtda ikki marta kelsa ham bitta VPN ochiladi
    private function lock() {
        if ($this->lock === '') return null;
        $h = fopen($this->lock, 'c');
        if (!$h) throw new IjTemporary('lock ochilmadi');
        for ($end = microtime(true) + 5; !flock($h, LOCK_EX | LOCK_NB); usleep(100000))
            if (microtime(true) > $end) { fclose($h); throw new IjTemporary('band'); }
        return $h;
    }
    private function q(string $sql, array $a = []): PDOStatement { $s = $this->db->prepare($sql); $s->execute($a); return $s; }
    private function order(string $id): ?array { return $this->q('SELECT * FROM ij_orders WHERE order_id=?', [$id])->fetch() ?: null; }
    static function vpnName(string $root): string { return preg_match('/\Aijaragaol-(\d{1,20})\z/', $root, $m) ? 'ij_' . $m[1] : 'ij_h' . substr(hash('sha256', $root), 0, 20); }

    /** Root'ning bekor qilinmagan buyurtmalari bo'yicha [muddat, hajm (bayt, 0 = cheksiz), hisobni nollash kerakmi] */
    private function plan(string $root): array {
        $exp = 0; $gb = null; $reset = false;
        foreach ($this->q("SELECT * FROM ij_orders WHERE root=? AND status IN ('pending','done') ORDER BY seq", [$root])->fetchAll() as $o) {
            $exp = max($exp, (int)$o['created']) + $o['days'] * DAY;
            $g = (int)$o['gb'];
            $reset = $gb === 0 && $g > 0;                                    // cheksizdan hajmliga o'tdi: hisob noldan
            $gb = ($g === 0 || !$gb) ? $g : $gb + $g;                        // hajmli + hajmli = qo'shiladi
        }
        return [$exp, (int)$gb * 1073741824, $reset];
    }
    private function insert(string $id, string $root, int $days, int $gb, string $status, string $err = ''): void {
        $this->q('INSERT INTO ij_orders(order_id,root,days,gb,status,error,created) VALUES(?,?,?,?,?,?,?)', [$id, $root, $days, $gb, $status, $err, $this->c->now()]);
    }
    private function reply(array $o): array {
        $r = $this->order($o['root']);
        if (!$r || $r['status'] !== 'done') return ['ok' => false, 'error' => 'VPN bekor qilingan'];
        $base = $this->c->shortFn ? rtrim((string)($this->c->shortFn)(), '/') : '';
        return ['ok' => true, 'link' => $base !== '' ? $base . '/s.php?' . $r['code'] : $r['sub_url'], 'expires_at' => (int)$o['expire']];
    }

    private function create(string $id, array $in): array {
        $o = $this->order($id);
        if ($o && $o['status'] === 'done') return $this->reply($o);
        if ($o && $o['status'] === 'rejected') return ['ok' => false, 'error' => $o['error']];
        if ($o && $o['status'] !== 'pending') return ['ok' => false, 'error' => 'buyurtma bekor qilingan'];
        if (!$o) {
            $int = function ($v, $min, $max) { $n = filter_var($v, FILTER_VALIDATE_INT); return $n !== false && $n >= $min && $n <= $max ? $n : null; };
            $days = $int($in['days'] ?? null, 1, 3650); $gb = $int($in['gb'] ?? 0, 0, 100000);
            $renew = $in['renew'] ?? null; $root = $id; $err = '';
            if ($days === null) $err = 'days xato';
            elseif ($gb === null) $err = 'gb xato';
            elseif ($renew !== null && $renew !== '') {
                $p = is_string($renew) ? $this->order($renew) : null; $pr = $p ? $this->order($p['root']) : null;
                if (!$p || $p['status'] !== 'done' || !$pr || $pr['status'] !== 'done') $err = "uzaytiriladigan buyurtma topilmadi";
                else $root = $p['root'];
            }
            // rad javobi ham saqlanadi: pul qaytgan buyurtma keyin takror kelsa, tekin VPN ochilmasin
            if ($err !== '') { $this->insert($id, $id, 0, 0, 'rejected', $err); return ['ok' => false, 'error' => $err]; }
            $this->c->tx(function () use ($id, $root, $days, $gb) {
                $this->insert($id, $root, $days, $gb, 'pending');
                $this->q('UPDATE ij_orders SET expire=? WHERE order_id=?', [$this->plan($root)[0], $id]);
                if ($root === $id) $this->q('UPDATE ij_orders SET code=? WHERE order_id=?', [self::code(), $id]);
            });
            $o = $this->order($id);
        }
        // Shu yerdan pastda xato bo'lsa: qator 'pending' qoladi, keyingi so'rov aynan shu muddat bilan davom etadi
        $url = $this->apply($o['root']);
        $this->q("UPDATE ij_orders SET status='done', sub_url=? WHERE order_id=?", [$url, $id]);
        return $this->reply($this->order($id));
    }
    private function apply(string $root): string {
        [$exp, $bytes, $reset] = $this->plan($root); $name = self::vpnName($root); $mz = $this->c->mz;
        $url = $mz->upsert($name, $exp, $bytes);
        if ($reset && method_exists($mz, 'resetUsage')) $mz->resetUsage($name);
        return $url;
    }
    private static function code(): string {   // mijozlarniki 7 belgi, bu 12 belgi: to'qnashmaydi
        $al = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $s = '';
        for ($i = 0; $i < 12; $i++) $s .= $al[random_int(0, strlen($al) - 1)];
        return $s;
    }

    private function cancel(string $id): array {
        $o = $this->order($id);
        if (!$o) { $this->insert($id, $id, 0, 0, 'cancelled'); return ['ok' => true]; }     // create hali kelmagan: keyin kelsa ham ochilmaydi
        if ($o['status'] === 'cancelled') return ['ok' => true];
        if ($o['status'] !== 'rejected') {
            $this->q("UPDATE ij_orders SET status='cancelling' WHERE order_id=?", [$id]);
            $root = $this->order($o['root']);
            if ($o['root'] === $id) $this->c->mz->remove(self::vpnName($id));
            elseif ($root && $root['status'] === 'done') $this->apply($o['root']);          // uzaytirish bekor: faqat qo'shilgan kunlar olinadi
        }
        $this->q("UPDATE ij_orders SET status='cancelled' WHERE order_id=?", [$id]);
        return ['ok' => true];
    }
}

/** Kartaga tushib, shu bot qabul qilgan to'lovlarni IjaragaOl'ga xabar qiladi (navbat: ij_used, uni Core::settle yozadi). */
final class IjNotify {
    const URL = 'https://nft.gegonet.uz/api/card-used';
    const RETRY = 30; const PING = 1800;
    private $c, $post;
    /** @param callable $post fn(array $body): bool — {"ok":true} kelsa true */
    function __construct(Core $c, callable $post) { $this->c = $c; $this->post = $post; }
    function tick(): void {
        $t = $this->c->now();
        $s = $this->c->db->prepare('SELECT * FROM ij_used WHERE sent=0 AND next_at<=? ORDER BY next_at, at LIMIT 20'); $s->execute([$t]);
        foreach ($s->fetchAll() as $r) {
            $ok = ($this->post)(['id' => $r['id'], 'amount' => (int)$r['amount'], 'at' => (int)$r['at']]);
            $this->c->db->prepare('UPDATE ij_used SET sent=?, tries=tries+1, next_at=? WHERE id=?')->execute([$ok ? 1 : 0, $this->c->now() + self::RETRY, $r['id']]);
        }
        if ($t >= (int)$this->c->get('ij_ping_next', 0)) $this->c->set('ij_ping_next', $t + (($this->post)(['ping' => true]) ? self::PING : self::RETRY));
    }
}
function ij_post(string $url, array $body, ?int &$code = null): bool {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
        CURLOPT_POSTFIELDS => json_encode($body), CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Api-Key: ' . ijaragaol_key()]]);
    $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $j = json_decode((string)$res, true);
    $ok = $code >= 200 && $code < 300 && is_array($j) && ($j['ok'] ?? null) === true;
    if (!$ok) error_log("ijaragaol card-used: http=$code");
    return $ok;
}
