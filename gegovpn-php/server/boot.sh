#!/usr/bin/env bash
# go.html (avtomatik manzil tanlash) ni Germaniyaga qo'yadi. BOOT=1 bilan: asosiy menyu tugmasini go.html ga o'tkazadi.
set -u
REF=${REF:-claude/gegovpn-admin}; WEB=/var/www/gegovpn; R=https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php
cd $WEB || exit 1
for f in go.html ok.txt inc/app.php inc/bot.php inc/i18n.php; do curl -fsSL "$R/$f?t=$(date +%s)" -o "$f.new" && mv "$f.new" "$f" || { echo "❌ $f yuklanmadi"; rm -f "$f.new"; exit 1; }; done
chown www-data:www-data go.html ok.txt inc/*.php
php -l inc/app.php >/dev/null || { echo "❌ app.php xato"; exit 1; }
echo "fayllar: OK"
if [ "${BOOT:-0}" = 1 ]; then
  cp inc/config.php /root/config.php.bak
  grep -q "'boot_url'" inc/config.php || sed -i "0,/^return \[/s##return [\n    'boot_url' => 'https://s.gegonet.uz',#" inc/config.php
  grep -n "boot_url\|public_url\|webhook_url" inc/config.php
  php -l inc/config.php >/dev/null || { echo "❌ config xato"; exit 1; }
  curl -s -m 40 https://s.gegonet.uz/setup.php | sed 's/<[^>]*>/ /g' | tr -s ' \n' | grep -o "Chat pastidagi[^❌✅]*\|Webhook[^❌✅]*" | head -3
  echo "Asosiy tugma endi go.html orqali ✅"
fi
