#!/usr/bin/env bash
# Yangi yo'riqnoma (Android/iPhone havolalari) + APK nusxasini o'z serverimizga qo'yadi (ru.gegonet.uz/dl/GegoVPN.apk)
set -u
REF=${REF:-claude/gegovpn-admin}; WEB=/var/www/gegovpn; R=https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php
cd $WEB || exit 1
for f in inc/app.php inc/bot.php inc/i18n.php; do curl -fsSL "$R/$f" -o "$f.new" && mv "$f.new" "$f" || { echo "❌ $f"; rm -f "$f.new"; exit 1; }; done
php -l inc/i18n.php >/dev/null && php -l inc/bot.php >/dev/null || { echo "❌ PHP xato"; exit 1; }
echo "yo'riqnoma: OK"
mkdir -p dl
echo "APK yuklanmoqda (~65 MB)..."
curl -fsSL -o dl/GegoVPN.apk.new https://github.com/Abdulaziz0196/Abdulaziz/releases/download/gegovpn-latest/GegoVPN-arm64.apk && mv dl/GegoVPN.apk.new dl/GegoVPN.apk || { echo "❌ APK yuklanmadi"; rm -f dl/GegoVPN.apk.new; }
chown -R www-data:www-data inc dl
ls -la dl/GegoVPN.apk 2>/dev/null
grep -q "apk" /etc/nginx/mime.types || true
echo "tekshiruv: $(curl -sk -m 20 -o /dev/null -w '%{http_code} %{size_download}' -r 0-99 --resolve ru.gegonet.uz:8443:127.0.0.1 https://ru.gegonet.uz:8443/dl/GegoVPN.apk)"
echo "Tayyor ✅ Botda: Qo'llanma tugmasini bosing"
