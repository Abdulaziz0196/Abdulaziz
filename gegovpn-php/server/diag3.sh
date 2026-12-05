#!/usr/bin/env bash
# Tashxis 3: Reality tunnelni ikki yo'l bilan sinash (127.0.0.1 va tashqi IP), batafsil jurnal bilan
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
ENVF=/opt/marzban/.env
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
U=$(get SUDO_USERNAME); P=$(get SUDO_PASSWORD)
IP=$(get XRAY_SUBSCRIPTION_URL_PREFIX | sed -E 's#^https?://##; s#[:/].*$##')
API=http://127.0.0.1:8000
T=$(curl -s -d "username=$U&password=$P" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
[ -n "$T" ] || { echo "token yo'q"; exit 1; }
AUTH="Authorization: Bearer $T"
curl -s -X DELETE -H "$AUTH" $API/api/user/diag3 >/dev/null
RES=$(curl -s -H "$AUTH" -H 'Content-Type: application/json' \
 -d '{"username":"diag3","status":"active","data_limit":0,"proxies":{"vless":{"flow":"xtls-rprx-vision"}},"inbounds":{"vless":["VLESS TCP REALITY"]}}' $API/api/user)
SUB=$(echo "$RES" | sed -n 's/.*"subscription_url":"\([^"]*\)".*/\1/p')
SUBURL=$(echo "$SUB" | sed -E "s#^https?://[^/]+#$API#")
BODY=$(curl -s --max-time 10 -A curl "$SUBURL")
echo "--- obuna javobi (qisqa): $(echo "$BODY" | head -c 90)"
sleep 3   # Marzban foydalanuvchini Xray'ga qo'shib ulgursin
try() {  # $1 = manzil, $2 = socks port
  python3 - "$BODY" "$1" "$2" > /tmp/gego_c$2.json <<'PY'
import sys, json, base64, urllib.parse as u
b, addr, port = sys.argv[1].strip(), sys.argv[2], int(sys.argv[3])
txt = b if 'vless://' in b else base64.b64decode(b + '=' * (-len(b) % 4)).decode()
link = [l for l in txt.splitlines() if l.startswith('vless://')][0]
x = u.urlsplit(link); q = dict(u.parse_qsl(x.query))
print(json.dumps({"log": {"loglevel": "info"},
 "inbounds": [{"listen": "127.0.0.1", "port": port, "protocol": "socks", "settings": {"udp": True}}],
 "outbounds": [{"protocol": "vless", "settings": {"vnext": [{"address": addr, "port": x.port,
   "users": [{"id": x.username, "encryption": "none", "flow": q.get("flow", "")}]}]},
   "streamSettings": {"network": "tcp", "security": "reality", "realitySettings": {
     "serverName": q.get("sni", ""), "fingerprint": q.get("fp", "chrome"), "publicKey": q.get("pbk", ""),
     "shortId": q.get("sid", ""), "spiderX": ""}}}]}))
PY
  docker rm -f gego-d$2 >/dev/null 2>&1
  docker run -d --rm --name gego-d$2 --network host -v /tmp/gego_c$2.json:/c.json:ro --entrypoint sh gozargah/marzban:latest \
    -c 'exec $(command -v xray || echo /usr/local/bin/xray) run -c /c.json' >/dev/null
  sleep 3
  R=$(curl -s --max-time 15 --socks5-hostname 127.0.0.1:$2 https://api.ipify.org)
  echo "--- manzil $1: javob = '${R:-YOQ}'"
  docker logs --tail 6 gego-d$2 2>&1 | grep -v "^Xray\|unified\|Reading config" | cut -c1-200
  docker rm -f gego-d$2 >/dev/null 2>&1
}
try 127.0.0.1 10811
try "$IP" 10812
echo "--- server tomonidagi Xray jurnali (oxirgi qatorlar):"
docker logs --tail 200 marzban-marzban-1 2>&1 | grep -iE "reality|vless|rejected|invalid|failed|accepted" | tail -8 | cut -c1-220
curl -s -X DELETE -H "$AUTH" $API/api/user/diag3 >/dev/null
echo "=== TAYYOR"
