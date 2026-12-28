#!/usr/bin/env bash
# FAVQULODDA: server yo'qolganda username'larni 24 so'z bilan asosiy hamyonga qaytaradi (istalgan yangi serverda).
# Bot ishlab turganda ISHLATMANG: bot ularni yana qutiga ko'chiradi. Botda buning uchun Admin -> TON bor.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
command -v docker >/dev/null 2>&1 || curl -fsSL https://get.docker.com | sh
docker build -q -t ijaragaol-qaytar . >/dev/null
docker run --rm -it ijaragaol-qaytar node --no-warnings --import tsx server/rescue.ts </dev/tty
