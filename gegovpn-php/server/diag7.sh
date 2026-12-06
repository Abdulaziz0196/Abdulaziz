#!/usr/bin/env bash
# Tashxis 7: TELEFONDAN kelgan ulanishni serverda kuzatadi (Xray jurnali)
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
XC=/var/lib/marzban/xray_config.json
python3 - <<'PY'
import json
p="/var/lib/marzban/xray_config.json"; c=json.load(open(p))
want={"loglevel":"debug","access":"/var/lib/marzban/access.log","error":"/var/lib/marzban/error.log"}
if c.get("log")!=want:
    c["log"]=want; json.dump(c,open(p,"w"),indent=2); print("jurnal yoqildi -> Marzban qayta ishga tushadi"); open("/tmp/gego_restart","w").write("1")
PY
if [ -f /tmp/gego_restart ]; then rm -f /tmp/gego_restart; docker compose restart >/dev/null 2>&1; sleep 12; fi
touch /var/lib/marzban/error.log /var/lib/marzban/access.log; : > /var/lib/marzban/error.log; : > /var/lib/marzban/access.log
echo
echo "=============================================="
echo " ENDI TELEFONDA: GegoVPN'da ULANISH tugmasini bosing,"
echo " ulangach brauzerda 2-3 sayt oching (google.com...)."
echo " 60 soniya kutaman..."
echo "=============================================="
for i in 6 5 4 3 2 1; do sleep 10; echo "  ...${i}0"; done
echo
echo "--- 443-portga ulangan tashqi manzillar:"
ss -tn 2>/dev/null | awk '$4 ~ /:443$/ {print $5}' | sed 's/:[0-9]*$//' | grep -v '^127\.\|^\[' | sort | uniq -c | sort -rn | head
echo
echo "--- access.log (qabul qilingan ulanishlar):"
grep -v "127.0.0.1\|api" /var/lib/marzban/access.log 2>/dev/null | tail -12 | cut -c1-200
echo
echo "--- error.log (telefondan xatolar):"
grep -iE "reality|vless|invalid|reject|fail|accepted" /var/lib/marzban/error.log 2>/dev/null | grep -v "127.0.0.1" | tail -14 | cut -c1-260
echo
echo "--- jami 'invalid connection' soni: $(grep -c 'invalid connection' /var/lib/marzban/error.log 2>/dev/null)"
echo "=== TAYYOR"
