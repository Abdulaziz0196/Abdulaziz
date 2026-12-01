#!/usr/bin/env bash
# Qobiq: one-step installer for a VPS (Ubuntu / Debian), run as root.
#   sudo bash install.sh terminal.sizning-domen.uz     (recommended: HTTPS with an automatic certificate)
#   sudo bash install.sh --insecure                    (no domain: plain HTTP, passwords travel unencrypted!)
# Run it again at any time to update; your token and sessions settings are kept.
set -euo pipefail

ARG="${1:-}"
[ "$(id -u)" = 0 ] || { echo "Root bilan ishga tushiring:  sudo bash install.sh domen.uz"; exit 1; }
[ -n "$ARG" ] || { echo "Foydalanish:  sudo bash install.sh terminal.sizning-domen.uz"; exit 1; }
INSECURE=0; DOMAIN=""
if [ "$ARG" = "--insecure" ]; then INSECURE=1; else DOMAIN="$ARG"; fi

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if   [ -f "$HERE/server/bridge.js" ]; then SRC_SERVER="$HERE/server"; SRC_WEB="$HERE/web"          # zip layout
elif [ -f "$HERE/bridge.js" ];        then SRC_SERVER="$HERE";        SRC_WEB="$HERE/../docs/terminal"   # git layout
else echo "bridge.js topilmadi"; exit 1; fi
[ -f "$SRC_WEB/index.html" ] || { echo "Veb fayllar topilmadi: $SRC_WEB"; exit 1; }

say() { printf '\n==> %s\n' "$*"; }
export DEBIAN_FRONTEND=noninteractive

say "Paketlar o'rnatilmoqda (nodejs, npm, openssl)"
apt-get update -y
apt-get install -y nodejs npm openssl curl ca-certificates
NODE_MAJOR="$(node -v | sed 's/^v//; s/\..*//')"
if [ "$NODE_MAJOR" -lt 16 ]; then
  say "Node.js eski (v$NODE_MAJOR). Yangisi o'rnatilmoqda (NodeSource, v20)"
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

say "Fayllar /opt/qobiq ga nusxalanmoqda"
id qobiq >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin qobiq
mkdir -p /opt/qobiq/server /opt/qobiq/web /var/lib/qobiq
tar -C "$SRC_SERVER" --exclude=node_modules --exclude=known_hosts.json -cf - . | tar -C /opt/qobiq/server -xf -
rm -rf /opt/qobiq/web && mkdir -p /opt/qobiq/web && cp -r "$SRC_WEB"/. /opt/qobiq/web/
( cd /opt/qobiq/server && npm install --production --no-audit --no-fund )
chown -R qobiq:qobiq /var/lib/qobiq

say "Sozlamalar"
if [ -f /etc/qobiq.env ] && grep -q '^BRIDGE_TOKEN=' /etc/qobiq.env; then
  TOKEN="$(grep '^BRIDGE_TOKEN=' /etc/qobiq.env | cut -d= -f2-)"; echo "Mavjud token saqlab qolindi."
else
  TOKEN="$(openssl rand -hex 24)"
fi
{
  echo "BRIDGE_TOKEN=$TOKEN"
  echo "ALLOW_HOSTS=127.0.0.1"
  echo "PORT=8022"
  echo "SESSION_TTL_MIN=10080"
  echo "WEB_ROOT=/opt/qobiq/web"
  echo "KNOWN_HOSTS_FILE=/var/lib/qobiq/known_hosts.json"
  if [ "$INSECURE" = 1 ]; then echo "BIND=0.0.0.0"; else echo "BIND=127.0.0.1"; echo "TRUST_PROXY=1"; fi
} > /etc/qobiq.env
chmod 600 /etc/qobiq.env

cat > /etc/systemd/system/qobiq-bridge.service <<'UNIT'
[Unit]
Description=Qobiq bridge (web terminal and SSH)
After=network-online.target
Wants=network-online.target

[Service]
User=qobiq
WorkingDirectory=/opt/qobiq/server
EnvironmentFile=/etc/qobiq.env
ExecStart=/usr/bin/env node bridge.js
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/qobiq

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable qobiq-bridge >/dev/null
systemctl restart qobiq-bridge

if [ "$INSECURE" = 0 ]; then
  say "HTTPS: Caddy ($DOMAIN)"
  if ! command -v caddy >/dev/null 2>&1; then
    apt-get install -y caddy || {
      apt-get install -y debian-keyring debian-archive-keyring apt-transport-https gnupg
      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
      apt-get update -y && apt-get install -y caddy
    }
  fi
  mkdir -p /etc/caddy
  if ! grep -q "^$DOMAIN" /etc/caddy/Caddyfile 2>/dev/null; then
    [ -f /etc/caddy/Caddyfile ] && cp /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.bak.$(date +%s)"
    printf '\n%s {\n\treverse_proxy 127.0.0.1:8022\n}\n' "$DOMAIN" >> /etc/caddy/Caddyfile
  fi
  systemctl enable caddy >/dev/null; systemctl restart caddy
  command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q active && { ufw allow 80/tcp; ufw allow 443/tcp; } || true
fi

sleep 1
systemctl is-active --quiet qobiq-bridge && STATUS="ishlayapti" || STATUS="ISHLAMAYAPTI (journalctl -u qobiq-bridge -n 30)"
PWAUTH="$(sshd -T 2>/dev/null | awk '/^passwordauthentication/{print $2}')"

echo
echo "=============================================================="
echo " Qobiq o'rnatildi. Bridge: $STATUS"
if [ "$INSECURE" = 1 ]; then echo " Manzil : http://SERVER_IP:8022   (HTTPS yo'q: parol ochiq ketadi!)"
else echo " Manzil : https://$DOMAIN"; fi
echo " Token  : $TOKEN"
echo "          (fayl: /etc/qobiq.env)"
echo " Telefonda manzilni oching -> VPS ga ulanish formasi tayyor turadi:"
echo "   token ni kiriting, saqlang, so'ng SSH parolingizni kiriting."
if [ "$PWAUTH" = "no" ]; then
  echo
  echo " DIQQAT: bu serverda SSH parol bilan kirish o'chiq (PasswordAuthentication no)."
  echo " Bridge parol bilan kiradi. Yoqing yoki README-UZ.md dagi 'kalit bilan' bo'limiga qarang."
fi
echo "=============================================================="
