#!/usr/bin/env bash
# Cloudflare orqali VPN: VLESS + WebSocket + TLS (v.gegonet.uz, port 2053). Reality (443) tegilmaydi.
set -u
ENVF=/opt/marzban/.env; XC=/var/lib/marzban/xray_config.json; API=http://127.0.0.1:8000
DOM=${DOM:-v.gegonet.uz}; PORT=2053; TAG="VLESS WS CF"; WSPATH=/gego
[ -f "$XC" ] || { echo "xray_config.json yo'q"; exit 1; }
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
mkdir -p /var/lib/marzban/certs
if [ ! -f /var/lib/marzban/certs/cf.crt ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$DOM" \
    -keyout /var/lib/marzban/certs/cf.key -out /var/lib/marzban/certs/cf.crt >/dev/null 2>&1
fi
chmod 644 /var/lib/marzban/certs/cf.key
cp "$XC" "$XC.bak.$(date +%s)"
python3 - "$XC" "$TAG" "$PORT" "$WSPATH" <<'PY'
import json, sys
f, tag, port, path = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
c = json.load(open(f))
c["inbounds"] = [i for i in c["inbounds"] if i.get("tag") != tag]
c["inbounds"].append({"tag": tag, "listen": "0.0.0.0", "port": port, "protocol": "vless",
  "settings": {"clients": [], "decryption": "none"},
  "streamSettings": {"network": "ws", "security": "tls",
    "tlsSettings": {"certificates": [{"certificateFile": "/var/lib/marzban/certs/cf.crt", "keyFile": "/var/lib/marzban/certs/cf.key"}]},
    "wsSettings": {"path": path}},
  "sniffing": {"enabled": True, "destOverride": ["http", "tls"]}})
json.dump(c, open(f, "w"), indent=2)
PY
ufw allow $PORT/tcp >/dev/null 2>&1
cd /opt/marzban && docker compose restart marzban >/dev/null 2>&1 || docker-compose restart marzban >/dev/null 2>&1
U=$(get SUDO_USERNAME); P=$(get SUDO_PASSWORD); T=""
for i in $(seq 1 30); do
  T=$(curl -s --max-time 5 -d "username=$U&password=$P" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
  [ -n "$T" ] && break; sleep 2
done
[ -n "$T" ] || { echo "Marzban ishga tushmadi (token yo'q)"; docker logs --tail 20 marzban-marzban-1 2>&1; exit 1; }
AUTH="Authorization: Bearer $T"
echo "inboundlar:"; curl -s -H "$AUTH" $API/api/inbounds | python3 -c 'import sys,json; [print("  ",i["tag"],i["port"],i["network"],i["tls"]) for i in json.load(sys.stdin)["vless"]]'
# host qo'shish
curl -s -H "$AUTH" $API/api/hosts > /tmp/gego_hw.json
python3 - "$TAG" "$DOM" "$PORT" "$WSPATH" <<'PY'
import json, sys
tag, dom, port, path = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
h = json.load(open('/tmp/gego_hw.json'))
h[tag] = [{"remark": "GegoVPN CF", "address": dom, "port": port, "sni": dom, "host": dom, "path": path,
  "security": "tls", "alpn": "http/1.1", "fingerprint": "chrome", "allowinsecure": False, "is_disabled": False}]
json.dump(h, open('/tmp/gego_hwn.json', 'w'))
PY
echo "host: HTTP $(curl -s -o /dev/null -w '%{http_code}' -X PUT -H "$AUTH" -H 'Content-Type: application/json' --data @/tmp/gego_hwn.json $API/api/hosts)"
# mavjud foydalanuvchilarga yangi inboundni qo'shish
curl -s -H "$AUTH" "$API/api/users?limit=1000" > /tmp/gego_us.json
python3 - "$TAG" <<'PY' > /tmp/gego_ulist.txt
import json, sys
for u in json.load(open('/tmp/gego_us.json')).get("users", []):
    ib = u.get("inbounds", {}).get("vless", [])
    new = sorted(set(ib + [sys.argv[1]])) if ib else []
    if ib and sys.argv[1] not in ib: print(u["username"] + "\t" + json.dumps({"inbounds": {"vless": new}}))
PY
n=0
while IFS=$'\t' read -r name body; do
  [ -z "$name" ] && continue
  curl -s -o /dev/null -X PUT -H "$AUTH" -H 'Content-Type: application/json' -d "$body" "$API/api/user/$name"; n=$((n+1))
done < /tmp/gego_ulist.txt
echo "yangilangan foydalanuvchilar: $n"
echo "port tinglanmoqda:"; ss -ltn | grep ":$PORT " || echo "  ❌ $PORT port ochilmadi"
echo "mahalliy TLS tekshiruvi:"; curl -sk --max-time 5 -o /dev/null -w '  HTTP %{http_code}\n' https://127.0.0.1:$PORT$WSPATH
echo "✅ Tayyor. Cloudflare Active bo'lgach: SSL/TLS -> Full, va yangi kalit ishlaydi."
