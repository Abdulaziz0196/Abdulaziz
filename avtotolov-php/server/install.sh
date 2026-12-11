#!/bin/bash
# AvtoTolov: Business sinov botini serverga o'rnatadi. Token so'raladi (ekranda ko'rinmaydi), hech qayerga chop etilmaydi.
set -e
SITE=/var/www/gegovpn
DIR=$SITE/avtotolov
[ -d "$SITE" ] || { echo "Sayt papkasi topilmadi: $SITE"; exit 1; }
URL=$(php -r 'require "'$SITE'/inc/app.php"; echo public_url();')
ADMIN=$(php -r 'require "'$SITE'/inc/app.php"; echo cfg("admin_ids")[0];')
[ -n "$URL" ] || { echo "Sayt manzili aniqlanmadi"; exit 1; }
read -rsp "Bot tokenini yopishtiring (ko'rinmaydi) va Enter: " TOKEN </dev/tty; echo
SECRET=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
mkdir -p "$DIR" /var/lib/avtotolov
cat > "$DIR/webhook.php" <<'PHPEOF'
<?php
// AvtoTolov — 1-sinov: Telegram Business orqali ulangan chatlardan (HUMO Card, CardXabar) "pul tushdi" xabarini o'qiy olamizmi?
// Bu fayl hech qanday maxfiy ma'lumot saqlamaydi: token va admin ID config.php da (serverda, repoda yo'q).
$cfg = require __DIR__ . '/config.php';
if (!hash_equals((string)$cfg['secret'], (string)($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? ''))) { http_response_code(403); exit; }
$u = json_decode(file_get_contents('php://input') ?: '', true) ?: [];

function tg(string $m, array $p = []) {
    global $cfg;
    $ch = curl_init('https://api.telegram.org/bot' . $cfg['token'] . '/' . $m);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_POSTFIELDS => http_build_query($p)]);
    $r = curl_exec($ch); curl_close($ch);
    return json_decode((string)$r, true);
}
function note(string $t): void { global $cfg; tg('sendMessage', ['chat_id' => $cfg['admin'], 'text' => $t]); }
function logl(string $s): void { global $cfg; @file_put_contents($cfg['log'], date('c') . ' ' . $s . "\n", FILE_APPEND); }

if (isset($u['business_connection'])) {
    $b = $u['business_connection'];
    $s = !empty($b['is_enabled']) ? 'ULANDI' : 'uzildi';
    logl("business_connection $s user=" . ($b['user']['id'] ?? '?'));
    note("🔌 Business: $s (" . ($b['user']['first_name'] ?? '') . ")");
}
$m = $u['business_message'] ?? $u['edited_business_message'] ?? null;
if ($m) {
    $text = (string)($m['text'] ?? $m['caption'] ?? '');
    $who = $m['chat']['first_name'] ?? $m['chat']['title'] ?? $m['chat']['username'] ?? '?';
    $out = !empty($m['from']['id']) && !empty($m['chat']['id']) && $m['from']['id'] !== $m['chat']['id'];   // egasi yozgan xabar
    $amount = null;
    if (preg_match('/([\d.\s]+),(\d{2})\s*UZS/u', $text, $mm)) $amount = (int)preg_replace('/\D/', '', $mm[1]);
    $plus = (bool)preg_match('/➕|To.ldirish|\+\s*[\d]/u', $text);
    logl("business_message chat=" . ($m['chat']['id'] ?? '?') . " who=$who amount=" . var_export($amount, true) . ' plus=' . (int)$plus);
    note("📩 Business xabar\nChat: $who" . ($out ? ' (siz yozgansiz)' : '') . "\nSumma: " . ($amount === null ? '—' : $amount . " so'm") . ($plus ? ' · KIRIM ✅' : '') . "\n\n" . mb_substr($text, 0, 400));
}
if (isset($u['message']['text'])) {
    tg('sendMessage', ['chat_id' => $u['message']['chat']['id'], 'text' => "AvtoTolov sinov boti ishlayapti ✅\nTelegram → Sozlamalar → Business → Chatbots orqali meni ulang."]);
}
echo 'ok';
PHPEOF
php -r '$c=["token"=>$argv[1],"admin"=>(int)$argv[2],"secret"=>$argv[3],"log"=>"/var/lib/avtotolov/log.txt"]; file_put_contents($argv[4]."/config.php","<?php\nreturn ".var_export($c,true).";\n");' "$TOKEN" "$ADMIN" "$SECRET" "$DIR"
chown -R www-data:www-data "$DIR" /var/lib/avtotolov; chmod 640 "$DIR/config.php"
R=$(curl -s "https://api.telegram.org/bot$TOKEN/setWebhook" --data-urlencode "url=$URL/avtotolov/webhook.php" --data-urlencode "secret_token=$SECRET" --data-urlencode 'allowed_updates=["message","business_connection","business_message","edited_business_message"]')
echo "$R" | grep -q '"ok":true' && echo "Webhook ulandi ✅ ($URL/avtotolov/webhook.php)" || { echo "Webhook xato:"; echo "$R" | sed "s/$TOKEN/***/g"; exit 1; }
curl -s "https://api.telegram.org/bot$TOKEN/getMe" | grep -o '"username":"[^"]*"' | head -1
unset TOKEN
echo "Tayyor. Endi Telegram → Sozlamalar → Business → Chatbots da botni ulang."
