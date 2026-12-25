#!/usr/bin/env bash
# MOSKVA serverida: Telegram proksi to'g'ri ishlayaptimi? Hech narsani o'zgartirmaydi. Parolni ko'rsatmaydi.
C=/usr/local/etc/xray/config.json
[ -f $C ] || { echo "❌ $C yo'q"; exit 1; }
read -r USERN PASS PORT < <(python3 -c 'import json;c=json.load(open("'$C'"));i=c["inbounds"][0];a=i["settings"]["accounts"][0];print(a["user"],a["pass"],i["port"])')
P="$USERN:$PASS@127.0.0.1:$PORT"
echo "xray: $(systemctl is-active xray)"
IPV=$(curl -s -m 20 --socks5-hostname "$P" https://api.ipify.org)
echo "Proksi orqali chiqish IP: ${IPV:-yoq}   (Germaniya 62.144.33.89 bo'lishi kerak)"
for ip in 149.154.167.51 149.154.175.50 91.108.56.130; do
  curl -s -m 15 --socks5 "$P" -o /dev/null --connect-timeout 12 https://$ip/ -k; rc=$?
  # 7/28 = ulanmadi; 35/52/56 va 0 = TCP ulandi (Telegram HTTPS bilmaydi, bu normal)
  case $rc in 0|35|52|56|60) echo "  $ip:443  TCP ULANDI ✅ (kod $rc)";; *) echo "  $ip:443  ULANMADI ❌ (kod $rc)";; esac
done
echo "---"
if [ "$IPV" = "62.144.33.89" ]; then echo "NATIJA: proksi Germaniya orqali ishlayapti ✅"; else echo "NATIJA: ⚠️ chiqish IP noto'g'ri. Quyidagi 15 qator log:"; journalctl -u xray -n 15 --no-pager | cut -c1-220; fi
