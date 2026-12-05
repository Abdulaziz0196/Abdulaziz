#!/usr/bin/env bash
# GegoVPN: serverni yakunlash va TO'LIQ tekshirish. VPS'da root bilan ishga tushiring.
#  1) server nomi bayroq bilan (ilovada «🇩🇪 Germaniya» ko'rinadi)  2) obuna nomi «GegoVPN»
#  3) haqiqiy mijoz kabi ulanib ko'radi (Reality) va natijani aytadi
cd /opt/marzban 2>/dev/null || { echo "❌ /opt/marzban topilmadi"; exit 1; }
ENVF=/opt/marzban/.env
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
U=$(get SUDO_USERNAME); P=$(get SUDO_PASSWORD)
IP=$(get XRAY_SUBSCRIPTION_URL_PREFIX | sed -E 's#^https?://##; s#[:/].*$##')
IMG=gozargah/marzban:latest
API=http://127.0.0.1:8000
COUNTRY_FLAG="🇩🇪"; COUNTRY_NAME="Germaniya"

echo "==> 1/4 Obuna nomi"
grep -q '^SUB_PROFILE_TITLE=' "$ENVF" || echo 'SUB_PROFILE_TITLE="GegoVPN"' >> "$ENVF"
grep -q '^SUB_UPDATE_INTERVAL=' "$ENVF" || echo 'SUB_UPDATE_INTERVAL=12' >> "$ENVF"
(docker compose restart >/dev/null 2>&1 || docker-compose restart >/dev/null 2>&1)
T=""
for i in $(seq 1 40); do
  T=$(curl -s --max-time 5 -d "username=$U&password=$P" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
  [ -n "$T" ] && break; sleep 3
done
[ -n "$T" ] || { echo "❌ Marzban javob bermadi"; docker logs --tail 20 marzban-marzban-1 2>&1 | cut -c1-200; exit 1; }
AUTH="Authorization: Bearer $T"

echo "==> 2/4 Server nomi va manzili ($COUNTRY_FLAG $COUNTRY_NAME, $IP)"
curl -s -H "$AUTH" $API/api/hosts > /tmp/gego_hosts.json
python3 - "$IP" "$COUNTRY_FLAG $COUNTRY_NAME" <<'PY'
import json, sys
ip, remark = sys.argv[1], sys.argv[2]
h = json.load(open('/tmp/gego_hosts.json'))
tags = list(h.keys()) or ["VLESS TCP REALITY"]
base = {"remark": remark, "address": ip, "port": None, "sni": None, "host": None, "path": None, "security": "inbound_default",
        "alpn": "", "fingerprint": "chrome", "allowinsecure": None, "is_disabled": False, "mux_enable": False,
        "fragment_setting": None, "noise_setting": None, "random_user_agent": False, "use_sni_as_host": False}
out = {}
for t in tags:
    lst = h.get(t) or [dict(base)]
    for x in lst:
        x.update({"remark": remark, "address": ip, "fingerprint": "chrome", "is_disabled": False})
    out[t] = lst
json.dump(out, open('/tmp/gego_hosts_new.json', 'w'))
PY
R=$(curl -s -o /dev/null -w '%{http_code}' -X PUT -H "$AUTH" -H 'Content-Type: application/json' --data @/tmp/gego_hosts_new.json $API/api/hosts)
[ "$R" = "200" ] && echo "   ok" || echo "   ⚠️ host yangilanmadi (HTTP $R) — davom etamiz"

echo "==> 3/4 Sinov foydalanuvchi va havola"
curl -s -X DELETE -H "$AUTH" $API/api/user/finish1 >/dev/null
RES=$(curl -s -H "$AUTH" -H 'Content-Type: application/json' \
 -d '{"username":"finish1","status":"active","data_limit":0,"proxies":{"vless":{"flow":"xtls-rprx-vision"}},"inbounds":{"vless":["VLESS TCP REALITY"]}}' $API/api/user)
SUB=$(echo "$RES" | sed -n 's/.*"subscription_url":"\([^"]*\)".*/\1/p')
case "$SUB" in http*) SUBURL="$SUB";; *) SUBURL="$API$SUB";; esac
SUBURL=$(echo "$SUBURL" | sed -E "s#^https?://[^/]+#$API#")
BODY=$(curl -s --max-time 10 -A "curl" "$SUBURL")
python3 - "$BODY" > /tmp/gego_client.json <<'PY'
import sys, json, base64, urllib.parse as u
b = sys.argv[1].strip()
txt = b if 'vless://' in b else base64.b64decode(b + '=' * (-len(b) % 4)).decode()
link = [l for l in txt.splitlines() if l.startswith('vless://')][0]
x = u.urlsplit(link); q = dict(u.parse_qsl(x.query))
print(json.dumps({"log": {"loglevel": "warning"},
 "inbounds": [{"listen": "127.0.0.1", "port": 10808, "protocol": "socks", "settings": {"udp": True}}],
 "outbounds": [{"protocol": "vless", "settings": {"vnext": [{"address": x.hostname, "port": x.port,
   "users": [{"id": x.username, "encryption": "none", "flow": q.get("flow", "")}]}]},
   "streamSettings": {"network": "tcp", "security": "reality", "realitySettings": {
     "serverName": q.get("sni", ""), "fingerprint": q.get("fp", "chrome"), "publicKey": q.get("pbk", ""),
     "shortId": q.get("sid", ""), "spiderX": ""}}}]}))
PY
if [ ! -s /tmp/gego_client.json ]; then echo "❌ Havola olinmadi. Marzban javobi:"; echo "$BODY" | head -c 300; echo; exit 1; fi
echo "   havola: $(python3 -c "import json;d=json.load(open('/tmp/gego_client.json'))['outbounds'][0];print(d['settings']['vnext'][0]['address'],d['streamSettings']['realitySettings']['serverName'])")"

echo "==> 4/4 Haqiqiy ulanish sinovi (Reality)"
echo -n "   Reality saytiga (microsoft) VPS'dan chiqish: "; curl -s -o /dev/null -m 8 -w '%{http_code}\n' https://www.microsoft.com
docker rm -f gego-selftest >/dev/null 2>&1
docker run -d --rm --name gego-selftest --network host -v /tmp/gego_client.json:/c.json:ro --entrypoint sh $IMG \
  -c 'exec $(command -v xray || echo /usr/local/bin/xray) run -c /c.json' >/dev/null
sleep 4
OUTIP=$(curl -s --max-time 20 --socks5-hostname 127.0.0.1:10808 https://api.ipify.org)
docker logs --tail 5 gego-selftest 2>&1 | cut -c1-200
docker rm -f gego-selftest >/dev/null 2>&1
curl -s -X DELETE -H "$AUTH" $API/api/user/finish1 >/dev/null
echo
if [ "$OUTIP" = "$IP" ]; then
  echo "✅✅✅ ULANISH ISHLAYDI: tunnel orqali chiqish IP = $OUTIP"
else
  echo "❌ Tunnel ishlamadi (javob: '${OUTIP:-yoq}'). Shu matnni (yuqoridagi xatolar bilan) yuboring."
fi
