#!/bin/bash
# AvtoTolov: ko'p kassali versiyaga yangilash. Ishlatish: curl -sL <shu fayl> | bash -s COMMIT
# Token config.php dan o'qiladi, ekranga chiqmaydi.
set -e
REV="$1"; [ -n "$REV" ] || { echo "Commit hash kerak"; exit 1; }
DIR=/var/www/gegovpn/avtotolov
RAW=https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REV/avtotolov-php
[ -f "$DIR/config.php" ] || { echo "Avval install.sh ishlatilgan bo'lishi kerak"; exit 1; }
mkdir -p "$DIR/inc"
for f in webhook.php api.php cron.php internal.php inc/lib.php inc/bot.php; do
  curl -sfL "$RAW/$f" -o "$DIR/$f.new" && mv "$DIR/$f.new" "$DIR/$f" || { echo "Yuklab bo'lmadi: $f"; exit 1; }
  php -l "$DIR/$f" >/dev/null || { echo "Sintaksis xato: $f"; exit 1; }
done
TOKEN=$(php -r '$c=require "'$DIR'/config.php"; echo $c["token"];')
SECRET=$(php -r '$c=require "'$DIR'/config.php"; echo $c["secret"];')
CUR=$(curl -s "https://api.telegram.org/bot$TOKEN/getWebhookInfo" | php -r '$j=json_decode(stream_get_contents(STDIN),true); echo $j["result"]["url"]??"";')
BASE=${CUR%/webhook.php}
[ -n "$BASE" ] || { echo "Webhook manzili topilmadi"; exit 1; }
php -r '$f=$argv[1]."/config.php"; $c=require $f; $c["db"]="/var/lib/avtotolov/app.db"; $c["public"]=$argv[2]; file_put_contents($f,"<?php\nreturn ".var_export($c,true).";\n");' "$DIR" "$BASE"
mkdir -p /var/lib/avtotolov
# eski (bitta kassali) sinov bazasi bo'lsa, chetga olamiz: yangi tuzilma kassalar bilan
if [ -f /var/lib/avtotolov/app.db ] && php -r '$p=new PDO("sqlite:/var/lib/avtotolov/app.db"); exit($p->query("SELECT 1 FROM sqlite_master WHERE name=\"merchants\"")->fetch()?0:1);'; then
  mv /var/lib/avtotolov/app.db /var/lib/avtotolov/app.db.old.$(date +%s); rm -f /var/lib/avtotolov/app.db-wal /var/lib/avtotolov/app.db-shm
  echo "Eski baza saqlab qo'yildi (app.db.old.*)"
fi
chown -R www-data:www-data "$DIR" /var/lib/avtotolov; chmod 640 "$DIR/config.php"
R=$(curl -s "https://api.telegram.org/bot$TOKEN/setWebhook" --data-urlencode "url=$BASE/webhook.php" --data-urlencode "secret_token=$SECRET" --data-urlencode 'allowed_updates=["message","callback_query","business_connection","business_message","edited_business_message"]')
echo "$R" | grep -q '"ok":true' && echo "Webhook yangilandi ✅" || { echo "Webhook xato"; exit 1; }
curl -s "https://api.telegram.org/bot$TOKEN/setMyCommands" --data-urlencode 'commands=[{"command":"start","description":"Menyu"},{"command":"menu","description":"Asosiy menyu"}]' >/dev/null
echo "* * * * * www-data php $DIR/cron.php >/dev/null 2>&1" > /etc/cron.d/avtotolov
# bazani yaratish va sinash
sudo -u www-data php -r 'require "'$DIR'/inc/lib.php"; db(); echo "Baza tayyor: ".(cfg()["db"])."\n";'
echo "Tayyor ✅ Botga /start yuboring."
unset TOKEN SECRET
