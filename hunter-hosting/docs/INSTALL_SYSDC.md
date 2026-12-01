# Sysdc (PHP hosting) ga o'rnatish

> Sysdc paneli turiga (cPanel / ISPmanager / boshqa) qarab tugma nomlari biroz farq qilishi mumkin; qadamlar bir xil.
> Men Sysdc akkauntingizga kira olmayman va hech narsani o'zim yuklamadim — quyidagilarni siz bajarasiz.

## 0. Talablar
- PHP **8.1 yoki yuqori** (panelda "PHP versiyasi" bo'limidan tanlang, `pdo_mysql`, `mbstring`, `openssl`, `curl` yoqilgan bo'lsin)
- MySQL 5.7+ / MariaDB 10.3+
- Domen allaqachon hostingga yo'naltirilgan va **SSL (HTTPS)** yoqilgan (Let's Encrypt)

## 1. Fayllarni tayyorlash
GitHub'dan `hunter-hosting` papkasini ZIP qilib yuklab oling (yoki `git clone`). Papka ichida `app`, `public`, `lang`, `cron`… bo'lishi kerak.

## 2. Yuklash — ikki variant
**A (tavsiya etiladi): document root = `public`.** Panelda domen uchun "Document root" ni `hunter-hosting/public` ga o'zgartiring
(yoki papkani `public_html` dan yuqorida yuklab, `public` ni `public_html` ga ko'chiring va `index.php` dagi yo'lni tekshiring).

**B: oddiy `public_html`.** Barcha fayllarni (shu jumladan `.htaccess`) `public_html` ichiga yuklang. Ildizdagi `.htaccess`
so'rovlarni avtomatik `public/` ga yo'naltiradi va `app/`, `config/`, `storage/` kabi papkalarni yopadi.
Nginx-only hostingda `.htaccess` ishlamaydi — qo'llab-quvvatlashdan `location` qoidasini so'rang (yoki variant A).

Yozish huquqi (chmod 755/775) kerak: `config/`, `storage/`, `storage/logs/`, `storage/sessions/`.

## 3. MySQL baza yaratish
Panel → MySQL (Databases): bo'sh baza, foydalanuvchi va parol yarating; foydalanuvchiga barcha huquqlarni bering. Baza nomi, login, parolni yozib oling.

## 4. O'rnatish ustasi
Brauzerda `https://sizning-domeningiz/install` ni oching:
1. Server talablari tekshiruvi (hammasi yashil bo'lishi kerak)
2. MySQL ma'lumotlari → "Ulanishni tekshirish"
3. Sayt nomi, URL, administrator (email + kamida 10 belgili parol). "Namuna tariflar"ni belgilab qoldiring.

Ustoz `config/config.php` (maxfiy kalit bilan) va `config/installed.lock` ni yaratadi. Shundan so'ng `/install` yopiladi.
Ssh orqali o'rnatish: `HH_DB_NAME=… HH_DB_USER=… HH_DB_PASS=… HH_ADMIN_EMAIL=… HH_ADMIN_PASSWORD=… HH_APP_URL=https://… php bin/install.php --demo`

**`config/config.php` ni hech qachon GitHub'ga yuklamang va zaxira nusxasini xavfsiz joyda saqlang** — undagi `app_key` yo'qolsa,
bazadagi shifrlangan parollar/kalitlarni qayta tiklab bo'lmaydi.

## 5. Cron (majburiy)
Panel → Cron jobs, har 15 daqiqada:
```
*/15 * * * * /usr/local/bin/php /home/USER/hunter-hosting/cron/run.php >> /home/USER/hunter-hosting/storage/logs/cron.log 2>&1
```
(PHP yo'lini hosting qo'llab-quvvatlashidan bilib oling: `which php`.) Cron: yangilash hisoblari, to'lanmaganlarni to'xtatish/o'chirish,
vazifalar navbatini qayta ishlash. Admin panel bosh sahifasidagi "Cron ishlayapti" belgisi yashil bo'ladi.

## 6. Birinchi kirish va sozlash
1. `https://domen/login` — administrator sifatida kiring, profilda **2FA** ni yoqing.
2. Admin → Sozlamalar → Umumiy: sayt nomi, aloqa ma'lumotlari, NS manzillari.
3. Admin → Sozlamalar → E-mail (SMTP): "Sinov xati yuborish".
4. Qolganini [GO_LIVE_SALES.md](GO_LIVE_SALES.md) bo'yicha davom ettiring.

## 7. Yangilash
Yangi versiyani yuklang (`config/` va `storage/` ga tegmang). Sxema o'zgarishlari bo'lsa, `database/migrations/` da ko'rsatma bo'ladi.
Yangilashdan oldin bazadan zaxira nusxa oling.

## Muammolar
- 500 xato: `storage/logs/php-error.log` ni o'qing; PHP versiyasi/kengaytmalarini tekshiring.
- "Sessiya muddati tugadi": `storage/sessions` ga yozish huquqini tekshiring.
- Payme "Insufficient privilege": Authorization sarlavhasi PHP ga yetib bormayapti — `.htaccess` ishlayotganini tekshiring (mod_rewrite).
