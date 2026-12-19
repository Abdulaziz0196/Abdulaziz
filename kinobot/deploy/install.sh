#!/usr/bin/env bash
# VPS'da: git -C /opt/abdulaziz pull && bash /opt/abdulaziz/kinobot/deploy/install.sh
set -e
cd "$(dirname "$0")/.."
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
if [ ! -f .env ]; then
  echo "== Birinchi sozlash =="
  read -rp "BOT_TOKEN: " BOT_TOKEN
  read -rp "API_ID: " API_ID
  read -rp "API_HASH: " API_HASH
  read -rp "ADMIN_IDS (sizning Telegram ID): " ADMIN_IDS
  read -rp "STORAGE_CHANNEL (-100...): " STORAGE_CHANNEL
  read -rp "SUB_CHANNEL (@kanal): " SUB_CHANNEL
  cat > .env <<EOT
BOT_TOKEN=$BOT_TOKEN
API_ID=$API_ID
API_HASH=$API_HASH
ADMIN_IDS=$ADMIN_IDS
STORAGE_CHANNEL=$STORAGE_CHANNEL
SUB_CHANNEL=$SUB_CHANNEL
BASE_URL=https://drama.gegonet.uz
DOMAIN=drama.gegonet.uz
PORT=8080
EOT
  chmod 600 .env
fi
docker compose --env-file .env up -d --build --remove-orphans
docker compose logs --tail=20 kinobot
DOMAIN=$(grep ^DOMAIN= .env | cut -d= -f2); DOMAIN=${DOMAIN:-drama.gegonet.uz}
if [ -f /etc/nginx/stream.d/globalchess.conf ]; then
  bash "$(dirname "$0")/nginx-sni.sh"
elif systemctl is-active --quiet nginx; then
  CONF=/etc/nginx/conf.d/$DOMAIN.conf
  if [ ! -f "$CONF" ]; then
    cat > "$CONF" <<EON
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 0;
    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_buffering off;
        proxy_read_timeout 3600s;
    }
}
EON
    nginx -t && systemctl reload nginx
  fi
  apt-get install -y certbot python3-certbot-nginx
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || echo "certbot xato: DNS (A yozuv 62.144.33.89) va Cloudflare 'DNS only' ni tekshiring"
  echo "Tayyor: https://$DOMAIN"
else
  echo "nginx yo'q: $DOMAIN ni 127.0.0.1:8081 ga yo'naltiring."
fi
printf '#!/usr/bin/env bash\ngit -C /opt/abdulaziz pull && bash /opt/abdulaziz/kinobot/deploy/install.sh\n' > /usr/local/bin/yangila && chmod +x /usr/local/bin/yangila
grep -q '^ADMIN_PASSWORD=' .env || { PW=$(openssl rand -hex 5); echo "ADMIN_PASSWORD=$PW" >> .env; docker compose --env-file .env up -d --force-recreate kinobot >/dev/null 2>&1; }
echo "== ADMIN PANEL: https://drama.gegonet.uz/admin  |  parol: $(grep '^ADMIN_PASSWORD=' .env | cut -d= -f2)"
