#!/usr/bin/env bash
# Narda'ni VPS'ga o'rnatadi: https://gegonet.uz/narda/  (zaxira: https://s.gegonet.uz:8443/narda/)
# Ishga tushirish (VPS'da, root):
#   curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/<BRANCH>/narda/deploy.sh | REF=<BRANCH> bash
# Qayta ishga tushirish xavfsiz — yangilash uchun ham shu buyruq.
set -eu
REF=${REF:-main}
WEB=/var/www/narda
DOM=${DOM:-gegonet.uz}
PORT=${PORT:-8443}
ADMINS=${ADMINS:-abu_usrri}   # admin login(lar)i, vergul bilan
CERT=/var/lib/marzban/certs/cf.crt; KEY=/var/lib/marzban/certs/cf.key

echo "1/4 nginx va PHP..."
NEED=""
command -v nginx >/dev/null || NEED="$NEED nginx"
ls /run/php/php*-fpm.sock >/dev/null 2>&1 || NEED="$NEED php-fpm"
dpkg -s php-mbstring >/dev/null 2>&1 || NEED="$NEED php-mbstring"   # api.php mb_* funksiyalarini ishlatadi
if [ -n "$NEED" ]; then
  apt-get update -y >/dev/null 2>&1 || true
  DEBIAN_FRONTEND=noninteractive apt-get install -y $NEED >/dev/null
  systemctl restart 'php*-fpm' 2>/dev/null || true; sleep 1
fi
SOCK=$(ls /run/php/php*-fpm.sock 2>/dev/null | head -1)
[ -n "$SOCK" ] || { systemctl restart 'php*-fpm' 2>/dev/null || true; sleep 2; SOCK=$(ls /run/php/php*-fpm.sock | head -1); }
echo "   php-fpm: $SOCK"
mkdir -p /var/lib/narda && chown www-data:www-data /var/lib/narda && chmod 770 /var/lib/narda

echo "2/4 Fayllarni yuklash ($REF)..."
T=$(mktemp -d)
curl -fsSL "https://codeload.github.com/Abdulaziz0196/Abdulaziz/tar.gz/$REF" -o "$T/c.tgz"
mkdir -p "$T/x"
tar -xzf "$T/c.tgz" -C "$T/x" --wildcards '*/narda/*' --strip-components=2
rm -rf "$T/x/tests" "$T/x/deploy.sh" "$T/x/data"
mkdir -p "$WEB"
rm -rf "$WEB.new"; cp -a "$T/x" "$WEB.new"
rm -rf "$WEB.old"; [ -d "$WEB" ] && mv "$WEB" "$WEB.old"; mv "$WEB.new" "$WEB"
chown -R www-data:www-data "$WEB" 2>/dev/null || true
rm -rf "$T"

echo "3/4 nginx sozlamasi..."
cat > /etc/nginx/snippets/narda.conf <<CONF
location = /narda { return 301 /narda/; }
location ^~ /narda/data/ { return 404; }
location = /narda/api.php {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $WEB/api.php;
    fastcgi_param NARDA_DATA /var/lib/narda;
    fastcgi_param NARDA_ADMINS "$ADMINS";
    fastcgi_pass unix:$SOCK;
}
location ^~ /narda/ {
    alias $WEB/;
    index index.html;
    try_files \$uri \$uri/ /narda/index.html;
    add_header Cache-Control "no-cache";
}
CONF

add_include() { # $1 = fayl: server_name qatoridan keyin include qo'shadi
  grep -q 'snippets/narda.conf' "$1" && return 0
  cp "$1" "/root/$(basename "$1").bak-narda"
  sed -i "0,/server_name[^;]*;/s//&\n    include snippets\/narda.conf;/" "$1"
}

DONE=0
# gegonet.uz uchun server bloki allaqachon bo'lsa — o'shanga qo'shamiz
for f in $(grep -rlE "server_name[^;]*[[:space:]]$DOM[[:space:];]" /etc/nginx/conf.d /etc/nginx/sites-enabled 2>/dev/null | grep -v narda_site || true); do
  add_include "$f"; echo "   qo'shildi: $f"; DONE=1
done
if [ "$DONE" = 0 ]; then
  [ -f "$CERT" ] || { mkdir -p "$(dirname "$CERT")"; openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$DOM" -keyout "$KEY" -out "$CERT" >/dev/null 2>&1; }
  cat > /etc/nginx/conf.d/narda_site.conf <<CONF
server {
    listen 80;
    listen $PORT ssl;
    server_name $DOM www.$DOM;
    ssl_certificate $CERT;
    ssl_certificate_key $KEY;
    include snippets/narda.conf;
    location = / { return 302 /narda/; }
}
CONF
  echo "   yangi server: /etc/nginx/conf.d/narda_site.conf ($DOM: 80 va $PORT)"
fi
# zaxira manzil: s.gegonet.uz:8443/narda/
[ -f /etc/nginx/conf.d/gego_app.conf ] && add_include /etc/nginx/conf.d/gego_app.conf

echo "4/4 Tekshirish..."
if nginx -t 2>/dev/null; then
  systemctl reload nginx
else
  echo "nginx xato — o'zgarishlar qaytarilmoqda"; nginx -t || true
  for b in /root/*.bak-narda; do [ -f "$b" ] && cp "$b" "/etc/nginx/conf.d/$(basename "$b" .bak-narda)"; done
  rm -f /etc/nginx/conf.d/narda_site.conf; nginx -t && systemctl reload nginx; exit 1
fi
command -v ufw >/dev/null && ufw allow "$PORT"/tcp >/dev/null 2>&1 || true
sleep 2   # nginx reload tugashini kutamiz
code=$(curl -sk -o /dev/null -w '%{http_code}' --resolve "$DOM:$PORT:127.0.0.1" "https://$DOM:$PORT/narda/" || true)
echo "   sayt ($DOM:$PORT/narda/): HTTP $code"
apic=$(curl -sk --resolve "$DOM:$PORT:127.0.0.1" -X POST -d '{"a":"state","room":"X"}' "https://$DOM:$PORT/narda/api.php" || true)
echo "   online server: $apic   (room_not_found = ishlayapti)"
echo
echo "TAYYOR ✅  Manzillar:"
echo "   https://$DOM/narda/      (Cloudflare Origin Rule kerak bo'lishi mumkin — README ga qarang)"
echo "   https://$DOM:$PORT/narda/"
[ -f /etc/nginx/conf.d/gego_app.conf ] && echo "   https://s.$DOM:8443/narda/"
