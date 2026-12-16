# IjaragaOl (@IjaragaOl_bot) — NFT gift, username va +888 raqam ijarasi (Telegram Mini App)

Telegram bot + Mini App: foydalanuvchilar NFT giftlar, usernamelar va anonim raqamlarni ijaraga beradi va oladi.
To'lov Telegram Stars ⭐ orqali. Giftlar **avtomatik beriladi** va muddat tugaganda **avtomatik qaytarib olinadi**.
npm paketlari kerak emas (Node 22+, ichki SQLite).

## Qanday ishlaydi

| | Gift (NFT) | Username / +888 raqam |
|---|---|---|
| Berish | Avtomatik: bot egasining hisobidan ijarachiga `transferGift` qiladi | Egasi Fragment'da biriktiradi va botda "✅ Berdim" tugmasini bosadi |
| Qaytarish | Avtomatik: muddat tugashi bilan bot giftni ijarachidan egasiga qaytaradi | Egasi qaytarib oladi va "↩️ Qaytib oldim" ni bosadi |
| Kafolat | Garov. Qaytmasa — har 5 daqiqada qayta urinadi, 24 soatdan so'ng garov egasiga o'tadi | Garov + administrator. 24 soatda topshirilmasa pul to'liq qaytadi |

**Muhim — nega Telegram Business kerak.** Bot gift o'tkazishi uchun u egasining ham, ijarachining ham
Telegram Business hisobiga ulanishi kerak (Sozlamalar → Telegram Business → Chat-botlar → @bot →
"Sovg'alar va yulduzlar" ruxsatlari). Telegram boshqa yo'l bermaydi: ijarachining ruxsatisiz giftni undan
qaytarib olib bo'lmaydi. Business uchun Telegram Premium kerak. Telegram har o'tkazish uchun gift
egasining yulduzlaridan haq oladi (ko'pincha 25 ⭐) — ilova buni ijaradan oldin tekshiradi.

Username va raqamlar uchun Telegram/Fragment'da bot API yo'q, shuning uchun ular egasi orqali (yarim avtomatik)
topshiriladi: pul ijara tugaguncha platformada ushlab turiladi.

### Pul oqimi
1. Ijarachi balansdan **ijara narxi + garov** to'laydi.
2. Ijara tugab, gift qaytgach: egasiga **narx − komissiya** (standart 10%), ijarachiga **garov** qaytadi.
3. Gift qaytmasa: egasiga **narx − komissiya + garov**, e'lon "yo'qolgan" bo'ladi, adminga xabar boradi.
4. Topshirishda xato bo'lsa — ijarachiga hammasi qaytadi.
5. Balans to'ldirish — Telegram Stars (avtomatik). Pul yechish — so'rov, admin panelda tasdiqlanadi.

## Ishga tushirish

### Demo (Telegramsiz, kompyuterda)
```bash
cd gift-arenda
npm run demo        # http://localhost:3000
```
Soxta Telegram ishlaydi: giftlar, ulanish va to'lovlar xotirada. "Ijaralar"da **⏭ Demo: hozir tugatish**
tugmasi avtomatik qaytarishni ko'rsatadi.

### Haqiqiy bot
1. @BotFather → `/newbot` → token oling. So'ng Bot Settings → Configure Mini App → URL = serveringiz manzili.
2. BotFather → Bot Settings → **Business Mode** ni yoqing (aks holda bot Business hisobga ulanmaydi).
3. Serverda o'zgaruvchilar:

| O'zgaruvchi | Ma'nosi |
|---|---|
| `BOT_TOKEN` | BotFather tokeni (majburiy) |
| `BASE_URL` | `https://...` — server manzili (Mini App URL) |
| `ADMIN_IDS` | Admin Telegram id'lari, vergul bilan |
| `WEBHOOK_SECRET` | Qo'yilsa webhook, bo'lmasa long polling |
| `COMMISSION_PCT` | Platforma ulushi, standart 10 |
| `RETURN_GRACE_HOURS` | Qaytmasa garov egasiga o'tishigacha soat, standart 24 |
| `DB_FILE` | SQLite fayl yo'li |

```bash
BOT_TOKEN=123:ABC BASE_URL=https://gift.example.uz ADMIN_IDS=11111111 npm start
```
Render: repo ildizidagi `render.yaml` ichida `gift-arenda` xizmati bor (disk bilan — ma'lumotlar saqlanadi).

### Testlar
```bash
npm test
```
Gift berish/qaytarish, qayta urinish, garovni o'tkazish, uzaytirish, qo'lda ijaralar, Stars to'lovi va
initData imzosi tekshiriladi.

## Tuzilish
- `src/service.js` — ijara qoidalari, balans, avtomatik qaytarish (fon ishchisi `tick()` har 20 soniyada)
- `src/bot.js` — /start, to'lovlar, Business ulanishlar, inline tugmalar
- `src/tg.js` — Bot API mijozi va testlar uchun soxta Telegram
- `src/auth.js` — Mini App `initData` imzosini tekshirish
- `src/server.js` — HTTP API, rasm/sticker proksi (token brauzerga chiqmaydi), demo ma'lumotlar
- `web/index.html` — Mini App: animatsiyali ochilish, bozor, ijaralar, top, profil, e'lonlarim, admin

## VPS'ga o'rnatish (Docker + avtomatik HTTPS)
Domenning A yozuvi VPS IP'siga qaralgan bo'lishi kerak (Mini App uchun https shart).
```bash
git clone https://github.com/Abdulaziz0196/Abdulaziz.git && cd Abdulaziz/gift-arenda/deploy
cp .env.example .env && nano .env     # DOMAIN, BOT_TOKEN, BASE_URL, ADMIN_IDS
docker compose --env-file .env up -d --build
docker compose logs -f app            # "@IjaragaOl_bot" chiqsa — ishlayapti
```
Yangilash: `git pull && docker compose --env-file .env up -d --build`. Ma'lumotlar `data` volume'da saqlanadi.

## Veb panel (/admin)
Brauzerda `https://<domen>/admin` — parol bilan kiriladi. `ADMIN_PASSWORD` o'zgaruvchisini qo'ying (bo'sh bo'lsa panel o'chiq).
Statistika, yechish so'rovlari, muammoli ijaralar, barcha ijaralar/e'lonlar/foydalanuvchilar, balansni qo'lda o'zgartirish.
