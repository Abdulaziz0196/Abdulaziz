#!/bin/bash
# AvtoTolov <-> GegoVPN ulash: kartaga tushgan, AvtoTolov hisobiga mos kelmagan to'lovlar GegoVPN ning humo.php iga uzatiladi.
# Ishlatish: curl -sL <shu fayl> | bash
set -e
SITE=/var/www/gegovpn; AT=$SITE/avtotolov
[ -f "$SITE/inc/config.php" ] && [ -f "$AT/config.php" ] || { echo "GegoVPN yoki AvtoTolov topilmadi"; exit 1; }
SEC=$(php -r '$c=require "'$SITE'/inc/config.php"; echo $c["webhook_secret"]??"";')
if [ -z "$SEC" ]; then
  SEC=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
  php -r '$f=$argv[1]; $s=file_get_contents($f); $n=preg_replace("/(\x27webhook_secret\x27\s*=>\s*)\x27[^\x27]*\x27/", "\${1}\x27".$argv[2]."\x27", $s, 1, $cnt); if(!$cnt){fwrite(STDERR,"webhook_secret qatori topilmadi\n"); exit(1);} file_put_contents($f,$n);' "$SITE/inc/config.php" "$SEC"
  echo "GegoVPN webhook siri yaratildi"
fi
BASE=$(php -r '$c=require "'$AT'/config.php"; echo preg_replace("~/avtotolov$~","",rtrim($c["public"]??"","/"));')
[ -n "$BASE" ] || { echo "AvtoTolov manzili topilmadi (upgrade.sh ni ishga tushiring)"; exit 1; }
sudo -u www-data php -r 'require "'$AT'/inc/lib.php"; set_setting("gego_url", $argv[1]); set_setting("gego_secret", $argv[2]); echo "Ulandi: ".$argv[1]."\n";' "$BASE/humo.php" "$SEC"
# sinov: 1 so'm (hech qaysi hisobga mos kelmaydi) -> {"matched":false}
R=$(curl -s -m 15 -X POST "$BASE/humo.php" -H "x-secret: $SEC" -H 'Content-Type: application/json' -d '{"amount":1,"card":"humo"}')
echo "GegoVPN javobi: $R"
echo "$R" | grep -q '"matched"' && echo "Tayyor ✅" || { echo "Javob kutilganday emas. nginx/PHP xatosini tekshiring"; exit 1; }
unset SEC
