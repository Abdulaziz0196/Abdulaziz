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

say "3/6 Ilovani yig'ish va ishga tushirish (bir necha daqiqa)"
docker compose -f deploy/docker-compose.nginx.yml up -d --build
for i in $(seq 1 40); do
  curl -fsS "http://127.0.0.1:${PORT_LOCAL}/api/nope" >/dev/null 2>&1 && break
  curl -sS "http://127.0.0.1:${PORT_LOCAL}/api/nope" 2>/dev/null | grep -q Topilmadi && break
  sleep 2
  [ "$i" = 40 ] && { docker compose -f deploy/docker-compose.nginx.yml logs --tail 40 app; die "ilova ishga tushmadi (yuqoridagi logga qarang)"; }
done
echo "Ilova ishlayapti."

say "4/6 nginx"
command -v nginx >/dev/null 2>&1 || die "nginx topilmadi"
CONF="/etc/nginx/sites-available/${DOMAIN}"
if [ -f "$CONF" ] && grep -q ssl_certificate "$CONF"; then
  echo "nginx sozlamasi allaqachon bor (HTTPS bilan), tegilmadi."
else
  cat > "$CONF" <<EOF
server {
    listen 80;
    server_name ${DOMAIN};
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:${PORT_LOCAL};
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
  ln -sf "$CONF" "/etc/nginx/sites-enabled/${DOMAIN}"
fi
nginx -t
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
  [ -z "$MYIP" ] || [ "$DOMIP" = "$MYIP" ] || echo "OGOHLANTIRISH: ${DOMAIN} -> ${DOMIP}, lekin bu server ${MYIP}. HTTPS olinmasligi mumkin."
  command -v certbot >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq certbot python3-certbot-nginx; }
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect \
    || die "certbot muvaffaqiyatsiz. DNS to'g'ri ekanini tekshirib, buyruqni qayta ishga tushiring"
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
