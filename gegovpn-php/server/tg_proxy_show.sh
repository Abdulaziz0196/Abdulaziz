#!/usr/bin/env bash
# MOSKVA serverida: Xabarchi uchun proksi ma'lumotlarini ko'rsatadi (parol faqat sizning ekraningizda).
C=/usr/local/etc/xray/config.json
[ -f $C ] || { echo "❌ $C yo'q"; exit 1; }
IP=$(curl -s -m 8 https://api.ipify.org)
python3 - "$C" "$IP" <<'PY'
import json, sys
c = json.load(open(sys.argv[1])); i = c["inbounds"][0]; a = i["settings"]["accounts"][0]
print("Xabarchi uchun SOCKS5 proksi:")
print("  Manzil: ", sys.argv[2]); print("  Port:   ", i["port"]); print("  Login:  ", a["user"]); print("  Parol:  ", a["pass"])
print("\nBularni faqat Xabarchi chatiga yozing.")
PY
