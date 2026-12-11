#!/bin/bash
# GegoVPN — gegonet.uz ma'lumot sayti (Rossiyada VPNsiz ochiladi). Moskva serverida root bilan:
#   curl -sL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/claude/gegovpn-admin/gegovpn-php/server/ru_site.sh | bash
# Oldin Cloudflare DNS: A @ va A www -> shu server IP, kulrang bulut (DNS only)
REF=${REF:-claude/gegovpn-admin}
RAW=https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/docs/gegovpn
WEB=/var/www/gegonet-site
mkdir -p $WEB
for f in index.html logo.png; do curl -fsSL "$RAW/$f" -o $WEB/$f || { echo "XATO: $f yuklanmadi"; exit 1; }; done
cat > /etc/nginx/sites-available/gego-site <<'SITE'
server {
    listen 80;
    server_name gegonet.uz www.gegonet.uz;
    root /var/www/gegonet-site;
    index index.html;
    location / { try_files $uri $uri/ =404; }
}
SITE
ln -sf /etc/nginx/sites-available/gego-site /etc/nginx/sites-enabled/gego-site
nginx -t && systemctl reload nginx || exit 1
certbot --nginx -d gegonet.uz -d www.gegonet.uz --non-interactive --agree-tos --register-unsafely-without-email --redirect || { echo "XATO: sertifikat olinmadi (DNS to'g'rimi?)"; exit 1; }
echo "TAYYOR: https://gegonet.uz  ->  $(curl -s -o /dev/null -w '%{http_code}' https://gegonet.uz)"
