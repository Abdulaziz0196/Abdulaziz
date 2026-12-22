#!/bin/bash
# AvtoTolov: nega bot javob bermayotganini aniqlaydi. Token serverdagi config.php dan o'qiladi, ekranga chiqmaydi.
D=/var/www/gegovpn/avtotolov
[ -f "$D/config.php" ] || { echo "config.php yo'q: avval install.sh ni ishga tushiring"; exit 1; }
TOKEN=$(php -r '$c=require "'$D'/config.php"; echo $c["token"];')
SECRET=$(php -r '$c=require "'$D'/config.php"; echo $c["secret"];')
URL=$(php -r 'require "/var/www/gegovpn/inc/app.php"; echo public_url();')
echo "== 1. Telegram webhook holati"
curl -s "https://api.telegram.org/bot$TOKEN/getWebhookInfo" | php -r '$j=json_decode(stream_get_contents(STDIN),true)["result"]??[]; foreach(["url","pending_update_count","last_error_date","last_error_message","ip_address","allowed_updates"] as $k) if(isset($j[$k])) echo "$k: ".(is_array($j[$k])?implode(",",$j[$k]):$j[$k])."\n";'
echo "== 2. Serverdan o'zimiz chaqirib ko'ramiz ($URL/avtotolov/webhook.php)"
echo -n "HTTP: "; curl -s -o /tmp/avt_out -w "%{http_code}" -X POST -H "X-Telegram-Bot-Api-Secret-Token: $SECRET" -H "Content-Type: application/json" -d '{}' "$URL/avtotolov/webhook.php"; echo; echo -n "Javob: "; head -c 200 /tmp/avt_out; echo
echo "== 3. Ichki chaqiruv (127.0.0.1)"
echo -n "HTTP: "; curl -s -o /dev/null -w "%{http_code}" -X POST -H "X-Telegram-Bot-Api-Secret-Token: $SECRET" -H "Host: $(echo $URL | sed 's#https\?://##')" -d '{}' http://127.0.0.1/avtotolov/webhook.php; echo
echo "== 4. Xato loglari"
grep -h avtotolov /var/log/nginx/error.log 2>/dev/null | tail -5
tail -5 /var/lib/avtotolov/log.txt 2>/dev/null
unset TOKEN SECRET
