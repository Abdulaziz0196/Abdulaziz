#!/usr/bin/env bash
# Bu serverdan Telegram serverlariga ulanish mumkinmi? (Moskva serverida ishga tushiring.) Hech narsani o'zgartirmaydi.
echo "Server IP: $(curl -s -m 8 https://api.ipify.org)"
ok=0; bad=0
for ip in 149.154.175.50 149.154.167.51 149.154.175.100 149.154.167.91 149.154.171.5 91.108.56.130; do
  if timeout 5 bash -c "exec 3<>/dev/tcp/$ip/443" 2>/dev/null; then echo "  $ip:443  OCHIQ ✅"; ok=$((ok+1)); else echo "  $ip:443  YOPIQ ❌"; bad=$((bad+1)); fi
done
echo "api.telegram.org: $(curl -s -m 8 -o /dev/null -w '%{http_code}' https://api.telegram.org/)"
echo "---"
if [ $ok -ge 4 ]; then echo "NATIJA: Telegram ochiq. Proksini shu serverga qo'yish mumkin ✅"; else echo "NATIJA: Telegram bu serverdan to'liq ochilmayapti ❌ (skrinshot yuboring)"; fi
