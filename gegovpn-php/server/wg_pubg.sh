#!/bin/bash
# Moskva serveri: shaxsiy WireGuard (PUBG uchun), 1 ta iPhone klient. UDP, Cloudflare'siz.
set -e
DIR=/etc/wireguard
NET=10.77.0
export DEBIAN_FRONTEND=noninteractive

echo "1/5 Paketlar o'rnatilmoqda..."
apt-get update -qq </dev/null >/dev/null 2>&1 || true
apt-get install -y -qq wireguard qrencode iptables </dev/null >/dev/null 2>&1 || { echo "XATO: paketlar o'rnatilmadi"; exit 1; }

if [ -f $DIR/wg0.conf ]; then
  PORT=$(grep ListenPort $DIR/wg0.conf | awk '{print $3}')
else
  PORT=${PORT:-443}
  if ss -lun | grep -q ":$PORT "; then PORT=51820; fi
fi
IF=$(ip route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1);exit}}')
IP=$(curl -s -m 8 https://api.ipify.org </dev/null || true)
[ -z "$IP" ] && IP=178.159.94.42

echo "2/5 Kalitlar..."
mkdir -p $DIR; chmod 700 $DIR
if [ ! -f $DIR/wg0.conf ]; then
  umask 077
  wg genkey | tee $DIR/server.key | wg pubkey > $DIR/server.pub
  wg genkey | tee $DIR/client.key | wg pubkey > $DIR/client.pub
  wg genpsk > $DIR/psk.key
  cat > $DIR/wg0.conf <<CONF
[Interface]
Address = $NET.1/24
ListenPort = $PORT
PrivateKey = $(cat $DIR/server.key)
PostUp = iptables -I FORWARD -i wg0 -j ACCEPT; iptables -I FORWARD -o wg0 -j ACCEPT; iptables -t nat -A POSTROUTING -s $NET.0/24 -o $IF -j MASQUERADE
PostDown = iptables -D FORWARD -i wg0 -j ACCEPT; iptables -D FORWARD -o wg0 -j ACCEPT; iptables -t nat -D POSTROUTING -s $NET.0/24 -o $IF -j MASQUERADE

[Peer]
PublicKey = $(cat $DIR/client.pub)
PresharedKey = $(cat $DIR/psk.key)
AllowedIPs = $NET.2/32
CONF
  cat > $DIR/client_iphone.conf <<CONF
[Interface]
PrivateKey = $(cat $DIR/client.key)
Address = $NET.2/32
DNS = 1.1.1.1
MTU = 1280

[Peer]
PublicKey = $(cat $DIR/server.pub)
PresharedKey = $(cat $DIR/psk.key)
Endpoint = $IP:$PORT
AllowedIPs = 0.0.0.0/0
PersistentKeepalive = 25
CONF
fi

echo "3/5 Tarmoq sozlamalari..."
echo "net.ipv4.ip_forward=1" > /etc/sysctl.d/99-wg.conf
sysctl -p /etc/sysctl.d/99-wg.conf >/dev/null
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then ufw allow $PORT/udp >/dev/null; fi

echo "4/5 Ishga tushirilmoqda..."
systemctl enable wg-quick@wg0 >/dev/null 2>&1 || true
systemctl restart wg-quick@wg0
sleep 2
if ss -lun | grep -q ":$PORT "; then echo "  UDP port $PORT: ochiq ✅"; else echo "  ⚠️ UDP port $PORT tinglanmayapti"; fi
wg show wg0 | head -3

echo "5/5 QR kod. iPhone'dagi WireGuard ilovasida skaner qiling."
echo "(Telefonni yotiq qiling yoki shriftni kichraytiring, QR to'liq ko'rinsin.)"
qrencode -t ansiutf8 -m 1 < $DIR/client_iphone.conf
echo "Tayyor. Port: $PORT/udp  Manzil: $IP"
