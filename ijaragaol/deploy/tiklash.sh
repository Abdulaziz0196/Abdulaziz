#!/usr/bin/env bash
# Maxfiy kanaldagi baza nusxasidan tiklaydi.
# Yangi serverda avval: bash deploy/install.sh. Keyin: bash deploy/tiklash.sh /root/ijaragaol-....db.gz.enc
set -euo pipefail
die() { printf '\n\033[1;31mXATO: %s\033[0m\n' "$*" >&2; exit 1; }
F="${1:-}"; [ -f "$F" ] || die "nusxa faylini ko'rsating: bash tiklash.sh /root/ijaragaol-....db.gz.enc"
F="$(cd "$(dirname "$F")" && pwd)/$(basename "$F")"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; chmod 700 "$T"
if [ -z "${NUSXA_PAROL:-}" ]; then read -r -s -p "Nusxa paroli (ko'rinmaydi): " NUSXA_PAROL </dev/tty; echo; fi
export NUSXA_PAROL
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -in "$F" -pass env:NUSXA_PAROL 2>/dev/null | gunzip > "$T/db" 2>/dev/null || die "parol noto'g'ri yoki fayl buzilgan. Hech narsa o'zgarmadi"
[ "$(head -c 15 "$T/db")" = "SQLite format 3" ] || die "bu baza nusxasi emas. Hech narsa o'zgarmadi"
echo "Nusxa ochildi ($(du -h "$T/db" | cut -f1))."
[ "${FAQAT_TEKSHIR:-}" = 1 ] && { echo "Tekshirildi, hech narsa o'zgarmadi."; exit 0; }
C() { docker compose -f deploy/docker-compose.nginx.yml "$@"; }
ID="$(C ps -aq app)"; [ -n "$ID" ] || die "bot o'rnatilmagan. Avval: bash deploy/install.sh"
echo "DIQQAT: hozirgi baza shu nusxa bilan almashadi. Nusxadan keyingi to'lov va buyurtmalar bazada bo'lmaydi."
read -r -p "Davom etish uchun HA deb yozing: " OK </dev/tty; [ "$OK" = HA ] || die "bekor qilindi, hech narsa o'zgarmadi"
C stop app
OLD="/root/ijaragaol-eski-$(date +%Y%m%d-%H%M%S)"; mkdir -p "$OLD"; chmod 700 "$OLD"
for x in ijaragaol.db ijaragaol.db-wal ijaragaol.db-shm; do docker cp "$ID:/data/$x" "$OLD/" 2>/dev/null || true; done
[ -s "$OLD/ijaragaol.db" ] && echo "Eski baza saqlandi: $OLD"
docker run --rm --volumes-from "$ID" -v "$T:/t:ro" --entrypoint sh "$(docker inspect -f '{{.Image}}' "$ID")" -c 'cp /t/db /data/ijaragaol.db.yangi && rm -f /data/ijaragaol.db-wal /data/ijaragaol.db-shm && mv /data/ijaragaol.db.yangi /data/ijaragaol.db'
C start app
echo "TAYYOR ✅ Bot nusxadagi baza bilan ishga tushdi."
