#!/usr/bin/env bash
# Runs every time the Codespace starts: database + web server on port 8080.
cd "$(dirname "$0")/../../hunter-platform"
sudo service mariadb start >/dev/null 2>&1 || true
pkill -f "php -S 0.0.0.0:8080" >/dev/null 2>&1 || true
nohup php -S 0.0.0.0:8080 -t public tests/dev_router.php >storage/logs/server.log 2>&1 &
echo "Hunter is running on port 8080."
[ -f .codespace-admin.txt ] && cat .codespace-admin.txt
