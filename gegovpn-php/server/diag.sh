#!/usr/bin/env bash
# Tashxis: Marzban va Xray holati, sinov foydalanuvchi yaratish.
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
U=$(grep '^SUDO_USERNAME=' .env | cut -d= -f2-); P=$(grep '^SUDO_PASSWORD=' .env | cut -d= -f2-)
echo "--- konteyner:"; docker ps --format '{{.Names}} {{.Status}}'
echo "--- portlar:"; ss -ltnp 2>/dev/null | grep -E ':(443|8000)\b' | awk '{print $4, $6}'
T=$(curl -s -d "username=$U&password=$P" http://127.0.0.1:8000/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
if [ -n "$T" ]; then echo "--- token: bor"; else echo "--- token: YOQ"; fi
echo "--- inbounds:"; curl -s -H "Authorization: Bearer $T" http://127.0.0.1:8000/api/inbounds | head -c 400; echo
echo "--- sinov foydalanuvchi:"
curl -s -H "Authorization: Bearer $T" -H 'Content-Type: application/json' \
 -d '{"username":"diag1","status":"active","data_limit":0,"proxies":{"vless":{"flow":"xtls-rprx-vision"}},"inbounds":{"vless":["VLESS TCP REALITY"]}}' http://127.0.0.1:8000/api/user | head -c 700; echo
echo "--- jurnal, oxirgi 12 qator:"; docker logs --tail 12 marzban-marzban-1 2>&1 | cut -c1-200
curl -s -X DELETE -H "Authorization: Bearer $T" http://127.0.0.1:8000/api/user/diag1 >/dev/null
