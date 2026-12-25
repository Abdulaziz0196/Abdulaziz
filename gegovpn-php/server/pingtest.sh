#!/bin/bash
# O'yin pingi nega sakrayapti: server yuklamasi, server internetimi yoki telefon (mobil) internetimi. Hech narsani o'zgartirmaydi.
# Moskva serverida, telefonda WireGuard yoqiq holda ishga tushiring.
main() {
export LC_ALL=C
PHONE=${PHONE:-10.77.0.2}; N=${N:-200}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
command -v ping >/dev/null || { echo "❌ ping dasturi yo'q"; exit 1; }
# aynan shu telefon ($PHONE) o'lchanadi, mijozlar emas
HS=$(wg show wg0 dump 2>/dev/null | awk -F'\t' -v ip="$PHONE/32" 'NR>1 && $4==ip{print $5}'); AGE=$(( $(date +%s) - ${HS:-0} ))
[ -n "$HS" ] || { echo "❌ Bu serverda WireGuard yo'q. Bu Moskva serverimi (178.159.94.42)?"; exit 1; }
[ "$AGE" -lt 200 ] || { echo "❌ Telefonda WireGuard yoqilmagan. Yoqing va buyruqni qayta yozing."; exit 1; }
IF=$(ip route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1);exit}}')
cpu() { awk '/^cpu /{print $2+$3+$4+$7+$8, $9, $2+$3+$4+$5+$6+$7+$8+$9}' /proc/stat; }
net() { echo "$(cat /sys/class/net/$IF/statistics/rx_bytes) $(cat /sys/class/net/$IF/statistics/tx_bytes)"; }
echo "O'lchanyapti, taxminan 45 soniya. Telefon ekrani yoniq tursin..."
C1=$(cpu); N1=$(net); S=$(date +%s)
ping -n -i 0.2 -c "$N" -W 1 "$PHONE" > "$T/phone" 2>&1 & ping -n -i 0.2 -c "$N" -W 1 1.1.1.1 > "$T/inet" 2>&1 & wait
C2=$(cpu); N2=$(net); D=$(( $(date +%s) - S )); [ $D -gt 0 ] || D=1
# natija: o'rtacha, eng ko'pi, sakrash (o'rtachadan 30 ms dan ko'p), yo'qolgan foiz
st() { awk -v n="$N" '/time=/{sub(/.*time=/,"");v[++k]=$1+0;s+=$1;if($1+0>m)m=$1+0} END{if(!k){print "0 0 0 100";exit} a=s/k;for(i=1;i<=k;i++)if(v[i]>a+30)j++; printf "%d %d %d %d\n",a,m,j*100/k,(n-k)*100/n}' "$1"; }
read -r PA PM PJ PL <<< "$(st "$T/phone")"; read -r IA IM IJ IL <<< "$(st "$T/inet")"
read -r CU CS <<< "$(echo "$C1 $C2" | awk '{t=$6-$3; if(t<1)t=1; printf "%d %d", ($4-$1)*100/t, ($5-$2)*100/t}')"
read -r RX TX <<< "$(echo "$N1 $N2 $D" | awk '{printf "%.1f %.1f", ($3-$1)*8/1e6/$5, ($4-$2)*8/1e6/$5}')"
echo "Server: protsessor ${CU}% band, qo'shnilar olgani ${CS}%, trafik ↓${RX} ↑${TX} Mbit/s"
echo "Server → internet: o'rtacha ${IA} ms, eng ko'pi ${IM} ms, sakrash ${IJ}%, yo'qolgan ${IL}%"
if [ "$PL" = 100 ]; then echo "Server → telefon: javob yo'q (ekran o'chgan yoki WireGuard uzilgan)"; else echo "Server → telefon: o'rtacha ${PA} ms, eng ko'pi ${PM} ms, sakrash ${PJ}%, yo'qolgan ${PL}%"; fi
echo
SB=0; { [ "$CU" -ge 80 ] || [ "$CS" -ge 10 ] || [ "$IL" -ge 2 ] || [ "$IJ" -ge 3 ]; } && SB=1
PB=0; { [ "$PL" -ge 2 ] || [ "$PJ" -ge 5 ]; } && PB=1
if [ $SB = 1 ]; then echo "➡️ Muammo SERVERDA (yuklama yoki server interneti)."
elif [ "$PL" = 100 ]; then echo "➡️ Telefon o'lchanmadi. Server o'zi yaxshi."
elif [ $PB = 1 ]; then echo "➡️ Server yaxshi. Ping telefonning internetida sakrayapti."
else echo "➡️ Ikkalasi ham barqaror. O'yin sakragan paytda yana bir marta o'lchang."; fi
}
main
