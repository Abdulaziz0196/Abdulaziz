#!/usr/bin/env bash
# VPN yoqilganda Mini App (ru.gegonet.uz) ochilishi uchun. GERMANIYA serverida ishga tushiriladi.
# Sabab: VPN trafigi Germaniyadan chiqadi, Germaniya esa Rossiya serveriga (ru.gegonet.uz) ulana olmaydi.
# Yechim: Germaniya o'zi ham ru.gegonet.uz ni (haqiqiy SSL bilan) beradi va Xray bu domenni ichkariga yo'naltiradi.
set -u
export DEBIAN_FRONTEND=noninteractive
DOM=ru.gegonet.uz; WEB=/var/www/gegovpn; ACME=/var/www/acme; PORT=8443
APPC=/etc/nginx/conf.d/gego_app.conf; XC=/var/lib/marzban/xray_config.json
echo "1/6 Tekshiruv: Germaniya -> $DOM"
C=$(curl -s -m 10 -o /dev/null -w '%{http_code}' https://$DOM/ || true)
echo "   javob: $C (000 = bloklangan)"
[ -f "$APPC" ] || { echo "❌ $APPC topilmadi"; exit 1; }
[ -f "$XC" ] || { echo "❌ $XC topilmadi"; exit 1; }
SOCK=$(ls /run/php/php*-fpm.sock 2>/dev/null | head -1)
echo "2/6 certbot o'rnatish..."
command -v certbot >/dev/null || apt-get install -y certbot >/dev/null 2>&1 || { apt-get update -y >/dev/null 2>&1; apt-get install -y certbot >/dev/null 2>&1; }
command -v certbot >/dev/null || { echo "❌ certbot o'rnatilmadi"; exit 1; }
mkdir -p $ACME/.well-known/acme-challenge
echo "3/6 nginx: tasdiqlash yo'li..."
if ! grep -q acme-challenge "$APPC"; then
  cp "$APPC" /root/gego_app.conf.bak
  sed -i "0,/client_max_body_size 8m;/s##client_max_body_size 8m;\n    location ^~ /.well-known/acme-challenge/ { root $ACME; default_type text/plain; }#" "$APPC"
fi
nginx -t >/dev/null 2>&1 && systemctl reload nginx || { echo "❌ nginx xato"; nginx -t; exit 1; }
echo "4/6 SSL sertifikat ($DOM)..."
if [ ! -f /etc/letsencrypt/live/$DOM/fullchain.pem ]; then
  certbot certonly --webroot -w $ACME -d $DOM --agree-tos --register-unsafely-without-email -n --deploy-hook "systemctl reload nginx" || { echo "❌ sertifikat olinmadi"; exit 1; }
fi
cat > /etc/nginx/conf.d/gego_ru.conf <<CONF
server {
    listen $PORT ssl;
    server_name $DOM;
    ssl_certificate /etc/letsencrypt/live/$DOM/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOM/privkey.pem;
    root $WEB;
    index index.html;
    client_max_body_size 8m;
    location ~ ^/(inc|data|tests|server)/ { return 404; }
    location ~ /\. { return 404; }
    location ~ \.php\$ {
        include snippets/fastcgi-php.conf;
        fastcgi_param HTTPS on;
        fastcgi_pass unix:$SOCK;
    }
    location / { try_files \$uri \$uri/ =404; }
}
CONF
nginx -t >/dev/null 2>&1 && systemctl reload nginx || { echo "❌ nginx xato"; nginx -t; rm -f /etc/nginx/conf.d/gego_ru.conf; exit 1; }
sleep 3
L=$(curl -s -m 10 -o /dev/null -w '%{http_code}' --resolve $DOM:$PORT:127.0.0.1 https://$DOM:$PORT/ || true)
if [ "$L" != 200 ]; then
  echo "   sertifikatsiz: $(curl -sk -m 10 -o /dev/null -w '%{http_code}' --resolve $DOM:$PORT:127.0.0.1 https://$DOM:$PORT/)"
  curl -sv -m 10 -o /dev/null --resolve $DOM:$PORT:127.0.0.1 https://$DOM:$PORT/ 2>&1 | grep -iE 'subject|issuer|error|fail' | head -5
  ss -ltnp | grep ":$PORT "
fi
echo "   Germaniyadagi nusxa: $L (200 bo'lishi kerak)"
echo "5/6 Xray: $DOM -> ichki nusxa..."
cp "$XC" "$XC.bak.$(date +%s)"
python3 - "$XC" "$DOM" "$PORT" <<'PY'
import json, sys
f, dom, port = sys.argv[1], sys.argv[2], sys.argv[3]
c = json.load(open(f))
ob = [o for o in c.get("outbounds", []) if o.get("tag") != "ru-local"]
ob.append({"tag": "ru-local", "protocol": "freedom", "settings": {"redirect": "127.0.0.1:" + port}})
c["outbounds"] = ob
r = c.setdefault("routing", {})
rules = [x for x in r.get("rules", []) if x.get("outboundTag") != "ru-local"]
rules.insert(0, {"type": "field", "domain": ["full:" + dom], "port": "443", "outboundTag": "ru-local"})
r["rules"] = rules
for i in c.get("inbounds", []):
    if i.get("protocol") == "vless":
        s = i.setdefault("sniffing", {}); s["enabled"] = True
        d = set(s.get("destOverride", [])); d.update(["http", "tls"]); s["destOverride"] = sorted(d)
json.dump(c, open(f, "w"), indent=2)
PY
cd /opt/marzban && (docker compose restart marzban >/dev/null 2>&1 || docker-compose restart marzban >/dev/null 2>&1)
sleep 8
echo "6/6 Natija:"
docker ps --format '{{.Names}} {{.Status}}' | grep -i marzban
ss -ltn | grep -q ':2053 ' && echo "   VPN 2053: OK" || echo "   ❌ 2053 ishlamayapti"
[ "$L" = 200 ] && echo "Tayyor ✅ Endi iPhone'da VPN yoqib Mini App'ni oching." || echo "⚠️ Germaniyadagi nusxa 200 bermadi, skrinshot yuboring."
