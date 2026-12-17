#!/usr/bin/env bash
# Humo bot xabarlarini avtomatik o'qish (alohida bo'sh Telegram akkaunt uchun). Bir marta ishga tushiriladi.
set -e
D=/opt/ijaragaol-humo
mkdir -p "$D"; cd "$D"
apt-get install -y python3-venv >/dev/null
[ -d venv ] || python3 -m venv venv
./venv/bin/pip -q install telethon
cp /opt/ijaragaol-src/ijaragaol/tools/humo_reader.py .
read -rp "api_id (my.telegram.org): " ID
read -rsp "api_hash (yozilmaydi): " H; echo
read -rsp "Avto-to'lov manzili (adminkadan nusxa, yozilmaydi): " U; echo
(umask 077; printf 'TG_API_ID=%s\nTG_API_HASH=%s\nSMS_URL=%s\n' "$ID" "$H" "$U" > env)
set -a; . ./env; set +a
./venv/bin/python humo_reader.py login
cat > /etc/systemd/system/ijaragaol-humo.service <<U
[Unit]
Description=IjaragaOl Humo reader
After=network-online.target
[Service]
WorkingDirectory=$D
EnvironmentFile=$D/env
ExecStart=$D/venv/bin/python $D/humo_reader.py
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
U
systemctl daemon-reload
systemctl enable --now ijaragaol-humo
echo "TAYYOR. Holat: systemctl status ijaragaol-humo"
