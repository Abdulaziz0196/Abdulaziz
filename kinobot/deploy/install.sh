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
if ss -ltn | grep -qE ':(80|443) ' && ! docker compose ps --services 2>/dev/null | grep -q caddy; then
  echo "DIQQAT: 80/443 portlar band (boshqa Caddy/nginx). Shu loyiha Caddy'siga drama.gegonet.uz -> kinobot:8080 qo'shing."
fi
docker compose --env-file .env up -d --build
docker compose logs --tail=20 kinobot
