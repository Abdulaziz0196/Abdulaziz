#!/usr/bin/env bash
# O'chib ketgan faol ijaralarni baza fayli ichidan avtomatik tiklaydi (bir martalik).
set -euo pipefail
F=/opt/ijaragaol-src/ijaragaol/deploy/docker-compose.nginx.yml
CID=$(docker compose -f "$F" ps -aq app | head -1)
SRC=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}' "$CID")
[ -f "$SRC/ijaragaol.db" ] || { echo "Baza topilmadi: $SRC"; exit 1; }
echo "1/4 Bot to'xtatilmoqda (yozuvlar ustiga yozilib ketmasligi uchun)..."
docker compose -f "$F" stop app >/dev/null
B=/root/ijaragaol-db-backup-$(date +%Y%m%d-%H%M%S); mkdir -p "$B"; cp -a "$SRC"/ijaragaol.db* "$B"/
echo "2/4 Zaxira nusxa: $B"
echo "3/4 Qidirilmoqda va tiklanmoqda..."
python3 /opt/ijaragaol-src/ijaragaol/tools/recover_rentals.py "$SRC/ijaragaol.db" --apply
echo "4/4 Bot yoqilmoqda..."
docker compose -f "$F" start app >/dev/null
echo "TAYYOR ✅ Admin panel → Ijaralar bo'limini tekshiring"
