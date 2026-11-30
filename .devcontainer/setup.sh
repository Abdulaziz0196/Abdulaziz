#!/usr/bin/env bash
# One-time setup inside GitHub Codespaces: MariaDB + Hunter Hosting install (demo catalogue).
set -euo pipefail
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq mariadb-server php-mysql >/dev/null
sudo docker-php-ext-install pdo_mysql >/dev/null 2>&1 || true
bash .devcontainer/start.sh --db-only

DB_PASS=$(openssl rand -hex 12)
ADMIN_PASS="Hh$(openssl rand -hex 6)9"
sudo mysql -e "CREATE DATABASE IF NOT EXISTS hunter CHARACTER SET utf8mb4; CREATE USER IF NOT EXISTS 'hunter'@'localhost' IDENTIFIED BY '${DB_PASS}'; ALTER USER 'hunter'@'localhost' IDENTIFIED BY '${DB_PASS}'; GRANT ALL ON hunter.* TO 'hunter'@'localhost'; FLUSH PRIVILEGES;"

cd hunter-hosting
mkdir -p storage/logs storage/sessions storage/cache
URL="https://${CODESPACE_NAME:-localhost}-8080.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
HH_DB_NAME=hunter HH_DB_USER=hunter HH_DB_PASS="$DB_PASS" HH_ADMIN_EMAIL=admin@hunter.test HH_ADMIN_PASSWORD="$ADMIN_PASS" \
  HH_APP_URL="$URL" HH_TRUST_PROXY=1 php bin/install.php --demo
printf 'Admin login: admin@hunter.test\nPassword:    %s\nURL:         %s/login\n' "$ADMIN_PASS" "$URL" > ~/hunter-admin.txt
chmod 600 ~/hunter-admin.txt
echo "=================================================="
cat ~/hunter-admin.txt
echo "(saved in ~/hunter-admin.txt — demo only, change it before real use)"
echo "=================================================="
