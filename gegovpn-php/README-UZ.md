# GegoVPN bot — PHP versiya (oddiy hosting uchun)

Node.js shart emas. Har qanday cPanel hostingda ishlaydi (PHP 7.4+, `pdo_sqlite`, `curl` — odatda bor).

## O'rnatish (5 daqiqa)
1. **Subdomen** oching, masalan `bot.sizningdomen.uz`, va **SSL** (Let's Encrypt) yoqing. Telegram faqat `https://` bilan ishlaydi.
2. **File Manager** → subdomen papkasiga (masalan `public_html/bot`) zipni yuklang → **Extract**.
   Papkada `index.html`, `api.php`, `webhook.php`, `setup.php`, `inc/`, `assets/`, `data/` bo'lishi kerak.
3. `inc/config.php` ni oching (Edit) va to'ldiring:
   - `bot_token` — @BotFather bergan token
   - `admin_ids` — sizning Telegram ID (@userinfobot dan)
   - `public_url` — `https://bot.sizningdomen.uz` (oxirida `/` siz)
   - kartalar, `support`
4. Brauzerda oching: `https://bot.sizningdomen.uz/setup.php?key=XXXXXXXX`
   (`XXXXXXXX` = bot tokenining **oxirgi 8 belgisi**). Hamma qator ✅ bo'lsa — tayyor.
5. Telegramda botga **/start** yozing.

## Eslatma (ixtiyoriy)
Obuna tugashidan 1 kun oldin eslatish uchun: cPanel → **Cron Jobs** → har 30 daqiqada:
```
php /home/FOYDALANUVCHI/public_html/bot/cron.php
```

## Nimalar bor
- **Bot:** /start — logoli banner, holat, balans, «🚀 Ilovani ochish» (Mini App), tariflar, kalitlar, ilovani yuklab olish, qo'llanma, do'stlar (+10 ₽), promokod, yordam. Chat pastida doimiy «GegoVPN» tugmasi.
- **Mini App:** `https://bot.sizningdomen.uz/` — obuna, tariflar, hamyon (to'ldirish, promokod, tarix), do'stlar.
- **Admin panel:** botda `/admin` yoki menyudagi «🛠 Admin panel» (faqat `admin_ids`). Statistika, cheklarni tasdiqlash, mijozlar va balans, kurs, promokodlar, hammaga xabar.
- **To'lov:** Humo avtomatik (`humo.php`, `webhook_secret` bilan), karta orqali — mijoz chek rasmini botga yuboradi, admin tasdiqlaydi.

## Muammo bo'lsa
- `setup.php` dagi ❌ qatorni o'qing.
- Xatolar: `data/error.log` (File Manager orqali oching).
- Yangilaganda `inc/config.php` va `data/` papkasini **ustidan yozmang** (bazangiz shu yerda).
- **VPN serveri:** Marzban ulanmaguncha kalit berilmaydi (pul qaytariladi). VPS + Marzban tayyor bo'lgach `config.php` ga `marzban_*` ni yozing.
