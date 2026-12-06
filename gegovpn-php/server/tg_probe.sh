#!/bin/bash
# Moskva: telefon <-> proksi (1080) paketlarini ulanish bo'yicha qisqa ko'rsatadi.
# I = telefondan keldi, O = serverdan ketdi; raqam = bayt, @ = soniya (ulanish boshidan).
IP=92.36.71.21
echo "30 soniya kuzataman. Hozir telefonda Telegram proksisini o'chirib qayta yoqing..."
timeout 30 tcpdump -nl -i any -c 5000 host $IP and port 1080 2>/dev/null | awk '
/length [0-9]+/ {
  n=split($0,a,"length "); L=a[n]+0; if (L==0) next
  split($1,t,":"); ts=t[1]*3600+t[2]*60+t[3]
  if ($3=="In") { p=$5 } else { p=$7; sub(/:$/,"",p) }
  m=split(p,q,"."); port=q[m]
  if (!(port in st)) { st[port]=ts; order[++c]=port }
  seq[port]=seq[port] sprintf(" %s%d@%.1f", ($3=="In"?"I":"O"), L, ts-st[port])
}
END { for (i=1;i<=c;i++) print order[i] ":" seq[order[i]]; if (!c) print "Hech narsa kelmadi" }'
echo "--- tayyor. Skrinshot yuboring."
