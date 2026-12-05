#!/usr/bin/env bash
# Tashxis 6: "REALITY: processed invalid connection" — brauzer izi (fingerprint) variantlarini sinaydi va ishlaganini Marzban'ga o'rnatadi
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
ENVF=/opt/marzban/.env; XC=/var/lib/marzban/xray_config.json
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
U=$(get SUDO_USERNAME); P=$(get SUDO_PASSWORD); API=http://127.0.0.1:8000
T=$(curl -s --max-time 8 -d "username=$U&password=$P" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
[ -n "$T" ] || { echo "token yo'q"; exit 1; }
AUTH="Authorization: Bearer $T"
curl -s -X DELETE -H "$AUTH" $API/api/user/dtest6 >/dev/null
RES=$(curl -s -H "$AUTH" -H 'Content-Type: application/json' \
 -d '{"username":"dtest6","status":"active","data_limit":0,"proxies":{"vless":{"flow":"xtls-rprx-vision"}},"inbounds":{"vless":["VLESS TCP REALITY"]}}' $API/api/user)
echo "user: ${RES:0:160}"
SUB=$(echo "$RES" | sed -n 's/.*"subscription_url":"\([^"]*\)".*/\1/p')
SUBURL=$(echo "$SUB" | sed -E "s#^https?://[^/]+#$API#")
sleep 4
BODY=$(curl -s --max-time 10 -A curl "$SUBURL")
[ -n "$BODY" ] || { echo "sub bo'sh: $SUBURL"; exit 1; }
python3 - "$BODY" <<'PY' > /tmp/gego_link6.env
import sys, base64, urllib.parse as u
b = sys.argv[1].strip()
txt = b if 'vless://' in b else base64.b64decode(b + '=' * (-len(b) % 4)).decode()
link = [l for l in txt.splitlines() if l.startswith('vless://')][0]
x = u.urlsplit(link); q = dict(u.parse_qsl(x.query))
for k, v in (("UUID", x.username), ("PORT", x.port), ("SNI", q.get("sni", "")), ("PBK", q.get("pbk", "")), ("SID", q.get("sid", "")), ("FLOW", q.get("flow", ""))):
    print(f'{k}="{v}"')
PY
. /tmp/gego_link6.env
GOOD=""
n=0
for FP in firefox safari ios android edge random randomized chrome; do
  n=$((n+1)); PORTC=$((10830+n))
  cat > /tmp/gego_c6.json <<JSON
{"log":{"loglevel":"warning"},"inbounds":[{"listen":"127.0.0.1","port":$PORTC,"protocol":"socks","settings":{"udp":true}}],
 "outbounds":[{"protocol":"vless","settings":{"vnext":[{"address":"127.0.0.1","port":$PORT,"users":[{"id":"$UUID","encryption":"none","flow":"$FLOW"}]}]},
 "streamSettings":{"network":"tcp","security":"reality","realitySettings":{"serverName":"$SNI","fingerprint":"$FP","publicKey":"$PBK","shortId":"$SID","spiderX":""}}}]}
JSON
  docker rm -f gego-d6 >/dev/null 2>&1
  docker run -d --rm --name gego-d6 --network host -v /tmp/gego_c6.json:/c.json:ro --entrypoint sh gozargah/marzban:latest \
    -c 'exec $(command -v xray || echo /usr/local/bin/xray) run -c /c.json' >/dev/null
  sleep 2
  R=$(curl -s --max-time 10 --socks5-hostname 127.0.0.1:$PORTC https://api.ipify.org)
  docker rm -f gego-d6 >/dev/null 2>&1
  echo "fingerprint=$FP -> '${R:-YOQ}'"
  if [ -n "$R" ] && [ -z "$GOOD" ]; then GOOD=$FP; fi
done
curl -s -X DELETE -H "$AUTH" $API/api/user/dtest6 >/dev/null
echo
if [ -n "$GOOD" ]; then
  echo "✅ Ishlaydigan fingerprint: $GOOD — Marzban'ga o'rnatilmoqda"
  curl -s -H "$AUTH" $API/api/hosts > /tmp/gego_h6.json
  python3 - "$GOOD" <<'PY'
import json, sys
h = json.load(open('/tmp/gego_h6.json'))
for t, lst in h.items():
    for x in lst: x["fingerprint"] = sys.argv[1]
json.dump(h, open('/tmp/gego_h6n.json', 'w'))
PY
  R=$(curl -s -o /dev/null -w '%{http_code}' -X PUT -H "$AUTH" -H 'Content-Type: application/json' --data @/tmp/gego_h6n.json $API/api/hosts)
  echo "   host yangilandi: HTTP $R (200 bo'lsa yaxshi). Endi ilovada kalitni qaytadan qo'shing."
else
  echo "❌ Hech bir fingerprint ishlamadi. Shu natijani menga yuboring."
fi
echo "=== TAYYOR"
