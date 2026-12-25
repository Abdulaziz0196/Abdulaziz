#!/bin/bash
# GegoVPN — Rossiya kirish serveri (ko'prik). Rossiya serverida root bilan:
#   curl -sL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/claude/gegovpn-admin/gegovpn-php/server/ru_relay.sh | bash
# 1) VPN: 2053 -> v.gegonet.uz:2053 (Cloudflare), server qayta yonsa ham ishlaydi
# 2) Mini App: https://ru.gegonet.uz -> https://s.gegonet.uz (Cloudflare orqali)
# Oldin Cloudflare DNS: A  ru  -> shu server IP, kulrang bulut (DNS only)
DOM=ru.gegonet.uz
ORIGIN=s.gegonet.uz
VPN=v.gegonet.uz
export DEBIAN_FRONTEND=noninteractive
echo "== 1/4 Paketlar o'rnatilmoqda (1-2 daqiqa)"
apt-get update -qq >/dev/null
apt-get install -y -qq socat nginx certbot python3-certbot-nginx >/dev/null || { echo "XATO: paketlar o'rnatilmadi"; exit 1; }

echo "== 2/4 VPN ko'prigi (2053) doimiy qilinmoqda"
for u in $(systemctl list-units --type=service --no-legend --plain 'run-*' | awk '{print $1}'); do systemctl stop "$u"; done
pkill socat 2>/dev/null; sleep 1
cat > /etc/systemd/system/gego-2053.service <<UNIT
[Unit]
Description=GegoVPN relay 2053 -> $VPN
After=network-online.target
Wants=network-online.target
[Service]
ExecStart=/usr/bin/socat TCP-LISTEN:2053,fork,reuseaddr,nodelay TCP:$VPN:2053,nodelay
Restart=always
RestartSec=2
LimitNOFILE=65535
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now gego-2053 >/dev/null 2>&1
# tezlik: BBR
grep -q bbr /etc/sysctl.conf || printf 'net.core.default_qdisc=fq\nnet.ipv4.tcp_congestion_control=bbr\n' >> /etc/sysctl.conf
sysctl -p >/dev/null 2>&1
ufw allow 22/tcp >/dev/null 2>&1; ufw allow 80/tcp >/dev/null 2>&1; ufw allow 443/tcp >/dev/null 2>&1; ufw allow 2053/tcp >/dev/null 2>&1

echo "== 3/4 Mini App ko'prigi ($DOM)"
rm -f /etc/nginx/sites-enabled/default
cat > /etc/nginx/sites-available/gego <<'SITE'
server {
    listen 80;
    server_name __DOM__;
    client_max_body_size 20m;
    location / {
        proxy_pass https://__ORIGIN__;
        proxy_ssl_server_name on;
        proxy_ssl_name __ORIGIN__;
        proxy_set_header Host __ORIGIN__;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_http_version 1.1;
        proxy_read_timeout 120s;
    }
}
SITE
sed -i "s/__DOM__/$DOM/g; s/__ORIGIN__/$ORIGIN/g" /etc/nginx/sites-available/gego
ln -sf /etc/nginx/sites-available/gego /etc/nginx/sites-enabled/gego
systemctl enable nginx >/dev/null 2>&1
nginx -t >/dev/null 2>&1 && systemctl restart nginx || { echo "XATO: nginx"; nginx -t; exit 1; }

ME=$(curl -s -4 -m 10 ifconfig.me)
DNS=$(getent ahostsv4 $DOM | awk 'NR==1{print $1}')
if [ "$ME" != "$DNS" ]; then
  echo "!! $DOM hozir '$DNS' ga qarayapti, kerak: $ME"
  echo "!! Cloudflare DNS: A  ru  -> $ME  (kulrang bulut). Keyin skriptni qayta ishga tushiring."
  exit 1
fi
echo "== 4/4 SSL sertifikat"
certbot --nginx -d $DOM --agree-tos --register-unsafely-without-email --redirect -n >/dev/null 2>&1 || { echo "XATO: sertifikat olinmadi"; certbot --nginx -d $DOM --agree-tos --register-unsafely-without-email --redirect -n 2>&1 | tail -5; exit 1; }

echo
echo "== TEKSHIRUV"
echo -n "VPN 2053: "; ss -ltn | grep -q ':2053 ' && echo OK || echo YOQ
echo -n "Mini App: "; curl -s -o /dev/null -m 15 -w '%{http_code}\n' https://$DOM/
echo "Tayyor ✅"
