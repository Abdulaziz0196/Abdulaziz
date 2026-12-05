#!/bin/bash
# Marzban API'ni 80-portda ham ochadi (hosting 8000-portni yopgan bo'lsa). VPS'da root bilan ishga tushiring.
set -e
export DEBIAN_FRONTEND=noninteractive
apt-get install -y nginx >/dev/null 2>&1 || { apt-get update -y >/dev/null 2>&1; apt-get install -y nginx >/dev/null 2>&1; }
cat > /etc/nginx/conf.d/gego.conf <<'CONF'
server {
    listen 80 default_server;
    server_name _;
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 30s;
    }
}
CONF
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx >/dev/null 2>&1
systemctl reload nginx
command -v ufw >/dev/null && ufw allow 80/tcp >/dev/null || true
sleep 1
echo "--- TEKSHIRUV (80-port):"
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1/api/admin/token -d 'username=x&password=x')
echo "Marzban 80-port orqali javob berdi: HTTP $C (401 bo'lsa — hammasi ZO'R)"
