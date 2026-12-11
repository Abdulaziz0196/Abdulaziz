#!/bin/bash
# AvtoTolov: webhook'ni GegoVPN boti ishlatayotgan (Germaniyaga yetadigan) manzilga ko'chiradi. Tokenlar ekranga chiqmaydi.
D=/var/www/gegovpn/avtotolov
[ -f "$D/config.php" ] || { echo "avval install.sh"; exit 1; }
GTOKEN=$(php -r 'require "/var/www/gegovpn/inc/app.php"; echo cfg("bot_token");')
BASE=$(curl -s "https://api.telegram.org/bot$GTOKEN/getWebhookInfo" | php -r '$u=json_decode(stream_get_contents(STDIN),true)["result"]["url"]??""; $p=parse_url($u); echo isset($p["host"])?$p["scheme"]."://".$p["host"]:"";')
unset GTOKEN
[ -n "$BASE" ] || { echo "GegoVPN webhook manzili topilmadi"; exit 1; }
echo "GegoVPN webhook manzili: $BASE"
TOKEN=$(php -r '$c=require "'$D'/config.php"; echo $c["token"];')
SECRET=$(php -r '$c=require "'$D'/config.php"; echo $c["secret"];')
R=$(curl -s "https://api.telegram.org/bot$TOKEN/setWebhook" --data-urlencode "url=$BASE/avtotolov/webhook.php" --data-urlencode "secret_token=$SECRET" --data-urlencode "drop_pending_updates=true" --data-urlencode 'allowed_updates=["message","business_connection","business_message","edited_business_message"]')
echo "$R" | grep -q '"ok":true' && echo "Webhook ko'chirildi ✅ $BASE/avtotolov/webhook.php" || { echo "Xato:"; echo "$R" | sed "s/$TOKEN/***/g"; }
echo -n "Ichki sinov HTTP: "; curl -s -o /dev/null -m 10 -w "%{http_code}" -X POST -H "X-Telegram-Bot-Api-Secret-Token: $SECRET" -H "Content-Type: application/json" -d '{}' "$BASE/avtotolov/webhook.php"; echo
curl -s "https://api.telegram.org/bot$TOKEN/getWebhookInfo" | php -r '$j=json_decode(stream_get_contents(STDIN),true)["result"]??[]; foreach(["url","pending_update_count","last_error_message","ip_address"] as $k) if(isset($j[$k])) echo "$k: $j[$k]\n";'
unset TOKEN SECRET
