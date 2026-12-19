#!/usr/bin/env bash
# drama.gegonet.uz uchun: stream (SNI) yo'naltirgichga yo'l + nginx qoidasi (127.0.0.1:8445 ssl)
set -e
D=drama.gegonet.uz
S=/etc/nginx/stream.d/globalchess.conf
C=/etc/nginx/conf.d/$D.conf
[ -f "$S" ] || { echo "stream.d/globalchess.conf yo'q"; exit 1; }
cp -a "$S" "$S.bak.drama"; [ -f "$C" ] && cp -a "$C" "$C.bak.drama" || true
if ! grep -q "$D" "$S"; then
  sed -i "0,/^[[:space:]]*default[[:space:]]\+gc_xray;/s//    $D  gc_drama;\n    default  gc_xray;/" "$S"
  echo "upstream gc_drama { server 127.0.0.1:8445; }" >> "$S"
fi
[ -d /etc/letsencrypt/live/$D ] || { echo "Sertifikat yo'q"; exit 1; }
cat > "$C" <<EON
server {
    listen 80;
    server_name $D;
    location /.well-known/acme-challenge/ { root /var/www/html; }
    location / { return 301 https://\$host\$request_uri; }
}
server {
    listen 127.0.0.1:8445 ssl;
    server_name $D;
    ssl_certificate /etc/letsencrypt/live/$D/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$D/privkey.pem;
    client_max_body_size 0;
    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_buffering off;
        proxy_read_timeout 3600s;
    }
}
EON
if nginx -t; then systemctl reload nginx; echo "Tayyor: https://$D"
else cp -a "$S.bak.drama" "$S"; [ -f "$C.bak.drama" ] && cp -a "$C.bak.drama" "$C"; echo "XATO: o'zgarishlar qaytarildi"; exit 1; fi
