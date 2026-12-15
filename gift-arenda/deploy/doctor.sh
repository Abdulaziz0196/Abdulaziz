#!/usr/bin/env bash
# Sayt ochilmasa: qaysi bosqichda uzilayotganini ko'rsatadi (VPS'da, root bilan). Hech narsani o'zgartirmaydi.
DOM=${DOM:-nft.gegonet.uz}; APP_PORT=${APP_PORT:-3100}; PORT=${PORT:-8443}
ok(){ echo "  ✅ $*"; }; no(){ echo "  ❌ $*"; }
echo "1) Xizmat:";            systemctl is-active --quiet gift-arenda && ok "gift-arenda ishlayapti" || no "gift-arenda to'xtagan:  journalctl -u gift-arenda -n 30"
echo "2) Ilova (lokal):";     curl -fsS -m 5 "http://127.0.0.1:$APP_PORT/healthz" >/dev/null && ok "127.0.0.1:$APP_PORT javob beryapti" || no "ilova javob bermayapti"
echo "3) nginx ($PORT):";     curl -fsSk -m 5 --resolve "$DOM:$PORT:127.0.0.1" "https://$DOM:$PORT/healthz" >/dev/null && ok "nginx -> ilova ishlayapti" || no "nginx $PORT ishlamayapti:  nginx -t && systemctl status nginx"
echo "4) DNS:";               ip=$(getent hosts "$DOM" | awk '{print $1; exit}'); echo "     $DOM -> ${ip:-topilmadi}"
echo "5) Internetdan (portsiz):"; code=$(curl -s -m 8 -o /dev/null -w '%{http_code}' "https://$DOM/healthz"); [ "$code" = 200 ] && ok "https://$DOM ochiladi" || no "https://$DOM javobi: $code  -> Cloudflare'da Origin Rule (port $PORT) yoki Tunnel kerak"
echo "6) Internetdan (:$PORT):"; code=$(curl -s -m 8 -o /dev/null -w '%{http_code}' "https://$DOM:$PORT/healthz"); echo "     javob: $code (200 bo'lsa server tashqaridan ko'rinadi)"
echo "7) Portlar:";           ss -ltnp 2>/dev/null | grep -E ":(443|$PORT|$APP_PORT)\b" | awk '{print "     "$4"  "$NF}'
