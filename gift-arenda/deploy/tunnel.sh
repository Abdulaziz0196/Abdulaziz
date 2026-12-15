#!/usr/bin/env bash
# Cloudflare Tunnel: nft.gegonet.uz ni port/Origin Rule/sertifikatsiz ochadi.
# Server Cloudflare'ga o'zi ulanadi (chiquvchi ulanish), 443-portdagi Xray'ga TEGILMAYDI.
# Ishlatish (VPS'da, root):   curl -fsSL <shu fayl> | CF_TUNNEL_TOKEN='eyJ...' bash
set -eu
[ "$(id -u)" = 0 ] || { echo "root bilan ishga tushiring"; exit 1; }
APP_PORT=${APP_PORT:-3100}; DOM=${DOM:-nft.gegonet.uz}
TOKEN=${CF_TUNNEL_TOKEN:-}
[ -n "$TOKEN" ] || { read -r -s -p "Tunnel tokeni (eyJ... bilan boshlanadi): " TOKEN </dev/tty; echo; }
[ -n "$TOKEN" ] || { echo "token kerak"; exit 1; }
curl -fsS --max-time 4 "http://127.0.0.1:$APP_PORT/healthz" >/dev/null || { echo "❌ gift-arenda ishlamayapti (127.0.0.1:$APP_PORT). Avval install.sh ni ishga tushiring."; exit 1; }

if systemctl list-unit-files 2>/dev/null | grep -q '^cloudflared\.service'; then
  echo "⚠️  Bu serverda cloudflared allaqachon o'rnatilgan (boshqa sayt uchun bo'lishi mumkin) — tegilmadi."
  echo "   O'sha tunnel'ga Cloudflare panelidan Public Hostname qo'shing: $DOM → HTTP → localhost:$APP_PORT"
  exit 0
fi
if ! command -v cloudflared >/dev/null; then
  case "$(uname -m)" in x86_64) A=amd64;; aarch64|arm64) A=arm64;; *) echo "noma'lum arxitektura"; exit 1;; esac
  echo "cloudflared yuklanmoqda..."
  curl -fsSL -o /tmp/cloudflared.deb "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-$A.deb"
  dpkg -i /tmp/cloudflared.deb >/dev/null; rm -f /tmp/cloudflared.deb
fi
cloudflared service install "$TOKEN" >/dev/null
for i in $(seq 1 20); do systemctl is-active --quiet cloudflared && break; sleep 1; done
systemctl is-active --quiet cloudflared && echo "✅ cloudflared ishlayapti" || { echo "❌ cloudflared ishga tushmadi: journalctl -u cloudflared -n 30"; exit 1; }
echo "Tekshirilmoqda (Public Hostname qo'shilgan bo'lsa, 1 daqiqada ochiladi)..."
for i in $(seq 1 12); do
  c=$(curl -s --max-time 8 -o /dev/null -w '%{http_code}' "https://$DOM/healthz" || true)
  [ "$c" = 200 ] && { echo "✅ https://$DOM ochiladi"; exit 0; }; sleep 5
done
echo "⚠️  https://$DOM hali javob bermayapti (kod: $c). Cloudflare panelida tunnel → Public Hostname: nft / gegonet.uz / HTTP / localhost:$APP_PORT bo'lishi kerak."
