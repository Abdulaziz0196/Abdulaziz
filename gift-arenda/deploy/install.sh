#!/usr/bin/env bash
# Gift Arenda'ni VPS'ga o'rnatadi: https://nft.gegonet.uz:8443
#  - Avval FAQAT nft.gegonet.uz ga tegishli eski nginx sozlamalari, papkalar va xizmatlarni o'chiradi
#    (hammasi /root/nft-backup-<sana>/ ga zaxiralanadi). Boshqa domen/subdomenlar, Marzban, Xray, gegovpn tegilmaydi.
#  - Node 22, systemd xizmati (gift-arenda), nginx (8443 SSL, Cloudflare orqali), kundalik zaxira.
# Ishga tushirish (VPS'da, root):
#   curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/claude/gifted-tesla-1be3ck/gift-arenda/deploy/install.sh | bash
# Qayta ishga tushirsangiz — kod yangilanadi, sozlamalar va baza saqlanadi.
set -eu
export DEBIAN_FRONTEND=noninteractive
REF=${REF:-claude/gifted-tesla-1be3ck}
DOM=${DOM:-nft.gegonet.uz}
PORT=${PORT:-8443}                 # Cloudflare qo'llaydigan HTTPS port (443 da Reality turibdi)
APP_PORT=${APP_PORT:-3100}
NGX=${NGX:-/etc/nginx}
APP=/opt/gift-arenda; DATA=/var/lib/gift-arenda; ENVF=/etc/gift-arenda.env; CERTS=/etc/gift-arenda
TS=$(date +%Y%m%d-%H%M%S); BK=/root/nft-backup-$TS
PROTECTED_UNITS='^(nginx|php.*|xray|marzban.*|docker|containerd|ssh|sshd|gift-arenda|systemd-.*|cron|ufw)\.service$'
[ "$(id -u)" = 0 ] || { echo "root bilan ishga tushiring"; exit 1; }
domre=$(printf '%s' "$DOM" | sed 's/\./\\./g')

# ---------------------------------------------------------------- 1. eski nft.gegonet.uz ni tozalash
echo "1/7 Eski $DOM qoldiqlarini qidirish..."
files=$(grep -rlE "server_name[^;]*[[:space:]]$domre([[:space:];]|$)" "$NGX/conf.d" "$NGX/sites-enabled" "$NGX/sites-available" 2>/dev/null | sort -u || true)
own="$NGX/conf.d/gift-arenda.conf"
mkdir -p "$BK"
roots=""; ports=""
for f in $files; do
  [ "$f" = "$own" ] && continue
  real=$(readlink -f "$f")
  # Faylda boshqa domenlar ham bo'lsa — uni o'chirmaymiz, boshqalarga tegmaslik uchun.
  others=$(grep -oE 'server_name[^;]*;' "$real" | sed 's/server_name//; s/;//' | tr ' \t' '\n\n' | grep -v -E "^($domre|_?)$" | sort -u || true)
  if [ -n "$others" ]; then
    # Fayl boshqa domenlar bilan umumiy: faqat server_name ichidan $DOM so'zini olib tashlaymiz.
    cp -a "$real" "$BK/$(basename "$real").orig"
    sed -i -E "/server_name/ s/([[:space:]])$domre([[:space:];])/\1\2/g" "$real"
    echo "   $f: boshqa domenlar ($(echo $others | tr '\n' ' ')) saqlandi, faqat $DOM nomi olib tashlandi"
    continue
  fi
  roots="$roots $(grep -oE '(^|[;{[:space:]])(root|alias)[[:space:]]+[^;[:space:]]+' "$real" | awk '{print $NF}' || true)"
  ports="$ports $(grep -oE 'proxy_pass[[:space:]]+https?://(127\.0\.0\.1|localhost|0\.0\.0\.0)?:?[0-9]+' "$real" | grep -oE '[0-9]+$' || true)"
  cp -a "$real" "$BK/" 2>/dev/null || true
  echo "   o'chirildi: $f"
  rm -f "$f"
  # sites-available <-> sites-enabled juftligi
  for twin in "$NGX/sites-enabled/$(basename "$f")" "$NGX/sites-available/$(basename "$f")"; do
    [ -e "$twin" ] || [ -L "$twin" ] || continue
    if [ "$(readlink -f "$twin")" = "$real" ] || [ "$twin" = "$real" ]; then rm -f "$twin"; fi
  done
done
protected() {
  case "$1" in
    ""|/|/var|/var/www|/var/www/html|/usr/share/nginx/html|/root|/root/*|/opt|/srv|/home) return 0;;
    /etc|/etc/*|/usr|/usr/*|/var/lib|/var/lib/*|/var/www/gego|/var/www/gego/*|/var/www/gegovpn|/var/www/gegovpn/*|/opt/marzban*|/opt/gift-arenda*) return 0;;
    /home/*) [ "$(printf '%s' "$1" | tr -cd / | wc -c)" -le 2 ] && return 0;;
  esac
  return 1
}
for r in $roots; do
  r=${r%/}
  if protected "$r"; then echo "   (umumiy papka, tegilmadi: $r)"; continue; fi
  [ -d "$r" ] || continue
  if grep -rqsF "$r" "$NGX/conf.d" "$NGX/sites-enabled" 2>/dev/null; then echo "   (boshqa sayt ishlatadi, tegilmadi: $r)"; continue; fi
  mkdir -p "$BK/files"; mv "$r" "$BK/files/" && echo "   papka zaxiraga ko'chirildi: $r"
done
for p in $ports; do
  [ "$p" = "$APP_PORT" ] && continue
  pid=$(ss -ltnpH "sport = :$p" 2>/dev/null | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2 || true)
  [ -n "$pid" ] || continue
  unit=$(ps -o unit= -p "$pid" 2>/dev/null | tr -d ' ' || true)
  if [ -n "$unit" ] && echo "$unit" | grep -qE '\.service$' && ! echo "$unit" | grep -qE "$PROTECTED_UNITS"; then
    uf=$(systemctl show -p FragmentPath --value "$unit" 2>/dev/null || true)
    [ -f "$uf" ] && cp -a "$uf" "$BK/"
    systemctl disable --now "$unit" >/dev/null 2>&1 && echo "   xizmat to'xtatildi: $unit (port $p)"
  elif command -v pm2 >/dev/null && pm2 jlist 2>/dev/null | grep -q "\"pid\":$pid"; then
    name=$(pm2 jlist | python3 -c "import sys,json;print(next((x['name'] for x in json.load(sys.stdin) if x.get('pid')==$pid),''))")
    [ -n "$name" ] && pm2 delete "$name" >/dev/null && pm2 save >/dev/null && echo "   pm2 jarayoni o'chirildi: $name (port $p)"
  else
    echo "   ⚠️  $p portida eski jarayon bor (pid $pid, $(ps -o comm= -p $pid)) — Docker yoki noma'lum, tegilmadi."
  fi
done
[ -n "$(ls -A "$BK")" ] && echo "   zaxira: $BK" || { rmdir "$BK"; echo "   eski narsa topilmadi"; }
[ "${CLEAN_ONLY:-0}" = 1 ] && exit 0

# ---------------------------------------------------------------- 2. Node.js 22
echo "2/7 Node.js..."
need=1
if command -v node >/dev/null; then
  v=$(node -e 'const [a,b]=process.versions.node.split(".").map(Number);console.log(a>22||(a===22&&b>=5)?1:0)')
  [ "$v" = 1 ] && need=0
fi
if [ $need = 1 ]; then
  apt-get update -y >/dev/null 2>&1 || true
  apt-get install -y ca-certificates curl gnupg >/dev/null 2>&1
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null 2>&1
  apt-get install -y nodejs >/dev/null 2>&1
fi
command -v nginx >/dev/null || apt-get install -y nginx >/dev/null 2>&1
command -v sqlite3 >/dev/null || apt-get install -y sqlite3 >/dev/null 2>&1 || true
NODE=$(command -v node); echo "   $($NODE -v)"

# ---------------------------------------------------------------- 3. kod
echo "3/7 Kodni yuklash ($REF)..."
T=$(mktemp -d)
curl -fsSL "https://codeload.github.com/Abdulaziz0196/Abdulaziz/tar.gz/$REF" -o "$T/c.tgz"
tar -xzf "$T/c.tgz" -C "$T" --wildcards '*/gift-arenda/*' --strip-components=2
rm -rf "$APP.new"; mkdir -p "$APP.new"; cp -a "$T/src" "$T/web" "$T/package.json" "$APP.new/"; rm -rf "$T"
rm -rf "$APP.old"; [ -d "$APP" ] && mv "$APP" "$APP.old"; mv "$APP.new" "$APP"
id giftarenda >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin giftarenda
mkdir -p "$DATA"; chown giftarenda:giftarenda "$DATA"; chmod 750 "$DATA"

# ---------------------------------------------------------------- 4. sozlamalar
echo "4/7 Sozlamalar..."
if [ ! -f "$ENVF" ]; then
  exec 3</dev/tty
  read -r -s -p "   Bot tokeni (@BotFather): " BT <&3; echo
  read -r -p "   Admin Telegram ID (bir nechta bo'lsa vergul bilan): " AID <&3
  [ -n "${ADMIN_PASSWORD:-}" ] || read -r -s -p "   Admin panel paroli (/admin uchun): " ADMIN_PASSWORD <&3; echo
  umask 077
  cat > "$ENVF" <<ENV
BOT_TOKEN=$BT
ADMIN_IDS=$AID
ADMIN_PASSWORD=${ADMIN_PASSWORD:-}
BASE_URL=https://$DOM
PORT=$APP_PORT
DB_FILE=$DATA/gift-arenda.db
COMMISSION_PCT=10
NODE_ENV=production
ENV
  umask 022
else
  sed -i "s#^BASE_URL=.*#BASE_URL=https://$DOM#; s#^PORT=.*#PORT=$APP_PORT#" "$ENVF"
  # Parol berilgan bo'lsa (ADMIN_PASSWORD=... bash) — yangilaymiz; kod/GitHub'da parol saqlanmaydi.
  if [ -n "${ADMIN_PASSWORD:-}" ]; then
    grep -q '^ADMIN_PASSWORD=' "$ENVF" && sed -i "s#^ADMIN_PASSWORD=.*#ADMIN_PASSWORD=${ADMIN_PASSWORD}#" "$ENVF" || echo "ADMIN_PASSWORD=${ADMIN_PASSWORD}" >> "$ENVF"
    echo "   admin paroli yangilandi"
  fi
  echo "   mavjud $ENVF saqlandi"
fi
chmod 600 "$ENVF"

# ---------------------------------------------------------------- 5. systemd
echo "5/7 Xizmat (gift-arenda)..."
cat > /etc/systemd/system/gift-arenda.service <<UNIT
[Unit]
Description=Gift Arenda (Telegram Mini App)
After=network-online.target
Wants=network-online.target

[Service]
User=giftarenda
EnvironmentFile=$ENVF
WorkingDirectory=$APP
ExecStart=$NODE --no-warnings $APP/src/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable gift-arenda >/dev/null 2>&1
systemctl restart gift-arenda
ok=0
for i in $(seq 1 20); do curl -s --max-time 2 "http://127.0.0.1:$APP_PORT/api/config" >/dev/null && { ok=1; break; }; sleep 1; done
if [ $ok = 1 ]; then rm -rf "$APP.old"; echo "   ishlayapti"; else
  echo "❌ Ilova ishga tushmadi:"; journalctl -u gift-arenda -n 30 --no-pager
  if [ -d "$APP.old" ]; then rm -rf "$APP"; mv "$APP.old" "$APP"; systemctl restart gift-arenda; echo "   eski versiyaga qaytarildi"; fi
  exit 1
fi

# ---------------------------------------------------------------- 6. nginx
echo "6/7 nginx ($DOM:$PORT)..."
owner=$(ss -ltnpH "sport = :$PORT" 2>/dev/null | grep -oE '"[^"]+"' | head -1 | tr -d '"' || true)
if [ -n "$owner" ] && [ "$owner" != nginx ]; then echo "❌ $PORT portini '$owner' band qilgan. PORT=2083 bilan qayta ishga tushiring."; exit 1; fi
mkdir -p "$CERTS"
[ -f "$CERTS/origin.crt" ] || openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$DOM" \
  -keyout "$CERTS/origin.key" -out "$CERTS/origin.crt" >/dev/null 2>&1
chmod 600 "$CERTS/origin.key"
cat > "$own" <<CONF
# Gift Arenda — $DOM (deploy/install.sh yaratgan)
server {
    listen $PORT ssl;
    listen 80;
    server_name $DOM;
    ssl_certificate $CERTS/origin.crt;
    ssl_certificate_key $CERTS/origin.key;
    client_max_body_size 1m;
    add_header X-Content-Type-Options nosniff always;
    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
    }
}
CONF
if ! nginx -t >/dev/null 2>&1; then nginx -t; echo "❌ nginx sozlamasida xato, o'zgarish bekor qilindi"; rm -f "$own"; exit 1; fi
systemctl reload nginx
command -v ufw >/dev/null && ufw status | grep -q active && ufw allow $PORT/tcp >/dev/null || true
cat > /etc/cron.daily/gift-arenda-backup <<BKP
#!/bin/sh
D=/root/backups; mkdir -p \$D
sqlite3 $DATA/gift-arenda.db ".backup '\$D/gift-arenda-\$(date +%Y%m%d).db'" 2>/dev/null
find \$D -name 'gift-arenda-*' -mtime +14 -delete
BKP
chmod +x /etc/cron.daily/gift-arenda-backup

# ---------------------------------------------------------------- 7. tekshiruv
echo "7/7 Tekshiruv..."
L=$(curl -sk --max-time 8 -H "Host: $DOM" "https://127.0.0.1:$PORT/api/config" | head -c 120)
echo "   nginx: $L"
IP=$(getent ahostsv4 "$DOM" | awk '{print $1}' | head -1)
MYIP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
BOT=$(echo "$L" | sed -n 's/.*"bot":"\([^"]*\)".*/\1/p')
if [ -z "$IP" ]; then
  echo "   ⚠️  $DOM DNS'da topilmadi: Cloudflare → DNS → A yozuv 'nft' → $MYIP, Proxied (to'q sariq bulut)."
elif [ -n "$MYIP" ] && [ "$IP" = "$MYIP" ]; then
  echo "   ⚠️  $DOM to'g'ridan-to'g'ri serverga qarayapti ($IP) — bulut KULRANG. 443-portda Xray turgani uchun"
  echo "       sayt ochilmaydi. Cloudflare → DNS → 'nft' yozuvini Proxied (to'q sariq bulut) qiling."
else
  echo "   DNS: $DOM → $IP (Cloudflare orqali)"
fi
P=$(curl -s --max-time 12 "https://$DOM/api/config" | head -c 120 || true)
if echo "$P" | grep -q commission; then
  echo "✅ Tayyor: https://$DOM"
else
  P2=$(curl -s --max-time 12 "https://$DOM:$PORT/api/config" | head -c 120 || true)
  echo
  if echo "$P2" | grep -q commission; then
    echo "⚠️  https://$DOM:$PORT ishlayapti, lekin portsiz https://$DOM hali yo'q."
  else
    echo "⚠️  Server ichida ishlayapti, lekin internetdan hali ochilmadi."
  fi
  cat <<HELP
   Portsiz manzil uchun Cloudflare'da (bir marta, bepul):
     1) DNS → A yozuv: nft → ${MYIP:-VPS IP}, Proxy status: Proxied (to'q sariq bulut)
     2) SSL/TLS → Overview → Full
     3) Rules → Origin Rules → Create rule
          Rule name: nft-port
          If: Hostname  equals  $DOM
          Then: Destination Port → Rewrite to → $PORT
        → Deploy
   Shundan keyin 1–2 daqiqada https://$DOM ochiladi (443/Xray'ga tegilmaydi).
   Tekshirish: curl -s https://$DOM/api/config
HELP
fi
echo
echo "Oxirgi qadam — @BotFather'da:"
echo "  1) /mybots → @${BOT:-sizning_bot} → Bot Settings → Configure Mini App → URL: https://$DOM"
echo "     (Menu Button ham bot o'zi https://$DOM ga sozlaydi)"
echo "  2) Bot Settings → Business Mode → Turn on"
echo "Sayt (Telegram'siz ham ishlaydi): https://$DOM — kirish bot orqali bir martalik kod bilan."
echo "Loglar: journalctl -u gift-arenda -f    Sozlamalar: $ENVF    Baza: $DATA"
