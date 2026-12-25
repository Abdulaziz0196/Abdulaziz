#!/bin/bash
# Egasining WireGuard kaliti (10.77.0.2) nega ishlamayapti. Faqat o'qiydi, hech narsani o'zgartirmaydi.
main() {
export LC_ALL=C
ME=${ME:-10.77.0.2}; C=/etc/wireguard/wg0.conf; BAD=0
no() { echo "❌ $1"; BAD=1; }
wg show wg0 >/dev/null 2>&1 || { no "WireGuard serverda ishlamayapti"; journalctl -u wg-quick@wg0 -n 5 --no-pager; exit 1; }
PORT=$(wg show wg0 listen-port); IF=$(ip route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1);exit}}')
ROW=$(wg show wg0 dump | awk -F'\t' -v ip="$ME/32" 'NR>1 && $4==ip{print $3, $5, $6, $7}')
if [ -z "$ROW" ]; then no "Sizning kalitingiz ($ME) serverda yo'q"; grep -q "$ME/32" $C && echo "   (wg0.conf ichida bor)"; else echo "✅ Kalitingiz serverda bor"; fi
[ "$(cat /proc/sys/net/ipv4/ip_forward)" = 1 ] && echo "✅ Internetga uzatish yoqilgan" || no "Internetga uzatish o'chiq (ip_forward)"
iptables -t nat -S POSTROUTING | grep -q -- "-s 10.77.0.0/24 .*MASQUERADE" && echo "✅ NAT bor" || no "NAT qoidasi yo'q"
iptables -S FORWARD | grep -q -- "-i wg0 -j ACCEPT" && echo "✅ Yo'l ochiq" || no "FORWARD qoidasi yo'q"
if command -v ufw >/dev/null && ufw status | grep -q "Status: active" && ! ufw status | grep -qE "^$PORT(/udp)? +ALLOW"; then no "$PORT/udp port yopiq"; fi
for c in client_iphone.conf server.pub; do [ -f /etc/wireguard/$c ] || echo "⚠️ /etc/wireguard/$c yo'q"; done
[ -f /etc/wireguard/server.pub ] && [ "$(cat /etc/wireguard/server.pub)" != "$(wg show wg0 public-key)" ] && no "Server kaliti almashgan, telefondagi kalit eski"
echo "Port: $PORT/udp, tarmoq: $IF, o'yin mijozlari: $(wg show wg0 allowed-ips | grep -vc "$ME/32")"
set -- $ROW; HS=${2:-0}; AGE=$(( $(date +%s) - HS ))
if [ "$HS" = 0 ]; then echo "Telefon ulanishi: server yongandan beri bir marta ham ulanmagan"
else echo "Telefon oxirgi marta $AGE soniya oldin ulangan (olindi $((${3:-0}/1024)) KB, yuborildi $((${4:-0}/1024)) KB)"; fi
echo
if [ $BAD = 1 ]; then echo "➡️ Muammo SERVERDA (❌ qatorga qarang)."
elif [ "$HS" != 0 ] && [ $AGE -lt 300 ]; then echo "➡️ Telefon serverga ULANGAN. Server sozlamasi joyida, muammo ulangandan keyin."
else echo "➡️ Server joyida, lekin telefon serverga YETIB KELMAYAPTI (T2 to'syapti, boshqa VPN yoqiq yoki telefondagi kalit boshqa)."; fi
}
main
