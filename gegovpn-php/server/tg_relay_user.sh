#!/usr/bin/env bash
# GERMANIYA serverida: Telegram proksi uchun alohida Marzban foydalanuvchisi (tg_relay) yaratadi va Moskva uchun buyruq chiqaradi.
set -u
ENVF=/opt/marzban/.env; API=http://127.0.0.1:8000; NAME=tg_relay; TAG="VLESS WS CF"
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
T=$(curl -s -m 8 -d "username=$(get SUDO_USERNAME)&password=$(get SUDO_PASSWORD)" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
[ -n "$T" ] || { echo "❌ Marzban'ga kirib bo'lmadi"; exit 1; }
A="Authorization: Bearer $T"
R=$(curl -s -m 10 -H "$A" $API/api/user/$NAME)
if ! echo "$R" | grep -q '"username"'; then
  R=$(curl -s -m 10 -X POST -H "$A" -H 'Content-Type: application/json' -d "{\"username\":\"$NAME\",\"proxies\":{\"vless\":{}},\"inbounds\":{\"vless\":[\"$TAG\"]},\"expire\":0,\"data_limit\":0,\"status\":\"active\"}" $API/api/user)
fi
U=$(echo "$R" | python3 -c 'import sys,json; print(json.load(sys.stdin)["proxies"]["vless"]["id"])' 2>/dev/null)
[ -n "$U" ] || { echo "❌ foydalanuvchi yaratilmadi: $R" | head -c 300; exit 1; }
echo "✅ tg_relay tayyor"
echo
echo "Endi MOSKVA serverida (Termux) shu bitta buyruqni yozing:"
echo
echo "curl -sL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/\${REF:-claude/gegovpn-admin}/gegovpn-php/server/tg_proxy.sh | UUID=$U bash"
