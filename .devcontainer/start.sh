#!/usr/bin/env bash
# Starts MariaDB and the PHP web server (port 8080).
set -u
if ! pgrep -x mariadbd >/dev/null && ! pgrep -x mysqld >/dev/null; then
  sudo mkdir -p /run/mysqld && sudo chown mysql:mysql /run/mysqld
  (sudo mysqld_safe >/tmp/mysql.log 2>&1 &)
  for i in $(seq 1 30); do sudo mysqladmin ping --silent 2>/dev/null && break; sleep 1; done
fi
[ "${1:-}" = "--db-only" ] && exit 0
cd "$(dirname "$0")/../hunter-hosting" || exit 1
pgrep -f "php -S 0.0.0.0:8080" >/dev/null || (nohup php -S 0.0.0.0:8080 -t public >/tmp/php-server.log 2>&1 &)
