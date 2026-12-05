#!/usr/bin/env bash
# GegoVPN: VPN serverini (Ubuntu 22.04/24.04, root) o'rnatadi: Docker + Marzban + Xray VLESS Reality.
# Ishga tushirish:  curl -fsSL <shu faylning raw manzili> | bash
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "root bo'lib ishga tushiring"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
DIR=/opt/marzban; DATA=/var/lib/marzban; TAG="VLESS TCP REALITY"
SNI="${GEGO_SNI:-www.microsoft.com}"

echo "==> 1/6 Paketlar"
apt-get update -y >/dev/null
apt-get install -y curl openssl ufw ca-certificates >/dev/null

echo "==> 2/6 Docker"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh >/dev/null
systemctl enable --now docker >/dev/null 2>&1 || true

IP=$(curl -4 -fsS --max-time 10 https://api.ipify.org || hostname -I | awk '{print $1}')
mkdir -p "$DIR" "$DATA"
if [ -f "$DIR/.env" ] && grep -q '^SUDO_PASSWORD=' "$DIR/.env"; then
  PASS=$(grep '^SUDO_PASSWORD=' "$DIR/.env" | cut -d= -f2-)   # qayta ishga tushirilsa, parol o'zgarmaydi
else
  PASS=$(openssl rand -hex 14)
fi
ADMIN=gego

echo "==> 3/6 Reality kalitlari"
docker pull gozargah/marzban:latest >/dev/null
KEYS=$(docker run --rm --entrypoint sh gozargah/marzban:latest -c 'xray x25519 2>&1 || /usr/local/bin/xray x25519 2>&1')
PRIV=$(echo "$KEYS" | awk -F': *' 'NR==1{print $2}' | tr -d ' \r')
[ -n "$PRIV" ] || { echo "Reality kaliti olinmadi:"; echo "$KEYS"; exit 1; }
SID=$(openssl rand -hex 8)

echo "==> 4/6 Sozlamalar"
cat > "$DIR/docker-compose.yml" <<YML
services:
  marzban:
    image: gozargah/marzban:latest
    restart: always
    env_file: .env
    network_mode: host
    volumes:
      - $DATA:/var/lib/marzban
YML
cat > "$DIR/.env" <<ENV
UVICORN_HOST=0.0.0.0
UVICORN_PORT=8000
SUDO_USERNAME=$ADMIN
SUDO_PASSWORD=$PASS
SQLALCHEMY_DATABASE_URL=sqlite:////var/lib/marzban/db.sqlite3
XRAY_JSON=/var/lib/marzban/xray_config.json
XRAY_SUBSCRIPTION_URL_PREFIX=http://$IP:8000
ENV
chmod 600 "$DIR/.env"
if [ ! -f "$DATA/xray_config.json" ]; then
cat > "$DATA/xray_config.json" <<JSON
{
  "log": {"loglevel": "warning"},
  "inbounds": [{
    "tag": "$TAG", "listen": "0.0.0.0", "port": 443, "protocol": "vless",
    "settings": {"clients": [], "decryption": "none"},
    "streamSettings": {
      "network": "tcp", "security": "reality",
      "realitySettings": {"show": false, "dest": "$SNI:443", "xver": 0, "serverNames": ["$SNI"], "privateKey": "$PRIV", "shortIds": ["$SID"]}
    },
    "sniffing": {"enabled": true, "destOverride": ["http", "tls", "quic"]}
  }],
  "outbounds": [{"protocol": "freedom", "tag": "DIRECT"}, {"protocol": "blackhole", "tag": "BLOCK"}],
  "routing": {"rules": [{"type": "field", "protocol": ["bittorrent"], "outboundTag": "BLOCK"}]}
}
JSON
fi

echo "==> 5/6 Xavfsizlik devori (22, 443, 8000)"
ufw allow 22/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 8000/tcp >/dev/null
ufw --force enable >/dev/null

echo "==> 6/6 Marzban ishga tushmoqda"
(cd "$DIR" && docker compose up -d >/dev/null 2>&1 || docker-compose up -d)
TOKEN=""
for i in $(seq 1 60); do
  TOKEN=$(curl -fsS --max-time 5 -d "username=$ADMIN&password=$PASS" http://127.0.0.1:8000/api/admin/token 2>/dev/null | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p' || true)
  [ -n "$TOKEN" ] && break; sleep 3
done
[ -n "$TOKEN" ] || { echo "Marzban javob bermadi. Jurnal:"; docker logs --tail 40 marzban-marzban-1 2>&1 || true; exit 1; }

echo "==> Tekshiruv: sinov foydalanuvchi"
RES=$(curl -fsS -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"username\":\"selftest\",\"status\":\"active\",\"data_limit\":0,\"proxies\":{\"vless\":{\"flow\":\"xtls-rprx-vision\"}},\"inbounds\":{\"vless\":[\"$TAG\"]}}" http://127.0.0.1:8000/api/user || true)
SUB=$(echo "$RES" | sed -n 's/.*"subscription_url":"\([^"]*\)".*/\1/p')
case "$SUB" in http*) SUBURL="$SUB";; *) SUBURL="http://127.0.0.1:8000$SUB";; esac
LINK=$(curl -fsS --max-time 8 "$SUBURL" 2>/dev/null | head -c 300 || true)
curl -fsS -X DELETE -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/api/user/selftest >/dev/null 2>&1 || true

cat > /root/gegovpn-info.txt <<TXT
config.php ga yozing:
  'marzban_url'      => 'http://$IP:8000',
  'marzban_user'     => '$ADMIN',
  'marzban_pass'     => '$PASS',
  'marzban_inbounds' => ['$TAG'],
TXT
echo
echo "================ TAYYOR ================"
cat /root/gegovpn-info.txt
echo
echo "Sinov kaliti: ${LINK:-OLINMADI (yuqoridagi xatolarni yuboring)}"
echo "Bu ma'lumot /root/gegovpn-info.txt faylida ham saqlandi."
