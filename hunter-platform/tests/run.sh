#!/usr/bin/env bash
# Fresh install + full e2e run. Requires a local MySQL/MariaDB with a "hunter" db user.
# Usage: DB_USER=hunter DB_PASS=hunterpass bash tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB_NAME=${DB_NAME:-hunter_test}; DB_USER=${DB_USER:-hunter}; DB_PASS=${DB_PASS:-hunterpass}
mysql -uroot -e "DROP DATABASE IF EXISTS \`$DB_NAME\`; CREATE DATABASE \`$DB_NAME\` CHARACTER SET utf8mb4; GRANT ALL ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';"
rm -f .env storage/installed.lock storage/cache/mock_provider.json
pkill -f "php -S 127.0.0.1:808" || true
php -S 127.0.0.1:8080 -t public tests/dev_router.php >/dev/null 2>&1 &
php -S 127.0.0.1:8081 tests/mock_provider.php >/dev/null 2>&1 &
sleep 1
J=$(mktemp)
T=$(curl -s -c "$J" -b "$J" "http://127.0.0.1:8080/install.php?step=2" | grep -oE 'name="csrf" value="[a-f0-9]+"' | grep -oE '[a-f0-9]{64}')
curl -s -c "$J" -b "$J" "http://127.0.0.1:8080/install.php?step=2" --data-urlencode "csrf=$T" -d host=127.0.0.1 -d port=3306 -d "name=$DB_NAME" -d "user=$DB_USER" -d "pass=$DB_PASS" -o /dev/null
curl -s -c "$J" -b "$J" "http://127.0.0.1:8080/install.php?step=3" --data-urlencode "csrf=$T" -d app_url=http://127.0.0.1:8080 -d site_name=Hunter -d default_lang=uz -d admin_path=admin -d "admin_name=Root Admin" -d admin_email=admin@hunter.test -d admin_password=SuperSecret123 -d admin_password_confirmation=SuperSecret123 -o /dev/null
test -f storage/installed.lock || { echo "Install failed"; exit 1; }
sed -i 's/APP_DEBUG=false/APP_DEBUG=true/' .env
php tests/check_translations.php
php tests/e2e.php
