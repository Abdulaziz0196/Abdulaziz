#!/usr/bin/env bash
# Runs once when the Codespace is created: installs MariaDB + PHP extension, installs Hunter.
set -euo pipefail
cd "$(dirname "$0")/../../hunter-platform"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq mariadb-server mariadb-client >/dev/null
sudo docker-php-ext-install pdo_mysql >/dev/null 2>&1 || true
php -m | grep -qi pdo_mysql || { echo "pdo_mysql missing"; exit 1; }
sudo service mariadb start || sudo mysqld_safe --user=mysql >/dev/null 2>&1 &
for i in $(seq 1 30); do sudo mysql -e "SELECT 1" >/dev/null 2>&1 && break; sleep 1; done
PASS=$(php -r 'echo bin2hex(random_bytes(8));')
sudo mysql -e "CREATE DATABASE IF NOT EXISTS hunter CHARACTER SET utf8mb4; CREATE USER IF NOT EXISTS 'hunter'@'localhost' IDENTIFIED BY '$PASS'; ALTER USER 'hunter'@'localhost' IDENTIFIED BY '$PASS'; GRANT ALL ON hunter.* TO 'hunter'@'localhost';"
mkdir -p storage/logs storage/cache storage/sessions storage/uploads
HUNTER_DB_PASS="$PASS" php install/cli_install.php
