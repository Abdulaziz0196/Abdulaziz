#!/usr/bin/env bash
# Stickman Mahalla'ni VPS'ga o'rnatadi (nginx + php-fpm + SQLite), Cloudflare orqasida:
#   https://narda.gegonet.uz/      (Cloudflare -> Origin Rule -> VPS:8443)
# Ishga tushirish (VPS'da, root):
#   curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/<BRANCH>/stickman-mahalla/deploy.sh | DOM=narda.gegonet.uz REF=<BRANCH> bash
# Qayta ishga tushirish xavfsiz — yangilash uchun ham shu buyruq. Baza (data/) o'chmaydi.
# Narda o'yini bu domenda endi ishlamaydi (uning fayllari va bazasi diskda qoladi, hech narsa o'chirilmaydi).
set -eu
REF=${REF:-main}
DOM=${DOM:-narda.gegonet.uz}
PORT=${PORT:-8443}
WEB=${WEB:-/var/www/stickman}
CERT=${CERT:-/var/lib/marzban/certs/cf.crt}; KEY=${KEY:-/var/lib/marzban/certs/cf.key}
NGX=${NGX:-/etc/nginx}
CONF=$NGX/conf.d/stickman_site.conf
OLD=$NGX/conf.d/narda_site.conf          # Narda deploy.sh yaratgan, shu domen uchun server bloki
BAK=/root/narda_site.conf.bak-stickman
PKGSITE=$NGX/sites-enabled/$DOM.conf     # paketning o'z (port 80) sozlamasi — agar oldin ishga tushirilgan bo'lsa

echo "1/4 nginx, PHP va SQLite..."
NEED=""
command -v nginx >/dev/null || NEED="$NEED nginx"
ls /run/php/php*-fpm.sock >/dev/null 2>&1 || NEED="$NEED php-fpm"
dpkg -s php-sqlite3 >/dev/null 2>&1 || NEED="$NEED php-sqlite3"
dpkg -s php-mbstring >/dev/null 2>&1 || NEED="$NEED php-mbstring"
if [ -n "$NEED" ]; then
  apt-get update -y >/dev/null 2>&1 || true
  DEBIAN_FRONTEND=noninteractive apt-get install -y $NEED >/dev/null
  systemctl restart 'php*-fpm' 2>/dev/null || true; sleep 1
fi
SOCK=$(ls /run/php/php*-fpm.sock 2>/dev/null | head -1)
[ -n "$SOCK" ] || { systemctl restart 'php*-fpm' 2>/dev/null || true; sleep 2; SOCK=$(ls /run/php/php*-fpm.sock | head -1); }
echo "   php-fpm: $SOCK"

echo "2/4 Fayllarni yuklash (${SRC:-$REF})..."
T=$(mktemp -d); mkdir -p "$T/x"
if [ -n "${SRC:-}" ]; then
  cp -a "$SRC/." "$T/x/"                         # SRC=<site papkasi> — internetsiz o'rnatish uchun
else
  curl -fsSL "https://codeload.github.com/Abdulaziz0196/Abdulaziz/tar.gz/$REF" -o "$T/c.tgz"
  tar -xzf "$T/c.tgz" -C "$T/x" --wildcards '*/stickman-mahalla/site/*' --strip-components=3
fi
[ -f "$T/x/index.html" ] && [ -f "$T/x/api.php" ] || { echo "Xato: index.html/api.php topilmadi (REF=$REF to'g'rimi?)"; rm -rf "$T"; exit 1; }
rm -rf "$T/x/data"                               # bazaga tegmaymiz
mkdir -p "$WEB/data"
cp -a "$T/x/." "$WEB/"
chown -R www-data:www-data "$WEB" 2>/dev/null || true
chmod 755 "$WEB"; chmod 775 "$WEB/data"
rm -rf "$T"

echo "3/4 nginx sozlamasi..."
# Cloudflare ortida api.php cheklovlari (ro'yxatdan o'tish, chat) haqiqiy foydalanuvchi IP si bo'yicha ishlashi uchun
mkdir -p "$NGX/snippets"
RIP=$NGX/snippets/stickman-realip.conf
if nginx -V 2>&1 | grep -q http_realip_module; then
  CF=$( { curl -fsS --max-time 10 https://www.cloudflare.com/ips-v4; echo; curl -fsS --max-time 10 https://www.cloudflare.com/ips-v6; } 2>/dev/null | grep -E '^[0-9a-fA-F:.]+/[0-9]+$' || true)
  if [ "$(printf '%s\n' "$CF" | grep -c .)" -lt 10 ]; then
    CF="173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22 2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32"
  fi
  { echo "# Cloudflare ortidagi haqiqiy IP (CF-Connecting-IP)"; for r in $CF; do echo "set_real_ip_from $r;"; done; echo "real_ip_header CF-Connecting-IP;"; } > "$RIP"
else
  echo "# nginx'da realip moduli yo'q" > "$RIP"; echo "   OGOHLANTIRISH: realip moduli yo'q — hamma o'yinchi bitta IP bo'lib ko'rinadi"
fi

# shu domen uchun eski bloklarni chetga olamiz (to'qnashmasligi uchun); xato bo'lsa qaytariladi
MOVED_OLD=0; MOVED_PKG=""
if [ -f "$OLD" ] && grep -qE "server_name[^;]*[[:space:]]$DOM[[:space:];]" "$OLD"; then cp -a "$OLD" "$BAK"; rm -f "$OLD"; MOVED_OLD=1; echo "   eski Narda bloki olib tashlandi (zaxira nusxa: $BAK)"; fi
if [ -L "$PKGSITE" ] || [ -f "$PKGSITE" ]; then MOVED_PKG=$(readlink -f "$PKGSITE" 2>/dev/null || true); rm -f "$PKGSITE"; echo "   paketning eski port-80 sozlamasi o'chirildi (fayl sites-available'da turibdi)"; fi
[ -f "$CERT" ] || { mkdir -p "$(dirname "$CERT")"; openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$DOM" -keyout "$KEY" -out "$CERT" >/dev/null 2>&1; }

cat > "$CONF" <<CONF
server {
    listen 80;
    listen $PORT ssl;
    server_name $DOM;
    ssl_certificate $CERT;
    ssl_certificate_key $KEY;
    root $WEB;
    index index.html;
    client_max_body_size 2m;
    include snippets/stickman-realip.conf;

    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_types text/css text/javascript application/javascript application/json image/svg+xml application/manifest+json application/octet-stream model/gltf-binary;
    gzip_min_length 1024;

    # baza va maxfiy fayllar tashqariga ochilmasin
    location ^~ /data/ { return 404; }
    location ~ /\.(?!well-known) { return 404; }

    location = /sw.js { add_header Cache-Control "no-cache"; }
    # 3D modellar (Burj, Nest One, mashinalar): kamdan-kam o'zgaradi — brauzer 7 kun saqlasin
    location ^~ /models/ { expires 7d; }
    location = /index.html { add_header Cache-Control "no-cache"; }

    location ~ \.php\$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:$SOCK;
    }
    location / { try_files \$uri \$uri/ =404; }
}
CONF

OTHER=$(grep -rlE "server_name[^;]*[[:space:]]$DOM[[:space:];]" "$NGX/conf.d" "$NGX/sites-enabled" 2>/dev/null | grep -v "stickman_site" || true)
if [ -n "$OTHER" ]; then echo "   DIQQAT: $DOM uchun boshqa server bloklari ham bor (to'qnashishi mumkin):"; echo "$OTHER" | sed 's/^/     /'; fi

if nginx -t 2>/dev/null; then
  if systemctl is-active -q nginx 2>/dev/null; then systemctl reload nginx; else systemctl restart nginx; fi
else
  echo "nginx xato — o'zgarishlar qaytarilmoqda"; nginx -t || true
  rm -f "$CONF"
  [ "$MOVED_OLD" = 1 ] && cp -a "$BAK" "$OLD"
  [ -n "$MOVED_PKG" ] && [ -f "$MOVED_PKG" ] && ln -sf "$MOVED_PKG" "$PKGSITE"
  nginx -t && systemctl reload nginx; exit 1
fi
command -v ufw >/dev/null && ufw allow "$PORT"/tcp >/dev/null 2>&1 || true

echo "4/4 Tekshirish..."
sleep 2   # nginx reload tugashini kutamiz
R="--resolve $DOM:$PORT:127.0.0.1"
code=$(curl -sk -o /dev/null -w '%{http_code}' $R "https://$DOM:$PORT/" || true)
apic=$(curl -sk $R -X POST -d '{"a":"ping"}' "https://$DOM:$PORT/api.php" || true)
dcode=$(curl -sk -o /dev/null -w '%{http_code}' $R "https://$DOM:$PORT/data/" || true)
echo "   sayt:   HTTP $code            (200 = yaxshi)"
echo "   server: $apic   ({\"ok\":1,...} = yaxshi)"
echo "   baza yopiqligi: /data/ -> HTTP $dcode   (404 = yaxshi)"
echo
echo "TAYYOR. Manzil:  https://$DOM/"
echo "   (Cloudflare'da $DOM uchun Origin Rule: port -> $PORT bo'lishi kerak; SSL rejimi Full)"
echo
echo "MUHIM: o'yinga HOZIROQ 'abu_oka' nik bilan ro'yxatdan o'ting — birinchi shu nik ADMIN bo'ladi."
echo "   Eski saytdagi akkauntlar kerak bo'lsa: eski serverdagi data/sm_*.sqlite ni $WEB/data/ ga ko'chiring,"
echo "   so'ng: chown -R www-data:www-data $WEB/data"
if [ -d /var/www/narda ] || [ -d /var/lib/narda ]; then
  echo
  echo "Eslatma: eski Narda fayllari diskda qolgan (saytda ko'rinmaydi). Kerak bo'lmasa, o'zingiz o'chirishingiz mumkin:"
  echo "   rm -rf /var/www/narda /etc/nginx/snippets/narda.conf      # dastur fayllari"
  echo "   rm -rf /var/lib/narda                                    # Narda o'yinchilari bazasi (qaytarib bo'lmaydi!)"
fi
