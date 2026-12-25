#!/bin/bash
# GegoVPN — botni (webhook + pastdagi GegoVPN tugmasi) Germaniyaga qaytaradi va 2 daqiqa kuzatadi. Germaniya serverida:
#   curl -sL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/claude/gegovpn-admin/gegovpn-php/server/retake.sh | bash
cd /var/www/gegovpn || exit 1
# Baza fayli tokenga bog'liq — oldindan qotirib qo'yamiz (token almashsa ham baza o'zgarmaydi)
if ! grep -qE "'db_path'\s*=>\s*'[^']+'" inc/config.php; then
  DB=$(php -r 'require "inc/app.php"; echo cfg("db_path");')
  [ -f "$DB" ] && if grep -qE "'db_path'\s*=>" inc/config.php; then sed -i "s#'db_path'\s*=>\s*'[^']*'#'db_path'      => '$DB'#" inc/config.php; else sed -i "0,/'bot_token'/s#^\(\s*\)'bot_token'#\1'db_path'      => '$DB',\n\1'bot_token'#" inc/config.php; fi && php -l inc/config.php >/dev/null && echo "Baza qotirildi: $DB"
fi
st() { php <<'PHP'
<?php
require 'inc/app.php';
$m = tg('getMe'); $w = tg('getWebhookInfo'); $b = tg('getChatMenuButton');
echo "  Bot: @", $m['result']['username'] ?? '?', " | mijozlar: ", core()->stats()['users'] ?? '?', "\n";
echo "  Webhook: ", $w['result']['url'] ?? '?', "\n";
echo "  Menyu tugmasi: ", $b['result']['web_app']['url'] ?? ($b['result']['type'] ?? '?'), "\n";
PHP
}
echo "== OLDIN"; st
php setup.php | sed 's/<[^>]*>/ /g' | grep -o -e "[✅❌⚠️] *Webhook[^✅❌⚠]*" -e "[✅❌] *Chat pastidagi[^✅❌⚠]*"
echo "== HOZIR"; st
echo "== 2 daqiqa kuzatyapman (eski hosting qayta olib qo'ymasmikan)..."
sleep 120
W=$(php -r 'require "inc/app.php"; echo tg("getWebhookInfo")["result"]["url"] ?? "";')
case "$W" in
  *tashlanow*) echo "❌ ESKI HOSTING BOTNI QAYTA OLDI: $W  -> token almashtirish kerak (settoken.sh)";;
  *) echo "✅ 2 daqiqadan keyin ham Germaniyada: $W";;
esac
