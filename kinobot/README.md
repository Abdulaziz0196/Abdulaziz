# KinoBot — bot + Mini App (videolar Telegram'da saqlanadi, VPS faqat oqim beradi)

## O'rnatish
1. @BotFather: bot yarating, tokenni oling. my.telegram.org: API_ID/API_HASH.
2. Yopiq kanal oching (saqlash), botni **admin** qiling. Majburiy obuna kanaliga ham botni admin qiling.
3. `cp .env.example .env` va to'ldiring. `docker compose up -d --build`
4. Caddy/Cloudflare: BASE_URL ni 127.0.0.1:8080 ga yo'naltiring (HTTPS shart).

## Video qo'shish (admin)
Botga video yuboring, izohga: `kod | Nomi | qism raqami` (qism ixtiyoriy)
Masalan: `777 | Sevgi dramasi | 3`. Bir xil kod/nom = bitta drama, ko'p qism.

## Foydalanuvchi
Botga kod yoki nom yozadi -> "Ko'rish" tugmasi -> Mini App: obuna tekshiriladi, video oqim bilan o'ynaydi.

## VPS'da tezkor (ijaragaol kabi)
```
git clone <repo> /opt/abdulaziz   # birinchi marta
git -C /opt/abdulaziz pull && bash /opt/abdulaziz/kinobot/deploy/install.sh
```
Domen: drama.gegonet.uz (Cloudflare "DNS only", Caddy o'zi HTTPS oladi).
