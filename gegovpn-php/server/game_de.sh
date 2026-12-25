#!/bin/bash
# O'yin VPN, 1-qadam (Germaniya): bot fayllarini yangilaydi va Moskva serveri uchun ulash kodini beradi.
main() {
export REF=${REF:-claude/gegovpn-admin}; WEB=/var/www/gegovpn
cd $WEB || { echo "❌ Bu Germaniya serveri emas"; exit 1; }
php -m | grep -qi '^sodium$' || { echo "❌ PHP sodium yo'q. Shu yozuvni rasmga olib yuboring."; exit 1; }
curl -fsSL "https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php/server/upd.sh" -o /root/upd.sh && bash /root/upd.sh < /dev/null || { echo "❌ fayllar yangilanmadi"; exit 1; }
C=$(curl -s -m 15 -o /dev/null -w '%{http_code}' -X POST -d '{}' https://s.gegonet.uz/game_sync.php)
[ "$C" = 401 ] && echo "✅ Bot tomoni tayyor" || { echo "❌ game_sync.php javobi: $C (401 bo'lishi kerak)"; exit 1; }
CODE=$(runuser -u www-data -- php -r 'require "inc/bot.php"; echo game()->newCode();')
echo; echo "Ulash kodi (30 daqiqa, bir marta): $CODE"; echo "Endi Moskva serverida 2-buyruqni yozing."
}
main
