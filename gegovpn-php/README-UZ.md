# GegoVPN bot — PHP versiya (oddiy hosting uchun)

Node.js shart emas. Har qanday cPanel hostingda ishlaydi (PHP 7.4+, `pdo_sqlite`, `curl` — odatda bor).

## O'rnatish (3 qadam)
1. Hostingda **subdomen** oching (masalan `bot.sizningdomen.uz`) va **SSL** (Let's Encrypt) yoqing — Telegram faqat `https://` bilan ishlaydi.
2. **File Manager** → subdomen papkasiga zipni yuklang → **Extract**. Papkada `setup.php`, `api.php`, `inc/`, `assets/`, `data/` ko'rinishi kerak.
   (`inc/config.php` da `bot_token` va `admin_ids` ni yozing — agar oldindan yozilmagan bo'lsa.)
3. Brauzerda **`https://bot.sizningdomen.uz/setup.php`** ni oching. Hamma qator ✅ bo'lsa — tayyor. Botga **/start** yozing.

Token yoki domen o'zgarsa — `setup.php` ni yana bir marta oching.

## Eslatma (ixtiyoriy)
Obuna tugashidan 1 kun oldin eslatish uchun: cPanel → **Cron Jobs** → har 30 daqiqada:
```
php /home/FOYDALANUVCHI/public_html/bot/cron.php
```

## Yangilash (eski versiyadan)
Faqat **`gegovpn-bot-update.zip`** ni hostingga yuklab, **Extract** qiling (fayllar ustidan yoziladi). `inc/config.php` va `data/` papkasi zipda yo'q — token va baza saqlanadi. Keyin **`setup.php`** ni bir marta oching.

## Nimalar bor
- **Tillar (10):** O'zbekcha, Русский, English, Қазақша, Кыргызча, Тоҷикӣ, Türkmençe, Azərbaycanca, Հայերեն, Українська. Til Telegram tilidan o'zi tanlanadi, menyudagi 🌐 tugma yoki ⚙️ Sozlamalar orqali o'zgartiriladi. Matni yo'q joyda rus → ingliz → o'zbek tiliga o'tadi.
- **Valyuta:** RUB (asosiy, balans shunda), UZS, KZT, TJS, KGS, TMT, AZN, USD — narxlar tanlangan valyutada ≈ ko'rsatiladi. Kurslar admin panel → Ko'proq → Narxlar.
- **Menyu:** pastda doimiy menyu (Menyu · Tariflar · Kalitlarim · Balans · Sozlamalar · Yordam) + xabar ichida inline tugmalar + Mini App.
- **To'lov:** ⭐ **Telegram Stars** (avtomatik, Stars sizning bot balansingizga tushadi), Humo (avtomatik), Uzcard/Humo va rus karta — chek rasmi bilan, admin tasdiqlaydi. Promokod, referal (+10 ₽, o'zgartiriladi).
- **Bepul sinov:** 1 kun va 500 MB (o'zgartiriladi). Ilova ichida beriladi, bitta IP dan 30 kunda 2 tadan ko'p emas. **Pullik tarifda trafik cheksiz.**
- **Admin panel** (botda `/admin`): Statistika · Cheklar · Mijozlar (cheklovsiz ro'yxat, qidirish, balans, **kalit/obuna berish**, bloklash, xabar) · Xabarlar · Ko'proq: **Narxlar** (tariflar, sinov, referal, Stars kursi, valyuta kurslari), Chegirma, Promokod, Xarajat, Hammaga xabar, Kurs.
- **Admin buyruqlari:** `/grant <id> <kun> [qurilma]` — kalit berish · `/give <id> <₽>` — balans · `/price m1 109` — narx · `/rate 150` · `/stats`.

## Muammo bo'lsa
- `setup.php` dagi ❌ qatorni o'qing.
- Xatolar: `data/error.log` (File Manager orqali oching).
- Yangilaganda `inc/config.php` va `data/` papkasini **ustidan yozmang** (bazangiz shu yerda).
- **VPN serveri:** Marzban ulanmaguncha kalit berilmaydi (pul qaytariladi). VPS + Marzban tayyor bo'lgach `config.php` ga `marzban_*` ni yozing.
