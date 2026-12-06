#!/usr/bin/env bash
# MOSKVA serverida: parolli SOCKS5 proksi (TCP+UDP). Telegram trafigi Cloudflare orqali Germaniyaga uzatiladi.
# Talab: UUID (tg_relay_user.sh chiqargan). Boshqa xizmatlarga (socat 2053, nginx) tegmaydi.
set -u
export DEBIAN_FRONTEND=noninteractive
: "${UUID:?UUID kerak}"
PORT=${PORT:-1080}; DOM=v.gegonet.uz; WSP=/gego; UP=2053
echo "1/5 Xray o'rnatilmoqda..."
if ! command -v xray >/dev/null; then
  bash -c "$(curl -fsSL https://github.com/XTLS/Xray-install/raw/main/install-release.sh)" @ install >/dev/null 2>&1 || { echo "❌ Xray o'rnatilmadi"; exit 1; }
fi
command -v xray >/dev/null || { echo "❌ xray topilmadi"; exit 1; }
PASS=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 18); USERN=xab
IP=$(curl -s -m 8 https://api.ipify.org)
echo "2/5 Sozlama..."
mkdir -p /usr/local/etc/xray
cat > /usr/local/etc/xray/config.json <<CONF
{
  "log": {"loglevel": "warning"},
  "inbounds": [{"tag": "tgin", "listen": "0.0.0.0", "port": $PORT, "protocol": "socks",
    "settings": {"auth": "password", "accounts": [{"user": "$USERN", "pass": "$PASS"}], "udp": true, "ip": "$IP"}}],
  "outbounds": [
    {"tag": "de", "protocol": "vless", "settings": {"vnext": [{"address": "$DOM", "port": $UP, "users": [{"id": "$UUID", "encryption": "none"}]}]},
      "streamSettings": {"network": "ws", "security": "tls", "tlsSettings": {"serverName": "$DOM", "fingerprint": "chrome", "alpn": ["http/1.1"]}, "wsSettings": {"path": "$WSP", "headers": {"Host": "$DOM"}}}},
    {"tag": "block", "protocol": "blackhole"}
  ],
  "routing": {"rules": [{"type": "field", "ip": ["geoip:private"], "outboundTag": "block"}, {"type": "field", "inboundTag": ["tgin"], "outboundTag": "de"}]}
}
CONF
xray run -test -config /usr/local/etc/xray/config.json >/dev/null 2>&1 || { echo "❌ sozlama xato:"; xray run -test -config /usr/local/etc/xray/config.json 2>&1 | tail -5; exit 1; }
mkdir -p /etc/systemd/system/xray.service.d
printf '[Service]\nCPUQuota=60%%\nMemoryMax=400M\nNice=10\n' > /etc/systemd/system/xray.service.d/limits.conf
systemctl daemon-reload; systemctl enable xray >/dev/null 2>&1; systemctl restart xray; sleep 2
echo "3/5 Port ochilmoqda..."
command -v ufw >/dev/null && { ufw allow $PORT/tcp >/dev/null; ufw allow $PORT/udp >/dev/null; } || true
echo "4/5 Tekshiruv..."
systemctl is-active xray
R=$(curl -s -m 20 --socks5-hostname "$USERN:$PASS@127.0.0.1:$PORT" -o /dev/null -w '%{http_code}' https://api.telegram.org/)
D=$(timeout 8 bash -c "exec 3<>/dev/tcp/127.0.0.1/$PORT" 2>/dev/null && echo ok)
# Telegram ma'lumot serveriga proksi orqali ulanish (asosiy sinov)
DC=$(curl -s -m 20 --socks5-hostname "$USERN:$PASS@127.0.0.1:$PORT" -o /dev/null -w '%{http_code}' --connect-timeout 15 https://149.154.167.51/ -k)
echo "   api.telegram.org: $R   Telegram DC: $DC   (0 bo'lmasa — ulanmadi)"
echo "5/5 Natija:"
if [ "$DC" != "000" ] && [ "$R" != "000" ]; then
  echo "Tayyor ✅"
  echo
  echo "Xabarchi uchun SOCKS5 proksi:"
  echo "  Manzil:  $IP"
  echo "  Port:    $PORT"
  echo "  Login:   $USERN"
  echo "  Parol:   $PASS"
  echo
  echo "(Parolni faqat Xabarchi chatiga yozing, boshqa joyga emas.)"
else
  echo "⚠️ Telegram'ga yo'l ochilmadi. Skrinshot yuboring (journalctl -u xray -n 20)."
fi
