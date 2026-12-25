#!/usr/bin/env bash
# Botni, Mini App'ni, admin panelni va qisqa havolani (s.php) VPS'ga ko'chiradi: https://s.gegonet.uz:8443
# TALAB: Cloudflare'da gegonet.uz "Active" va SSL/TLS = Full. cf_ws.sh avval ishga tushirilgan bo'lsin.
# Ishga tushirish:  curl -fsSL <RAW-URL>/bot_move.sh | REF=<commit> bash
set -eu
export DEBIAN_FRONTEND=noninteractive
REF=${REF:-claude/gegovpn-admin}; HOSTN=${HOSTN:-s.gegonet.uz}; PORT=8443
PUBLIC="https://$HOSTN:$PORT"; WEB=/var/www/gegovpn; ENVF=/opt/marzban/.env
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
[ -f "$ENVF" ] || { echo "Marzban topilmadi"; exit 1; }
echo "1/7 Paketlar (nginx, php-fpm)..."
apt-get update -y >/dev/null 2>&1 || true
apt-get install -y nginx php-fpm php-sqlite3 php-curl php-mbstring sqlite3 openssl >/dev/null 2>&1 || { echo "apt xato"; exit 1; }
SOCK=$(ls /run/php/php*-fpm.sock 2>/dev/null | head -1); [ -n "$SOCK" ] || { systemctl restart php*-fpm; sleep 2; SOCK=$(ls /run/php/php*-fpm.sock | head -1); }
echo "   php-fpm: $SOCK"
echo "2/7 Kodni yuklash ($REF)..."
T=$(mktemp -d); curl -fsSL "https://codeload.github.com/Abdulaziz0196/Abdulaziz/tar.gz/$REF" -o $T/c.tgz
tar -xzf $T/c.tgz -C $T --wildcards '*/gegovpn-php/*' --strip-components=2
mkdir -p $WEB/data
FIRST=0; [ -f $WEB/inc/config.php ] && cp $WEB/inc/config.php $T/config.keep || FIRST=1
cp -a $T/. $WEB/ 2>/dev/null; rm -f $WEB/c.tgz
[ -f $T/config.keep ] && cp $T/config.keep $WEB/inc/config.php
mkdir -p $WEB/dl; T2=$(mktemp -d)
tar -xzf $T/c.tgz -C $T2 --wildcards '*/docs/gegovpn/*' --strip-components=3 2>/dev/null && cp -a $T2/. $WEB/dl/ || echo "   (yuklab olish sayti topilmadi)"
rm -rf $T2 $T
if [ -f /root/gegovpn-data.tgz ] && [ ! -f $WEB/data/.imported ]; then tar -xzf /root/gegovpn-data.tgz -C $WEB/ && touch $WEB/data/.imported && echo "   eski baza ko'chirildi"; fi
echo "3/7 Sozlamalar..."
if [ "$FIRST" = 1 ]; then
  exec 3</dev/tty
  read -r -s -p "   Bot tokeni (@BotFather): " BT <&3; echo
  read -r -p "   Admin Telegram ID: " AID <&3
  read -r -p "   Humo karta raqami (bo'sh = keyinroq): " HC <&3
  read -r -p "   Humo egasi ismi: " HO <&3
  read -r -p "   Uzcard raqami: " UC <&3
  read -r -p "   Rossiya karta raqami: " RC <&3
  read -r -p "   Rossiya karta egasi: " RO <&3
  MU=$(get SUDO_USERNAME); MP=$(get SUDO_PASSWORD); WS=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)
  BT="$BT" AID="$AID" HC="$HC" HO="$HO" UC="$UC" RC="$RC" RO="$RO" MU="$MU" MP="$MP" WS="$WS" PUBLIC="$PUBLIC" python3 - $WEB/inc/config.php <<'PY'
import os, re, sys
f = sys.argv[1]; s = open(f, encoding="utf-8").read()
q = lambda v: "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'"
vals = {"bot_token": q(os.environ["BT"]), "admin_ids": "[" + str(int(os.environ["AID"] or 0)) + "]", "public_url": q(os.environ["PUBLIC"]),
 "humo_card": q(os.environ["HC"]), "humo_owner": q(os.environ["HO"]), "uz_card": q(os.environ["UC"]), "ru_card": q(os.environ["RC"]), "ru_owner": q(os.environ["RO"]),
 "marzban_url": q("http://127.0.0.1:8000"), "marzban_user": q(os.environ["MU"]), "marzban_pass": q(os.environ["MP"]),
 "marzban_inbounds": "['VLESS TCP REALITY', 'VLESS WS CF']", "webhook_secret": q(os.environ["WS"])}
for k, v in vals.items():
    s, n = re.subn(r"^(\s*'%s'\s*=>\s*)(.+?)(,)(\s*//.*)?$" % k, lambda m: m.group(1) + v + m.group(3) + (m.group(4) or ""), s, count=1, flags=re.M)
    if n != 1: sys.exit("config: topilmadi " + k)
open(f, "w", encoding="utf-8").write(s)
PY
else echo "   mavjud config.php saqlandi"; fi
# eski konfig bo'lsa ham ichki Marzban va ikkala kirish
sed -i "s#'marzban_url'\s*=>\s*'[^']*'#'marzban_url'  => 'http://127.0.0.1:8000'#; s#'public_url'\s*=>\s*'[^']*'#'public_url'   => '$PUBLIC'#; s#'marzban_inbounds'\s*=>\s*\[[^]]*\]#'marzban_inbounds' => ['VLESS TCP REALITY', 'VLESS WS CF']#" $WEB/inc/config.php
chown -R www-data:www-data $WEB; chmod 750 $WEB/inc; chmod 640 $WEB/inc/config.php; chmod 770 $WEB/data
echo "4/7 nginx ($HOSTN:$PORT)..."
mkdir -p /var/lib/marzban/certs
[ -f /var/lib/marzban/certs/cf.crt ] || openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$HOSTN" -keyout /var/lib/marzban/certs/cf.key -out /var/lib/marzban/certs/cf.crt >/dev/null 2>&1
cat > /etc/nginx/conf.d/gego_app.conf <<CONF
server {
    listen $PORT ssl;
    listen 80;
    server_name $HOSTN;
    ssl_certificate /var/lib/marzban/certs/cf.crt;
    ssl_certificate_key /var/lib/marzban/certs/cf.key;
    root $WEB;
    index index.html;
    client_max_body_size 8m;
    location ~ ^/(inc|data|tests|server)/ { return 404; }
    location ~ /\. { return 404; }
    location ~ \.php\$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:$SOCK;
    }
    location / { try_files \$uri \$uri/ =404; }
}
CONF
nginx -t && systemctl reload nginx
command -v ufw >/dev/null && ufw allow $PORT/tcp >/dev/null || true
echo "5/7 Cron va zaxira..."
cat > /etc/cron.d/gegovpn <<CRON
*/30 * * * * www-data php $WEB/cron.php >/dev/null 2>&1
CRON
mkdir -p /root/backups
cat > /etc/cron.daily/gegovpn-backup <<'BK'
#!/bin/sh
D=/root/backups; mkdir -p $D; N=$(date +%Y%m%d)
tar -czf $D/bot-$N.tgz -C /var/www/gegovpn data inc/config.php 2>/dev/null
[ -f /var/lib/marzban/db.sqlite3 ] && sqlite3 /var/lib/marzban/db.sqlite3 ".backup '$D/marzban-$N.sqlite3'" 2>/dev/null
find $D -type f -mtime +14 -delete
BK
chmod +x /etc/cron.daily/gegovpn-backup
echo "6/7 Mahalliy tekshiruv..."
L=$(curl -sk --max-time 8 -H "Host: $HOSTN:$PORT" "https://127.0.0.1:$PORT/s.php?zzzzzzz" | head -c 60)
echo "   s.php: $L"
echo "7/7 Cloudflare orqali tekshiruv..."
P=$(curl -s --max-time 12 "$PUBLIC/s.php?zzzzzzz" | head -c 60)
echo "   $PUBLIC -> $P"
if echo "$P" | grep -q "kod topilmadi"; then
  curl -sk --max-time 25 -H "Host: $HOSTN:$PORT" "https://127.0.0.1:$PORT/setup.php" | sed 's/<[^>]*>/ /g' | tr -s ' \n' | head -c 700; echo
  sed -i "s#'site_url'\s*=>\s*'[^']*'#'site_url'     => '$PUBLIC/dl/'#" $WEB/inc/config.php
  echo "✅ Bot VPS'ga o'tdi (webhook yangilandi). Eski hostingdagi botni endi o'chirsangiz bo'ladi."
  echo "   Mini App: $PUBLIC/   Admin: $PUBLIC/admin.html   Yuklab olish sayti: $PUBLIC/dl/"
else
  echo "⚠️ Cloudflare orqali hali ochilmadi (Active emas yoki SSL/TLS=Full emas). Webhook ESKI joyda qoldi, bot ishlashda davom etadi."
  echo "   Cloudflare tayyor bo'lgach shu buyruqni qayta ishga tushiring."
fi
