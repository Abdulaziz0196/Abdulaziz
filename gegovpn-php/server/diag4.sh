#!/usr/bin/env bash
# Tashxis 4: nega Reality ulanishi darhol rad etiladi? Ochiq kalitni solishtiradi va ikki tomonning jurnalini ko'rsatadi
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
ENVF=/opt/marzban/.env; XC=/var/lib/marzban/xray_config.json
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
U=$(get SUDO_USERNAME); P=$(get SUDO_PASSWORD); API=http://127.0.0.1:8000
waitapi() { for i in $(seq 1 40); do T=$(curl -s --max-time 5 -d "username=$U&password=$P" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p'); [ -n "$T" ] && return 0; sleep 3; done; return 1; }
echo "--- Xray jurnal darajasi: info (vaqtincha)"
cp $XC /root/xray_config.backup.json
sed -i 's/"loglevel": *"warning"/"loglevel": "info"/' $XC
(docker compose restart >/dev/null 2>&1 || docker-compose restart >/dev/null 2>&1)
waitapi || { echo "Marzban ishga tushmadi"; cp /root/xray_config.backup.json $XC; exit 1; }
AUTH="Authorization: Bearer $T"
curl -s -X DELETE -H "$AUTH" $API/api/user/diag4 >/dev/null
RES=$(curl -s -H "$AUTH" -H 'Content-Type: application/json' \
 -d '{"username":"diag4","status":"active","data_limit":0,"proxies":{"vless":{"flow":"xtls-rprx-vision"}},"inbounds":{"vless":["VLESS TCP REALITY"]}}' $API/api/user)
SUB=$(echo "$RES" | sed -n 's/.*"subscription_url":"\([^"]*\)".*/\1/p')
SUBURL=$(echo "$SUB" | sed -E "s#^https?://[^/]+#$API#")
sleep 4
BODY=$(curl -s --max-time 10 -A curl "$SUBURL")
python3 - "$BODY" <<'PY' > /tmp/gego_link.env
import sys, base64, urllib.parse as u, json
b = sys.argv[1].strip()
txt = b if 'vless://' in b else base64.b64decode(b + '=' * (-len(b) % 4)).decode()
link = [l for l in txt.splitlines() if l.startswith('vless://')][0]
x = u.urlsplit(link); q = dict(u.parse_qsl(x.query))
for k, v in (("UUID", x.username), ("HOST", x.hostname), ("PORT", x.port), ("SNI", q.get("sni", "")), ("FP", q.get("fp", "")),
             ("PBK", q.get("pbk", "")), ("SID", q.get("sid", "")), ("FLOW", q.get("flow", "")), ("SEC", q.get("security", "")), ("TYPE", q.get("type", ""))):
    print(f'{k}="{v}"')
PY
. /tmp/gego_link.env
PRIV=$(python3 -c "import json;print(json.load(open('$XC'))['inbounds'][0]['streamSettings']['realitySettings']['privateKey'])")
SRVSID=$(python3 -c "import json;print(','.join(json.load(open('$XC'))['inbounds'][0]['streamSettings']['realitySettings']['shortIds']))")
REALPBK=$(docker exec marzban-marzban-1 xray x25519 -i "$PRIV" 2>&1 | grep -iE "public|password" | head -1 | awk '{print $NF}')
echo "--- havoladagi parametrlar: $SEC/$TYPE sni=$SNI fp=$FP flow=$FLOW sid=$SID"
echo "--- serverdagi shortId: $SRVSID"
echo "--- ochiq kalit (havolada): $PBK"
echo "--- ochiq kalit (haqiqiy):  $REALPBK"
[ "$PBK" = "$REALPBK" ] && echo "    -> kalitlar MOS" || echo "    -> ❌ kalitlar MOS EMAS (shu muammo!)"
cat > /tmp/gego_c4.json <<JSON
{"log":{"loglevel":"debug"},"inbounds":[{"listen":"127.0.0.1","port":10815,"protocol":"socks","settings":{"udp":true}}],
 "outbounds":[{"protocol":"vless","settings":{"vnext":[{"address":"127.0.0.1","port":$PORT,"users":[{"id":"$UUID","encryption":"none","flow":"$FLOW"}]}]},
 "streamSettings":{"network":"tcp","security":"reality","realitySettings":{"serverName":"$SNI","fingerprint":"$FP","publicKey":"$PBK","shortId":"$SID","spiderX":""}}}]}
JSON
docker rm -f gego-d4 >/dev/null 2>&1
docker run -d --rm --name gego-d4 --network host -v /tmp/gego_c4.json:/c.json:ro --entrypoint sh gozargah/marzban:latest \
  -c 'exec $(command -v xray || echo /usr/local/bin/xray) run -c /c.json' >/dev/null
sleep 3
R=$(curl -s --max-time 15 --socks5-hostname 127.0.0.1:10815 https://api.ipify.org)
echo "--- ulanish natijasi: '${R:-YOQ}'"
echo "--- MIJOZ jurnali (muhim qatorlar):"
docker logs gego-d4 2>&1 | grep -iE "reality|invalid|EOF|reset|refused|verify|error|fail|handshake" | grep -v "proxyman/inbound" | tail -8 | cut -c1-230
docker rm -f gego-d4 >/dev/null 2>&1
echo "--- SERVER jurnali (muhim qatorlar):"
docker logs --tail 300 marzban-marzban-1 2>&1 | grep -iE "reality|vless|invalid|rejected|fail|user id|processed" | grep -v "HTTP/1.1\|api/" | tail -8 | cut -c1-230
curl -s -X DELETE -H "$AUTH" $API/api/user/diag4 >/dev/null
cp /root/xray_config.backup.json $XC
(docker compose restart >/dev/null 2>&1 || docker-compose restart >/dev/null 2>&1)
echo "=== TAYYOR (jurnal darajasi qaytarildi)"
