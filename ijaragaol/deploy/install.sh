#!/usr/bin/env bash
# One-command installer / updater for IjaragaOl on a VPS that already runs nginx.
# Usage (as root):  DOMAIN=nft.gegonet.uz bash install.sh
set -euo pipefail

DOMAIN="${DOMAIN:-nft.gegonet.uz}"
PORT_LOCAL=3010
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mXATO: %s\033[0m\n' "$*" >&2; exit 1; }
ask() { local v; read -r -p "$1" v </dev/tty; printf '%s' "$v"; }
asks() { local v; read -r -s -p "$1" v </dev/tty; echo >&2; printf '%s' "$v"; }

[ "$(id -u)" = 0 ] || die "root sifatida ishga tushiring"

say "1/6 Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null 2>&1 || die "docker compose plagini topilmadi"

say "2/6 Sozlamalar (.env)"
if [ -f .env ] && grep -q '^BOT_TOKEN=.\+' .env; then
  echo ".env mavjud, o'zgartirilmaydi (yangilash rejimi)."
else
  TOKEN="$(asks 'BotFather tokeni (yozganingiz ko'"'"'rinmaydi): ')"
  [ -n "$TOKEN" ] || die "token bo'sh"
  ME="$(curl -fsS "https://api.telegram.org/bot${TOKEN}/getMe" 2>/dev/null || true)"
  echo "$ME" | grep -q '"ok":true' || die "token noto'g'ri yoki Telegram'ga ulanib bo'lmadi"
  BOTNAME="$(echo "$ME" | sed -n 's/.*"username":"\([^"]*\)".*/\1/p')"
  echo "Bot topildi: @${BOTNAME}"
  ADMIN_ID="$(ask 'Sizning Telegram ID raqamingiz (@userinfobot dan oling): ')"
  [[ "$ADMIN_ID" =~ ^[0-9]+$ ]] || die "ID faqat raqam bo'lishi kerak"
  PASS="$(asks 'Admin panel paroli (bo'"'"'sh qoldirsangiz o'"'"'zim yarataman): ')"
  GENERATED=""
  if [ -z "$PASS" ]; then PASS="$(openssl rand -hex 8)"; GENERATED=1; fi
  case "$PASS" in *"'"*) die "parolda ' belgisi bo'lmasin" ;; esac
  umask 077
  cat > .env <<EOF
BOT_TOKEN='${TOKEN}'
BOT_USERNAME='${BOTNAME}'
BASE_URL='https://${DOMAIN}'
ADMIN_IDS='${ADMIN_ID}'
ADMIN_PASSWORD='${PASS}'
SESSION_SECRET='$(openssl rand -hex 32)'
EOF
  umask 022
  [ -n "$GENERATED" ] && echo "Admin paroli: ${PASS}   (shuni saqlab qo'ying!)"
fi

# keep BASE_URL in step with the chosen domain (the bot uses it for the Mini App button)
if ! grep -q "^BASE_URL='https://${DOMAIN}'$" .env; then
  sed -i "s|^BASE_URL=.*|BASE_URL='https://${DOMAIN}'|" .env
  echo "BASE_URL yangilandi: https://${DOMAIN}"
fi

say "3/6 Ilovani yig'ish va ishga tushirish (bir necha daqiqa)"
docker compose -f deploy/docker-compose.nginx.yml up -d --build
for i in $(seq 1 40); do
  curl -fsS "http://127.0.0.1:${PORT_LOCAL}/api/nope" >/dev/null 2>&1 && break
  curl -sS "http://127.0.0.1:${PORT_LOCAL}/api/nope" 2>/dev/null | grep -q Topilmadi && break
  sleep 2
  [ "$i" = 40 ] && { docker compose -f deploy/docker-compose.nginx.yml logs --tail 40 app; die "ilova ishga tushmadi (yuqoridagi logga qarang)"; }
done
echo "Ilova ishlayapti."

# Support akkaunt ulangan bo'lsa, u ham shu yerda yangilanadi (alohida buyruq kerak emas)
if [ -n "$(docker ps -aq -f 'name=^/?deploy-support-1$')" ]; then
  echo "Support akkaunt yangilanmoqda..."
  if COMPOSE_PROFILES=support docker compose -f deploy/docker-compose.nginx.yml up -d --build; then echo "Support akkaunt yangilandi ✅"
  else echo "DIQQAT: support akkaunt yangilanmadi, bot esa ishlayapti. Shu yozuvni rasmga oling."; fi
fi

say "4/6 nginx"
command -v nginx >/dev/null 2>&1 || die "nginx topilmadi"
CONF="/etc/nginx/sites-available/${DOMAIN}"
WEBROOT="/var/www/ijaragaol-acme"
mkdir -p "$WEBROOT"
proxy_block() {
cat <<EOP
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org" always;
    location / {
        proxy_pass http://127.0.0.1:${PORT_LOCAL};
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
EOP
}
if [ -f "$CONF" ] && grep -q ssl_certificate "$CONF"; then
  echo "nginx sozlamasi allaqachon bor (HTTPS bilan), tegilmadi."
else
  {
    echo "server {"
    echo "    listen 80;"
    echo "    server_name ${DOMAIN};"
    echo "    client_max_body_size 20m;"
    echo "    location /.well-known/acme-challenge/ { root ${WEBROOT}; }"
    proxy_block
    echo "}"
  } > "$CONF"
  ln -sf "$CONF" "/etc/nginx/sites-enabled/${DOMAIN}"
fi
# Chat: rasm/ovoz/video yuborish uchun yuklash chegarasi (eski sozlamada 1m bo'lishi mumkin)
if [ -f "$CONF" ] && grep -q 'client_max_body_size 1m;' "$CONF"; then sed -i 's/client_max_body_size 1m;/client_max_body_size 20m;/' "$CONF"; fi
# Xavfsizlik sarlavhalari (eski o'rnatishda yo'q bo'lishi mumkin): location / dan oldin bir marta qo'shamiz
if [ -f "$CONF" ] && ! grep -q 'Content-Security-Policy' "$CONF"; then
  sed -i "/^[[:space:]]*location \/ {/i\\    add_header X-Content-Type-Options \"nosniff\" always;\n    add_header Referrer-Policy \"strict-origin-when-cross-origin\" always;\n    add_header Content-Security-Policy \"frame-ancestors 'self' https://web.telegram.org https://*.telegram.org\" always;" "$CONF"
fi
nginx -t
# Is this domain declared by more than one nginx file? (then nginx ignores ours)
DUPS="$(nginx -T 2>/dev/null | awk -v d="$DOMAIN" '/^# configuration file /{f=$4; sub(":","",f)} $1=="server_name" && index($0,d){print f}' | sort | uniq -c)"
if [ "$(echo "$DUPS" | grep -c .)" -gt 1 ]; then
  echo "$DUPS"
  die "${DOMAIN} nginx'da bir necha marta e'lon qilingan (yuqoridagi fayllar). Eskisini o'chiring yoki nomini o'zgartiring, keyin buyruqni qayta ishga tushiring"
fi
systemctl reload nginx

say "5/6 HTTPS"
if grep -q ssl_certificate "$CONF"; then
  echo "HTTPS allaqachon yoqilgan."
else
  MYIP="$(curl -fsS https://api.ipify.org 2>/dev/null || true)"
  DOMIP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')"
  if [ -z "$DOMIP" ]; then
    echo "DIQQAT: ${DOMAIN} hali DNS'da yo'q. Domen panelida A yozuv qo'shing: nft -> ${MYIP:-VPS IP}."
    echo "DNS ishlagach shu buyruqni qayta ishga tushiring."; exit 0
  fi
  if [ -n "$MYIP" ] && [ "$DOMIP" != "$MYIP" ]; then
    echo "OGOHLANTIRISH: ${DOMAIN} -> ${DOMIP}, lekin bu server ${MYIP}."
    echo "Agar bu Cloudflare bo'lsa: DNS yozuvini 'DNS only' (kulrang bulut) qiling, so'ng buyruqni qayta ishga tushiring."
  fi
  command -v certbot >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq certbot; }
  certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email \
    || die "sertifikat olinmadi. DNS ${DOMAIN} -> ${MYIP:-bu server} ekanini (Cloudflare bo'lsa 'DNS only') tekshirib, buyruqni qayta ishga tushiring"
  # nginx may bind 443 to one specific IP (other services use 127.0.0.1:443): reuse nginx's own address
  L443="$(ss -tlnpH 2>/dev/null | grep nginx | awk '{print $4}' | grep ':443$' | grep -v '^\[' | head -1 || true)"
  [ -n "$L443" ] || L443="443"
  # If nginx 'stream' routes 443 by SNI (map $ssl_preread_server_name), serve HTTPS on an internal port and register the domain in that map
  MAPF="$(grep -rl 'ssl_preread_server_name' /etc/nginx/stream.d /etc/nginx/nginx.conf 2>/dev/null | head -1 || true)"
  if [ -n "$MAPF" ]; then
    L443="127.0.0.1:8444"
    if ! grep -q "${DOMAIN}" "$MAPF"; then
      cp "$MAPF" "/root/$(basename "$MAPF").bak"
      sed -i "0,/^[[:space:]]*default[[:space:]]/s||    ${DOMAIN}  ijaragaol_site;\n&|" "$MAPF"
      echo "upstream ijaragaol_site { server 127.0.0.1:8444; }" >> "$MAPF"
    fi
  fi
  {
    echo "server {"
    echo "    listen 80;"
    echo "    server_name ${DOMAIN};"
    echo "    location /.well-known/acme-challenge/ { root ${WEBROOT}; }"
    echo "    location / { return 301 https://\$host\$request_uri; }"
    echo "}"
    echo "server {"
    echo "    listen ${L443} ssl;"
    echo "    server_name ${DOMAIN};"
    echo "    ssl_certificate /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;"
    echo "    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;"
    echo "    ssl_protocols TLSv1.2 TLSv1.3;"
    echo "    client_max_body_size 20m;"
    proxy_block
    echo "}"
  } > "$CONF"
  nginx -t || die "nginx sozlamasi xato (yuqoridagi xabarga qarang)"
  systemctl reload nginx
fi

say "6/6 Tekshiruv"
curl -fsS "https://${DOMAIN}/api/nope" -o /dev/null -w "" 2>/dev/null || true
R="$(curl -sS "https://${DOMAIN}/api/nope" 2>&1 || true)"
echo "Javob: $R"
echo "$R" | grep -q Topilmadi || echo "OGOHLANTIRISH: sayt hali javob bermadi (DNS/HTTPS kechikishi mumkin)."
cat <<EOF

TAYYOR ✅
  Bot:         Telegram'da botga /start yozing
  Mini App:    https://${DOMAIN}
  Admin panel: https://${DOMAIN}/admin
Yangilash uchun shu buyruqni qayta ishga tushiring.
EOF
