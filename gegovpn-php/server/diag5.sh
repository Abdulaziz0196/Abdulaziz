#!/usr/bin/env bash
# Tashxis 5: Xray'ning o'z jurnali (error.log) + ikki variant: flow bilan va flow'siz
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
ENVF=/opt/marzban/.env; XC=/var/lib/marzban/xray_config.json
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
U=$(get SUDO_USERNAME); P=$(get SUDO_PASSWORD); API=http://127.0.0.1:8000
waitapi() { for i in $(seq 1 40); do T=$(curl -s --max-time 5 -d "username=$U&password=$P" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p'); [ -n "$T" ] && return 0; sleep 3; done; return 1; }
cp $XC /root/xray_config.backup5.json
python3 - <<PY
import json
c = json.load(open("$XC"))
c["log"] = {"loglevel": "debug", "access": "/var/lib/marzban/access.log", "error": "/var/lib/marzban/error.log"}
json.dump(c, open("$XC", "w"), indent=2)
PY
rm -f /var/lib/marzban/error.log /var/lib/marzban/access.log
(docker compose restart >/dev/null 2>&1 || docker-compose restart >/dev/null 2>&1)
waitapi || { echo "Marzban ishga tushmadi"; cp /root/xray_config.backup5.json $XC; exit 1; }
AUTH="Authorization: Bearer $T"
mkuser() {  # $1=ism $2=flow ('' bo'lsa flow yo'q)
  curl -s -X DELETE -H "$AUTH" $API/api/user/$1 >/dev/null
  if [ -n "$2" ]; then PX="{\"vless\":{\"flow\":\"$2\"}}"; else PX='{"vless":{}}'; fi
  RES=$(curl -s -H "$AUTH" -H 'Content-Type: application/json' \
   -d "{\"username\":\"$1\",\"status\":\"active\",\"data_limit\":0,\"proxies\":$PX,\"inbounds\":{\"vless\":[\"VLESS TCP REALITY\"]}}" $API/api/user)
  SUB=$(echo "$RES" | sed -n 's/.*"subscription_url":"\([^"]*\)".*/\1/p')
  SUBURL=$(echo "$SUB" | sed -E "s#^https?://[^/]+#$API#")
  sleep 4
  BODY=$(curl -s --max-time 10 -A curl "$SUBURL")
  python3 - "$BODY" <<'PY' > /tmp/gego_link5.env
import sys, base64, urllib.parse as u
b = sys.argv[1].strip()
txt = b if 'vless://' in b else base64.b64decode(b + '=' * (-len(b) % 4)).decode()
link = [l for l in txt.splitlines() if l.startswith('vless://')][0]
x = u.urlsplit(link); q = dict(u.parse_qsl(x.query))
for k, v in (("UUID", x.username), ("PORT", x.port), ("SNI", q.get("sni", "")), ("FP", q.get("fp", "")),
             ("PBK", q.get("pbk", "")), ("SID", q.get("sid", "")), ("FLOW", q.get("flow", ""))):
    print(f'{k}="{v}"')
PY
  . /tmp/gego_link5.env
}
run() {  # $1=sarlavha $2=port
  cat > /tmp/gego_c5.json <<JSON
{"log":{"loglevel":"warning"},"inbounds":[{"listen":"127.0.0.1","port":$2,"protocol":"socks","settings":{"udp":true}}],
 "outbounds":[{"protocol":"vless","settings":{"vnext":[{"address":"127.0.0.1","port":$PORT,"users":[{"id":"$UUID","encryption":"none","flow":"$FLOW"}]}]},
 "streamSettings":{"network":"tcp","security":"reality","realitySettings":{"serverName":"$SNI","fingerprint":"$FP","publicKey":"$PBK","shortId":"$SID","spiderX":""}}}]}
JSON
  docker rm -f gego-d5 >/dev/null 2>&1
  docker run -d --rm --name gego-d5 --network host -v /tmp/gego_c5.json:/c.json:ro --entrypoint sh gozargah/marzban:latest \
    -c 'exec $(command -v xray || echo /usr/local/bin/xray) run -c /c.json' >/dev/null
  sleep 3
  R=$(curl -s --max-time 15 --socks5-hostname 127.0.0.1:$2 https://api.ipify.org)
  echo "=== $1 (flow='${FLOW}'): natija = '${R:-YOQ}'"
  docker rm -f gego-d5 >/dev/null 2>&1
}
mkuser d5a xtls-rprx-vision; run "A: flow bilan" 10821
mkuser d5b "";               run "B: flow'siz" 10822
echo "--- XRAY SERVER xato jurnali (error.log):"
grep -iE "vless|reality|invalid|reject|user|fail" /var/lib/marzban/error.log | grep -v "api\b" | tail -12 | cut -c1-240
echo "--- (agar bo'sh bo'lsa, oxirgi 8 qator):"
tail -8 /var/lib/marzban/error.log | cut -c1-240
curl -s -X DELETE -H "$AUTH" $API/api/user/d5a >/dev/null; curl -s -X DELETE -H "$AUTH" $API/api/user/d5b >/dev/null
cp /root/xray_config.backup5.json $XC
(docker compose restart >/dev/null 2>&1 || docker-compose restart >/dev/null 2>&1)
echo "=== TAYYOR (sozlama qaytarildi)"
