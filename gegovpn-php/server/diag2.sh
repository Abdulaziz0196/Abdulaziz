#!/usr/bin/env bash
# Tashxis 2: 443-port va Xray (Reality) holati
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
echo "--- 1) 443 va 8000 portlarni kim tinglayapti:"
ss -ltnp 2>/dev/null | grep -E ':(443|8000|80)\b' | awk '{print $4, $6}'
echo "--- 2) konteyner:"; docker ps --format '{{.Names}} {{.Status}}'
echo "--- 3) Marzban jurnali (xray/xato qatorlari):"
docker logs --tail 80 marzban-marzban-1 2>&1 | grep -iE "xray|error|reality|443|fail|started|core" | tail -15 | cut -c1-220
echo "--- 4) Xray sozlamasini tekshirish:"
docker exec marzban-marzban-1 sh -c 'ls /var/lib/marzban/xray_config.json && xray -test -c /var/lib/marzban/xray_config.json 2>&1 | tail -3'
echo "--- 5) 443-portga Reality ko'rinishida ulanish (microsoft sertifikati chiqsa — server ISHLAYAPTI):"
echo | timeout 10 openssl s_client -connect 127.0.0.1:443 -servername www.microsoft.com 2>/dev/null | grep -E "subject=|issuer=|CN *=" | head -3 || true
echo "--- 6) devor:"; ufw status 2>/dev/null | head -12
echo "--- 7) xray_config.json (maxfiy kalitsiz):"
sed -E 's/("privateKey": *")[^"]+/\1***/' /var/lib/marzban/xray_config.json | head -40
