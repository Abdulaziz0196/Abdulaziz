# IjaragaOl (@IjaragaOl_bot)

Telegram bot + Mini App + admin panel: **username, NFT gift va anonim +888 raqamlarni ijaraga olish va berish.**

- **Mini App** (`/`): bozor, ijara hisob-kitobi, ijaralar, top reyting, profil, referal, e'lon qo'shish.
- **Admin panel** (`/admin`, parol bilan): statistika, balans to'ldirish so'rovlari, ijaralar, e'lonlar, foydalanuvchilar, sozlamalar.
- **Bot**: `/start` logo bilan, Mini App tugmasi, referal havolalari (`?start=ref_ID`), foydalanuvchilarga xabarlar.

Stek: Node 22 (ichki SQLite) + TypeScript + Fastify + grammY, React + Vite. Bitta jarayon, bitta fayl baza.

## Ijara qanday ishlaydi (escrow)

1. Ijarachi balansdan **ijara narxi + xizmat haqi** to'laydi. Pul platformada ushlab turiladi.
2. Egasi narsani (username / raqam / gift) ijarachiga topshiradi va ilovada **«Topshirdim»** bosadi — muddat shu zahoti boshlanadi.
   `DELIVERY_TIMEOUT_HOURS` (24) ichida topshirilmasa — ijara bekor, pul to'liq qaytadi.
3. Muddat tugagach egasi narsani qaytarib oladi va **«Qaytib oldim»** bosadi: egasiga `ijara − komissiya` to'lanadi, xizmat haqi platformada qoladi.
4. Referal: taklif qilingan odam birinchi ijarasini qilsa, taklif qilganga bonus (bir marta).

> Telegram'da username va +888 raqamlarni dasturiy topshirish uchun API yo'q (Fragment orqali qo'lda), shuning uchun
> topshirish/qaytarishni egasi tasdiqlaydi, nizo bo'lsa admin panel orqali hal qilinadi.
> NFT giftni avtomatik topshirish keyingi bosqichda (Telegram Business ruxsatlari orqali) qo'shiladi.

## Ishga tushirish

### Lokal (Telegramsiz, demo)
```bash
npm install
npm run build:web
DEV_MODE=1 ADMIN_PASSWORD=parol npm run seed    # demo e'lonlar
DEV_MODE=1 ADMIN_PASSWORD=parol npm start       # http://localhost:3000  va  /admin
```
`DEV_MODE=1` da Telegram tekshiruvi o'chadi (faqat lokal uchun!). Boshqa foydalanuvchi sifatida: `/?as=5`.
Frontend ustida ishlash: `npm run dev:server` + `npm run dev:web`.

### VPS (Docker + Caddy, avtomatik HTTPS)
1. @BotFather → `/newbot` → token. Logoni `web/public/logo.png` ni botga rasm qilib qo'ying (BotFather → Edit Bot → Edit Botpic).
2. Domenni VPS IP'ga yo'naltiring. `cp .env.example .env` va to'ldiring: `BOT_TOKEN`, `BASE_URL=https://domen`, `DOMAIN=domen`, `ADMIN_IDS`, `ADMIN_PASSWORD`, `SESSION_SECRET` (uzun tasodifiy qator).
3. `docker compose -f deploy/docker-compose.yml --env-file .env up -d --build`
4. BotFather → Bot Settings → Configure Mini App / Menu Button → URL = `BASE_URL`.

**Bitta buyruq bilan (nginx bor VPS, root sifatida):**
```
git clone -b claude/nginx-deploy-1797397061 https://github.com/Abdulaziz0196/Abdulaziz.git /opt/ijaragaol-src || git -C /opt/ijaragaol-src pull; bash /opt/ijaragaol-src/ijaragaol/deploy/install.sh
```
`DOMAIN=boshqa.uz bash .../install.sh` bilan boshqa domen beriladi (standart `nft.gegonet.uz`). Skript Docker, `.env`, nginx va HTTPS ni o'zi sozlaydi; qayta ishga tushirsangiz yangilaydi.

**VPS'da nginx allaqachon bo'lsa** (qo'lda) (80/443 band): Caddy o'rniga
`docker compose -f deploy/docker-compose.nginx.yml up -d --build` ishlating (ilova faqat `127.0.0.1:3010`),
`deploy/nginx-nft.conf` ni nginx'ga qo'shing va `certbot --nginx -d domen` bilan HTTPS oling.

Zaxira: baza `data` volume ichidagi bitta fayl (`/data/ijaragaol.db`) — uni nusxalang.

## To'lov (hozircha qo'lda)

Balans to'ldirish so'rovi yuboriladi, admin to'lov kelganini tekshirib panelda **«Tasdiqlash»** bosadi.
Kartaga avto-to'lov ulanganda `server/payments.ts` dagi `PaymentProvider` interfeysini amalga oshirasiz:
provayder webhooki `svc.decideTopup(id, true)` ni chaqiradi — qolgan hamma narsa o'zgarmaydi.

## Testlar
`npm test` (hisob-kitob, escrow, referal, imzo tekshiruvi, HTTP oqimi), `npm run typecheck`.
