#!/bin/bash
# O'yin VPN, 2-qadam (Moskva): botga ulaydi. Shaxsiy WireGuard kalitingiz o'zgarmaydi.
main() {
REF=${REF:-claude/gegovpn-admin}; D=/opt/gego-game; URL=https://s.gegonet.uz/game_sync.php; HOSTN=ru.gegonet.uz
[ -f /etc/wireguard/wg0.conf ] && wg show wg0 >/dev/null 2>&1 || { echo "❌ Bu serverda WireGuard ishlamayapti. Bu Moskva serverimi (178.159.94.42)?"; exit 1; }
command -v python3 >/dev/null || { echo "❌ python3 yo'q"; exit 1; }
mkdir -p $D
curl -fsSL "https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php/server/game_agent.py" -o $D/agent.new && python3 -m py_compile $D/agent.new && mv $D/agent.new $D/agent.py || { echo "❌ fayl yuklanmadi"; exit 1; }
PORT=$(wg show wg0 listen-port); IP=$(curl -4 -s -m 8 https://api.ipify.org)
# manzil domen bo'lsa, server almashsa ham mijozlarning kaliti o'zgarmaydi
if [ -n "$IP" ] && getent ahostsv4 $HOSTN | awk '{print $1}' | grep -qx "$IP"; then EP=$HOSTN:$PORT; else EP=${IP:-178.159.94.42}:$PORT; fi
echo "O'yin manzili: $EP"
if [ -f /etc/gego-game.json ] && python3 $D/agent.py once; then echo "Avval ulangan, kod kerak emas"
else
  printf "Germaniya serveri bergan 8 raqamli kod: "; read -r K < /dev/tty
  printf %s "$K" | tr -cd 0-9 | python3 $D/agent.py pair "$URL" "$EP" || exit 1
fi
cat > /etc/systemd/system/gego-game.service <<UNIT
[Unit]
Description=GegoVPN - o'yin VPN mijozlari
After=network-online.target wg-quick@wg0.service
[Service]
ExecStart=/usr/bin/env python3 $D/agent.py
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable -q gego-game; systemctl restart gego-game; sleep 4
systemctl is-active -q gego-game && python3 $D/agent.py once && echo "✅ Moskva serveri botga ulandi" || { echo "❌ Ulanmadi:"; journalctl -u gego-game -n 5 --no-pager; exit 1; }
[ "$(iptables -t mangle -S GEGO_GAME 2>/dev/null | grep -c DROP)" = 4 ] && echo "✅ Tezlik chegarasi: mijozlarga 10 Mbit/s, sizga cheklov yo'q" || { echo "⚠️ Tezlik chegarasi qo'yilmadi:"; journalctl -u gego-game -n 5 --no-pager | grep iptables; }
echo "Botda /game deb yozib ko'ring."
}
main
