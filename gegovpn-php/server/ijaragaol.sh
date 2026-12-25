#!/bin/bash
# GegoVPN <-> IjaragaOl botini ulash. Germaniya serverida. Kalit ekranga chiqmaydi, faqat /etc/gegovpn.env da saqlanadi:
#   curl -fsSL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/claude/gegovpn-admin/gegovpn-php/server/ijaragaol.sh | bash
main() {
WEB=/var/www/gegovpn; ENVF=/etc/gegovpn.env; SVC=gegovpn-ijaragaol; URL=${URL:-https://s.gegonet.uz/ijaragaol}
export REF=${REF:-claude/gegovpn-admin}
cd $WEB || exit 1
echo "1/4 Fayllar..."
curl -fsSL "https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REF/gegovpn-php/server/upd.sh" -o /root/upd.sh && bash /root/upd.sh < /dev/null || { echo "❌ fayllar yangilanmadi"; exit 1; }
[ -f ijaragaol.php ] || { echo "❌ ijaragaol.php yo'q"; exit 1; }
echo "2/4 Kalit..."
OLD=$(sed -n 's/^IJARAGAOL_KEY=//p' $ENVF 2>/dev/null)
[ -n "$OLD" ] && echo "   (kalit bor: o'zgartirmaslik uchun shunchaki Enter bosing)"
printf "IjaragaOl kalitini qo'ying (ko'rinmaydi) va Enter: "
read -rs K < /dev/tty; echo
K=$(printf %s "$K" | tr -d '[:space:]'); [ -z "$K" ] && K=$OLD
printf %s "$K" | grep -qE '^[A-Za-z0-9._~+/=:-]{8,200}$' || { echo "❌ kalit bo'sh yoki ko'rinishi noto'g'ri"; exit 1; }
touch $ENVF; chown root:www-data $ENVF; chmod 640 $ENVF
{ grep -v '^IJARAGAOL_KEY=' $ENVF; echo "IJARAGAOL_KEY=$K"; } > $ENVF.new; cat $ENVF.new > $ENVF; rm -f $ENVF.new; unset K OLD
echo "3/4 nginx va fon xizmati..."
BK=/root/nginx-ij-$(date +%Y%m%d%H%M%S); mkdir -p "$BK"; N=0
for f in $(grep -rlE "root +$WEB;" /etc/nginx/conf.d /etc/nginx/sites-enabled 2>/dev/null | xargs -r -n1 readlink -f | sort -u); do
  case "$f" in *.conf|*/sites-available/*|*/sites-enabled/*) ;; *) continue ;; esac
  N=$((N+1)); grep -q 'location = /ijaragaol' "$f" && continue
  cp -a "$f" "$BK/"; echo "$f" >> "$BK/list"
  sed -i -E "s#^([[:space:]]*)root +$WEB;#&\n\1location = /ijaragaol { rewrite ^ /ijaragaol.php last; }#" "$f"
done
[ $N -gt 0 ] || { echo "❌ nginx sozlamasi topilmadi"; exit 1; }
if ! nginx -t >/dev/null 2>&1; then
  nginx -t; [ -f "$BK/list" ] && while read -r f; do cp -a "$BK/$(basename "$f")" "$f"; done < "$BK/list"
  echo "❌ nginx xato, eski holatga qaytarildi"; exit 1
fi
systemctl reload nginx
cat > /etc/systemd/system/$SVC.service <<UNIT
[Unit]
Description=GegoVPN - IjaragaOl xabarlari
After=network-online.target
[Service]
User=www-data
ExecStart=$(command -v php) $WEB/ijaragaol_worker.php
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable -q $SVC; systemctl restart $SVC; sleep 3
systemctl is-active -q $SVC && echo "✅ Fon xizmati ishlayapti" || { echo "❌ Fon xizmati ishlamadi"; journalctl -u $SVC -n 5 --no-pager; }
echo "4/4 Sinov..."
C=$(curl -s -m 15 -o /dev/null -w '%{http_code}' -X POST -H 'X-Api-Key: xato' -d '{"action":"ping"}' "$URL")
[ "$C" = 401 ] && echo "✅ Noto'g'ri kalit: 401" || echo "❌ Noto'g'ri kalitga 401 kutilgan, keldi: $C"
runuser -u www-data -- php ijaragaol_worker.php test "$URL"
echo "IjaragaOl'ga yoziladigan manzil: $URL"
}
main
