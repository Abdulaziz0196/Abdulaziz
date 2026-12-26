#!/usr/bin/env bash
# Support akkauntga bir marta kirish:  bash /opt/ijaragaol-src/ijaragaol/deploy/akkaunt.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
DC="docker compose --profile support -f deploy/docker-compose.nginx.yml"
[ "$(id -u)" = 0 ] || { echo "root sifatida ishga tushiring"; exit 1; }
echo "Tayyorlanmoqda..."
$DC build -q support
$DC stop support >/dev/null 2>&1 || true
if ! $DC run --rm --no-deps support python main.py login </dev/tty; then
  echo "Kirish bo'lmadi. Shu buyruqni qaytadan ishga tushiring."; exit 1
fi
$DC up -d support
sleep 8
$DC logs --tail 5 support
echo "TAYYOR ✅  Admin panel → Yana → Chat → AI yordamchi bo'limida akkaunt ko'rinadi."
