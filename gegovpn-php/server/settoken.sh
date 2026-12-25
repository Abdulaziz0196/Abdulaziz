#!/bin/bash
# GegoVPN — yangi bot tokenini qo'yadi (BotFather'da Revoke qilingandan keyin). Token ekranga chiqmaydi. Germaniya serverida:
#   curl -sL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/claude/gegovpn-admin/gegovpn-php/server/settoken.sh | bash
cd /var/www/gegovpn || exit 1
cp -a inc/config.php /root/config.php.bak-$(date +%Y%m%d%H%M)
if ! grep -qE "'db_path'\s*=>\s*'[^']+'" inc/config.php; then
  DB=$(php -r 'require "inc/app.php"; echo cfg("db_path");')
  [ -f "$DB" ] || { echo "❌ baza topilmadi: $DB"; exit 1; }
  if grep -qE "'db_path'\s*=>" inc/config.php; then sed -i "s#'db_path'\s*=>\s*'[^']*'#'db_path'      => '$DB'#" inc/config.php; else sed -i "0,/'bot_token'/s#^\(\s*\)'bot_token'#\1'db_path'      => '$DB',\n\1'bot_token'#" inc/config.php; fi
fi
printf "Yangi tokenni qo'ying (ko'rinmaydi) va Enter: "
read -rs T < /dev/tty; echo
echo "$T" | grep -qE '^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$' || { echo "❌ token ko'rinishi noto'g'ri"; exit 1; }
sed -i "s#'bot_token'\s*=>\s*'[^']*'#'bot_token'    => '$T'#" inc/config.php
php -l inc/config.php >/dev/null || { echo "❌ config xato, zaxiradan qaytaring: /root/config.php.bak-*"; exit 1; }
php setup.php | sed 's/<[^>]*>/ /g' | grep -o -e "[✅❌] *Bot[^✅❌⚠]*" -e "[✅❌⚠️] *Webhook[^✅❌⚠]*" -e "[✅❌] *Chat pastidagi[^✅❌⚠]*"
php -r 'require "inc/app.php"; echo "Mijozlar: ", core()->stats()["users"] ?? "?", "\n";'
