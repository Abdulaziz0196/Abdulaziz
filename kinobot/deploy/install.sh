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
echo "Bot 127.0.0.1:8081 da ishlayapti. drama.gegonet.uz ni shu portga yo'naltiring (nginx/caddy)."
echo "== 80/443 ni ushlab turgan veb-server =="
systemctl list-units --type=service 2>/dev/null | grep -E 'nginx|caddy|apache|haproxy' || echo "hech narsa topilmadi"
