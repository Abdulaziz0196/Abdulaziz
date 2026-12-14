# Stickman Mahalla — VPS'ga o'rnatish (Cloudflare + nginx:8443)

`README.txt` va u yerdagi `server/` yo'riqnomasi oddiy VPS uchun (port 80/443 + certbot). Bu VPS'da 443 portni Xray egallagan,
HTTPS Cloudflare orqali, shuning uchun shu papkadagi **`deploy.sh`** ishlatiladi:

```bash
curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/<BRANCH>/stickman-mahalla/deploy.sh | DOM=narda.gegonet.uz REF=<BRANCH> bash
```

- nginx + php-fpm + `php-sqlite3` + `php-mbstring` o'rnatadi, fayllarni `/var/www/stickman/` ga qo'yadi.
- Baza `/var/www/stickman/data/sm_*.sqlite` — qayta ishga tushirganda o'chmaydi.
- Cloudflare ortida `api.php` cheklovlari haqiqiy foydalanuvchi IP si bo'yicha ishlashi uchun `CF-Connecting-IP` ulanadi.
- Shu domenda oldin o'rnatilgan Narda o'yini endi ko'rsatilmaydi (sozlamasi `/root/narda_site.conf.bak-stickman` ga zaxiralanadi; Narda fayllari va bazasi diskda qoladi, hech narsa o'chirilmaydi).
- Birinchi bo'lib `abu_oka` nik bilan ro'yxatdan o'ting — u ADMIN bo'ladi.

## Tiniqlik va tezlik (v2.9)

- **Ekran chastotasi** o'yin boshlanishida o'lchanadi (60/90/120/144 Hz...). Brauzer kadrni ekran chastotasidan tez bera olmaydi:
  120 Hz li telefon/noutbukda 120 FPS, 60 Hz li ekranda 60 FPS. iPhone Safari/PWA ko'pincha 60 bilan cheklaydi — bu o'yinga bog'liq emas.
- **Maks. FPS** standart: `Maks` (ekran qancha bera olsa shuncha). Eski `120` sozlamasi bir marta `Maks` ga o'tkaziladi.
- **Avto sifat** endi ham pastga, ham yuqoriga o'zgaradi: telefon ko'tarsa aniqlik 3× gacha oshadi, qiynalsa kamayadi
  (oldin faqat kamayardi va xira bo'lib qolardi). Sifat/FPS ko'rsatkichi: Sozlamalar → «FPS ko'rsatish».
- Shahar 20 000 ga yaqin uchburchakli bo'laklarga bo'lingan: ekrandan tashqaridagi bo'laklar chizilmaydi (rasm o'zgarmaydi).
- 100+ FPS da soya xaritasi har ikkinchi kadrda yangilanadi; kamera inertsiyasi FPS ga bog'liq emas.
