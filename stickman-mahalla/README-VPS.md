# Stickman Mahalla — VPS'ga o'rnatish (Cloudflare + nginx:8443)

`README.txt` va u yerdagi `server/` yo'riqnomasi oddiy VPS uchun (port 80/443 + certbot). Bu VPS'da 443 portni Xray egallagan,
HTTPS Cloudflare orqali, shuning uchun shu papkadagi **`deploy.sh`** ishlatiladi:

```bash
curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/<BRANCH>/stickman-mahalla/deploy.sh | DOM=narda.gegonet.uz REF=<BRANCH> bash
```

- nginx + php-fpm + `php-sqlite3` + `php-mbstring` o'rnatadi, fayllarni `/var/www/stickman/` ga qo'yadi.
- Baza `/var/www/stickman/data/sm_*.sqlite` — qayta ishga tushirganda o'chmaydi.
- Cloudflare ortida `api.php` cheklovlari haqiqiy foydalanuvchi IP si bo'yicha ishlashi uchun `CF-Connecting-IP` ulanadi.
- Shu domenda oldin o'rnatilgan Narda bo'lsa, u `/narda/` da qoladi.
- Birinchi bo'lib `abu_oka` nik bilan ro'yxatdan o'ting — u ADMIN bo'ladi.
