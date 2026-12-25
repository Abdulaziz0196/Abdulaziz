#!/usr/bin/env python3
"""GegoVPN o'yin serveri (Moskva): botdan faol WireGuard kalitlarini olib, wg0 ga qo'yadi/oladi.
Faqat 10.77.0.10-250 manzillarga tegadi; egasining shaxsiy kaliti (10.77.0.2) va wg0.conf o'zgarmaydi."""
import json, os, subprocess, sys, time, urllib.request, urllib.error

CONF = os.environ.get("GAME_CONF", "/etc/gego-game.json")
CACHE = os.environ.get("GAME_CACHE", "/var/lib/gego-game/peers.json")
IF, NET, FIRST, LAST, OWNER = "wg0", "10.77.0.", 10, 250, "10.77.0.2"
EVERY = 5
LIMIT = "1250kb/s"  # har mijozga ~10 Mbit/s: o'yinga ko'p, yuklab olish esa boshqalarning pingini buzmaydi


def run(*a, inp=None):
    return subprocess.run(a, input=inp, text=True, capture_output=True, timeout=15)


def post(url, body, key=""):
    r = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json", "X-Game-Key": key, "User-Agent": "GegoGame/1.0"})
    with urllib.request.urlopen(r, timeout=15) as f:
        return json.loads(f.read())


def dump():
    """{pub: (manzil raqami, oxirgi ulanish)} — faqat o'yin mijozlari"""
    r = run("wg", "show", IF, "dump")
    if r.returncode:
        raise RuntimeError("wg0 ishlamayapti: " + r.stderr.strip())
    out = {}
    for line in r.stdout.splitlines()[1:]:
        f = line.split("\t")
        ip = f[3].split("/")[0]
        n = int(ip[len(NET):]) if ip.startswith(NET) and ip[len(NET):].isdigit() else 0
        if FIRST <= n <= LAST:
            out[f[0]] = (n, int(f[4]))
    return out


def valid(p):
    return isinstance(p, dict) and isinstance(p.get("ip"), int) and FIRST <= p["ip"] <= LAST and isinstance(p.get("expire"), int) \
        and all(isinstance(p.get(k), str) and len(p[k]) == 44 for k in ("pub", "psk"))


def apply(peers, have, now):
    want = {p["pub"]: p for p in peers if valid(p) and p["expire"] > now}
    for pub, (n, _) in have.items():
        if pub not in want or want[pub]["ip"] != n:
            run("wg", "set", IF, "peer", pub, "remove")
    for pub, p in want.items():
        if have.get(pub, (0,))[0] != p["ip"]:
            r = run("wg", "set", IF, "peer", pub, "preshared-key", "/dev/stdin", "allowed-ips", f"{NET}{p['ip']}/32", inp=p["psk"] + "\n")
            if r.returncode:
                print("wg set:", r.stderr.strip(), flush=True)


def firewall():
    """Mijozlar bir-birini ko'rmaydi, spam (25-port) yopiq, har biriga tezlik chegarasi. Egasiga chegara yo'q."""
    C = "GEGO_GAME"
    run("iptables", "-w", "-t", "mangle", "-N", C)
    run("iptables", "-w", "-t", "mangle", "-F", C)
    lim = lambda mode, name: ["-m", "hashlimit", "--hashlimit-above", LIMIT, "--hashlimit-burst", "4mb", "--hashlimit-mode", mode, "--hashlimit-name", name, "-j", "DROP"]
    for rule in (["-i", IF, "-o", IF, "-j", "DROP"],
                 ["-i", IF, "!", "-s", OWNER, "-p", "tcp", "--dport", "25", "-j", "DROP"],
                 ["-o", IF, "!", "-d", OWNER] + lim("dstip", "ggdown"),
                 ["-i", IF, "!", "-s", OWNER] + lim("srcip", "ggup")):
        r = run("iptables", "-w", "-t", "mangle", "-A", C, *rule)
        if r.returncode:
            print("iptables:", r.stderr.strip(), flush=True)
    if run("iptables", "-w", "-t", "mangle", "-C", "FORWARD", "-j", C).returncode:
        run("iptables", "-w", "-t", "mangle", "-I", "FORWARD", "-j", C)


def tick(cfg, state):
    have = dump()
    pub = run("wg", "show", IF, "public-key").stdout.strip()
    try:
        r = post(cfg["url"], {"pub": pub, "endpoint": cfg["endpoint"], "seen": {k: v[1] for k, v in have.items() if v[1]}}, cfg["secret"])
        if r.get("ok") is not True or not isinstance(r.get("peers"), list):
            raise ValueError("javob xato")
        if r["peers"] != state["peers"]:
            state["peers"] = r["peers"]
            tmp = CACHE + ".new"
            with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
                json.dump(r["peers"], f)
            os.replace(tmp, CACHE)
        ok = True
    except Exception as e:  # bot javob bermasa: oxirgi ro'yxat bilan ishlayveradi, muddati tugaganlar baribir o'chadi
        code = getattr(e, "code", "")
        if not state.get("err"):
            print("bot bilan aloqa yo'q:", type(e).__name__, code, flush=True)
        ok = False
    state["err"] = not ok
    apply(state["peers"], have, time.time())
    return ok


def main():
    if sys.argv[1:2] == ["pair"]:  # pair URL ENDPOINT  (kod — stdin)
        url, ep = sys.argv[2:4]
        try:
            r = post(url, {"action": "pair", "code": sys.stdin.read().strip()})
        except urllib.error.HTTPError as e:
            print("❌ Kod noto'g'ri yoki eskirgan" if e.code == 403 else f"❌ Bot javobi: http {e.code}")
            sys.exit(1)
        with open(os.open(CONF, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
            json.dump({"url": url, "secret": r["secret"], "endpoint": ep}, f)
        return
    cfg = json.load(open(CONF))
    os.makedirs(os.path.dirname(CACHE), mode=0o700, exist_ok=True)
    state = {"peers": []}
    try:
        state["peers"] = json.load(open(CACHE))
    except (OSError, ValueError):
        pass
    if sys.argv[1:2] == ["once"]:
        sys.exit(0 if tick(cfg, state) else 1)
    firewall()
    while True:
        try:
            tick(cfg, state)
        except Exception as e:
            print("xato:", e, flush=True)
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
