#!/bin/bash
# Pingni orqa fonda o'lchaydi: WireGuard yoqilganda SSH uzilib qolsa ham natija /root/ping.txt da qoladi. Sozlamalarni o'zgartirmaydi.
main() {
REF=${REF:-claude/gegovpn-admin}; U="https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php/server"
D=${D:-/root}; ME=10.77.0.2; WAIT=${WAIT:-300}
wg show wg0 >/dev/null 2>&1 || { echo "❌ Bu serverda WireGuard yo'q. Moskva serveriga kiring."; exit 1; }
curl -fsSL "$U/pingtest.sh" -o $D/.pingtest.sh && curl -fsSL "$U/wgcheck.sh" -o $D/.wgcheck.sh || { echo "❌ fayl yuklanmadi"; exit 1; }
cat > $D/.pingbg.sh <<RUN
S=\$(date +%s); E=\$((S + $WAIT))
while [ \$(date +%s) -lt \$E ]; do
  H=\$(wg show wg0 dump | awk -F'\t' -v ip=$ME/32 'NR>1 && \$4==ip{print \$5}')
  if [ "\${H:-0}" -ge \$S ]; then sleep 5; bash $D/.pingtest.sh > $D/ping.new 2>&1; mv $D/ping.new $D/ping.txt; exit; fi
  sleep 2
done
{ echo "Telefon $((WAIT/60)) daqiqa ichida WireGuard orqali ulanmadi."; bash $D/.wgcheck.sh; } > $D/ping.new 2>&1; mv $D/ping.new $D/ping.txt
RUN
[ -f $D/.pingbg.pid ] && grep -qs pingbg /proc/$(cat $D/.pingbg.pid)/cmdline && kill $(cat $D/.pingbg.pid)
echo "Hali tayyor emas. 1 daqiqadan keyin yana yozing: cat ping.txt" > $D/ping.txt
setsid nohup bash $D/.pingbg.sh </dev/null >/dev/null 2>&1 & echo $! > $D/.pingbg.pid
echo "✅ Tayyor. Endi $((WAIT/60)) daqiqa ichida WireGuard'ni yoqing va 1 daqiqa kuting, ekran o'chmasin."
echo "Keyin WireGuard'ni o'chiring, shu serverga qayta kiring va yozing: cat ping.txt"
}
main
