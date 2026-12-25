#!/usr/bin/env bash
# Bot/Mini App fayllarini GitHub'dan yangilaydi (config.php va baza tegilmaydi). Germaniya serverida.
set -u
REF=${REF:-claude/gegovpn-admin}; WEB=/var/www/gegovpn; R=https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php
cd $WEB || exit 1
B=/root/web-bak-$(date +%Y%m%d%H%M); mkdir -p $B/inc
F="index.html admin.html api.php s.php webhook.php cron.php go.html ok.txt inc/app.php inc/bot.php inc/core.php inc/i18n.php inc/ijaragaol.php ijaragaol.php ijaragaol_worker.php humo.php inc/game.php game_sync.php"
for f in $F; do [ -f "$f" ] && cp "$f" "$B/$f"; done
for f in $F; do curl -fsSL "$R/$f" -o "$f.new" && mv "$f.new" "$f" || { echo "❌ $f yuklanmadi, eski holat: $B"; rm -f "$f.new"; cp -a $B/. ./; exit 1; }; done
for f in api.php s.php webhook.php cron.php humo.php ijaragaol.php ijaragaol_worker.php game_sync.php inc/*.php; do php -l "$f" >/dev/null || { echo "❌ $f xato, qaytarildi"; cp -a $B/. ./; exit 1; }; done
chown -R www-data:www-data $WEB/*.html $WEB/*.php $WEB/inc $WEB/ok.txt
systemctl is-enabled -q gegovpn-ijaragaol 2>/dev/null && systemctl restart gegovpn-ijaragaol
echo "tekshiruv: $(curl -sk -m 15 -o /dev/null -w '%{http_code}' --resolve ru.gegonet.uz:8443:127.0.0.1 https://ru.gegonet.uz:8443/)"
echo "Yangilandi ✅ (zaxira: $B)"
