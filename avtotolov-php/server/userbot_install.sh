#!/bin/bash
# AvtoTolov Userbot xizmatini o'rnatadi. Ishlatish: curl -sL <shu fayl> | bash -s COMMIT
# api_id/api_hash so'raladi (https://my.telegram.org -> API development tools), ekranda ko'rinmaydi.
set -e
REV="$1"; [ -n "$REV" ] || { echo "Commit hash kerak"; exit 1; }
DIR=/var/www/gegovpn/avtotolov
RAW=https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/$REV/avtotolov-php
[ -f "$DIR/config.php" ] || { echo "Avval install.sh/upgrade.sh kerak"; exit 1; }
apt-get install -y python3-venv >/dev/null 2>&1 || true
mkdir -p /opt/avtotolov-ub /var/lib/avtotolov
python3 -m venv /opt/avtotolov-ub/venv
/opt/avtotolov-ub/venv/bin/pip install -q telethon cryptography
curl -sfL "$RAW/userbot/userbot.py" -o /opt/avtotolov-ub/userbot.py
python3 -m py_compile /opt/avtotolov-ub/userbot.py
CONF=/var/lib/avtotolov/ub.json
if [ ! -f "$CONF" ]; then
  read -rp "api_id: " APIID </dev/tty
  read -rsp "api_hash (ko'rinmaydi): " APIHASH </dev/tty; echo
  KEY=$(/opt/avtotolov-ub/venv/bin/python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())')
  TOKEN=$(php -r '$c=require "'$DIR'/config.php"; echo $c["token"];')
  export APIID APIHASH KEY TOKEN DIR
  /opt/avtotolov-ub/venv/bin/python - <<'PY'
import json, os
json.dump({"api_id": os.environ["APIID"], "api_hash": os.environ["APIHASH"], "key": os.environ["KEY"], "token": os.environ["TOKEN"],
           "db": "/var/lib/avtotolov/app.db", "php": "php", "internal": os.environ["DIR"] + "/internal.php",
           "bots": ["HUMOcardbot", "CardXabarBot"]}, open("/var/lib/avtotolov/ub.json", "w"))
PY
  unset APIID APIHASH KEY TOKEN
fi
chown www-data:www-data "$CONF"; chmod 600 "$CONF"
cat > /etc/systemd/system/avtotolov-ub.service <<'UNIT'
[Unit]
Description=AvtoTolov Userbot
After=network-online.target
[Service]
User=www-data
ExecStart=/opt/avtotolov-ub/venv/bin/python /opt/avtotolov-ub/userbot.py
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now avtotolov-ub >/dev/null 2>&1
systemctl restart avtotolov-ub
sleep 3; systemctl is-active avtotolov-ub && echo "Userbot xizmati ishlayapti ✅" || { echo "Ishga tushmadi:"; journalctl -u avtotolov-ub -n 15 --no-pager; exit 1; }
