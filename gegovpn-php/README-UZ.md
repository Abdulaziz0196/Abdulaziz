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

## Nimalar bor
- **Bot:** /start — logoli banner, holat, balans, «🚀 Ilovani ochish» (Mini App), tariflar, kalitlar, ilovani yuklab olish, qo'llanma, do'stlar (+10 ₽), promokod, yordam. Chat pastida doimiy «GegoVPN» tugmasi.
- **Mini App:** `https://bot.sizningdomen.uz/` — obuna, tariflar, hamyon (to'ldirish, promokod, tarix), do'stlar.
- **Admin panel:** botda `/admin` yoki menyudagi «🛠 Admin panel» (faqat `admin_ids`):
  - **Statistika** — mijozlar, faol obunalar, 24 soatda faol, botni bloklaganlar; shu oy kirim / chiqim / foyda va 30 kunlik kirim grafigi.
  - **Cheklar** — chek rasmini ko'rib tasdiqlash yoki rad etish.
  - **Mijozlar** — qidirish, balans qo'shish/yechish, **bloklash**, **xabar yozish** (bot orqali boradi).
  - **Xabarlar** — mijozlar «Adminga yozish» orqali yozgan xabarlar va javob. Yangi xabar botga ham keladi — «↩️ Javob berish» ni bosib, javobni yozing.
  - **Ko'proq** — chegirma (−% va necha kun), to'ldirish bonusi (+%), promokodlar, xarajatlar (chiqim), hammaga xabar, kurs.
- **To'lov:** Humo avtomatik (`humo.php`, `webhook_secret` bilan), karta orqali — mijoz chek rasmini botga yuboradi, admin tasdiqlaydi.

## Muammo bo'lsa
- `setup.php` dagi ❌ qatorni o'qing.
- Xatolar: `data/error.log` (File Manager orqali oching).
- Yangilaganda `inc/config.php` va `data/` papkasini **ustidan yozmang** (bazangiz shu yerda).
- **VPN serveri:** Marzban ulanmaguncha kalit berilmaydi (pul qaytariladi). VPS + Marzban tayyor bo'lgach `config.php` ga `marzban_*` ni yozing.
