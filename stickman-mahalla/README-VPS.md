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

## Mashina modellari: «Asl» va «Yangi» (v3.1)

Mashinalar ikki xil to'plamda keladi; o'yinda mashina yoniga borib 🧰 tugmasini bosing → panel pastidagi **🎨 Model** tugmasi almashtiradi
(tanlov brauzerda `localStorage.sm_carv` da saqlanadi, sahifa qayta yuklanadi):

- **Asl** (standart) — `v2.8` zipdagi mashinalar o'zgarmagan holda: Mercedes‑AMG GT3 ×2, Red Bull AMG, Project One, Malibu (panjara, yulduz,
  liveriya, chiroqlar, g'ildirak disklari ranglari bilan). Ular `site/models/cars/asl/*.bin` da; `tools/orig_cars.py` zipdagi ma'lumotdan
  (`tools/orig_cars_data.json`) yasaydi: materiallarga ajratadi (kuzov/plastik/chiroq/oyna), eshiklar, kapot va bagajni kesib ochiladigan qiladi,
  uzoq masofa uchun LOD1/LOD2 yasaydi. Panel o'rinlari `tools/orig_specs.py` da. Eslatma: bu setkalar zipning o'zida ~7–9 ming uchburchakka
  soddalashtirilgan edi, shuning uchun ularning shakli (g'ijim sirt) asl faylnikidan yaxshi bo'la olmaydi.
- **Yangi** — qo'lda yasalgan silliq protsedura modellar (`site/models/cars/*.bin`, quyida): salon, kapot ostidagi motor, aylanuvchi g'ildirak.

## Realistik mashinalar va Dubay/Toshkent minoralari (v3.0)

- **Mashinalar** (`site/smcars.js` + `site/models/cars/*.bin`): Malibu (4 eshikli), Project One, AMG GT3 ×2 va Red Bull AMG.
  Har biri ~60 ming uchburchakli, haqiqiy salon (o'rindiq, rul, panel), kapot ostidagi motor bo'limi, bagaj, ko'zgu, tutqich, chiroqlar,
  tiniq oyna va soya/ko'zgudek bo'yoq. Yaqinda (≈30 m) to'liq detalli, uzoqda 2 bosqichli yengil model (LOD) ishlatiladi.
- **Eshik, kapot, bagaj ochiladi**: mashinaga yaqinlashganda o'ng pastda 🧰 tugmasi chiqadi → panel: haydovchi eshigi, yo'lovchi eshigi,
  (Malibu'da orqa eshiklar), kapot, bagaj, «Hammasini yopish». Mashinaga minganda/tushganda haydovchi eshigi o'zi ochilib-yopiladi,
  tushganda o'yinchi haydovchi tomonida turadi. Har biri uchun tovush bor (eshik, kapot, bagaj, starter va motor).
- **Motor tovushi** tezlikka qarab pog'onalab (1–5-uzatma) o'zgaradi; har mashinaning o'z tembri bor.
- **Sifat sozlamasi**: «Past» da bir vaqtda 2 ta, «Ultra»da 7 ta to'liq detalli mashina chiziladi (telefon FPS ni saqlash uchun).
- **Burj Xalifa** (Dubay) va **Nest One** (Toshkent): `site/sm3d.js` + `site/models/{burj,nest}_{0,1,2}.bin` (3 darajali LOD).
  Shahar sharqida (x≈770–1000) turadi, o'yinda 🏙️ tugmasi bilan o'sha yerga uchib/teleport bo'lish mumkin. Modellar CC-BY — mualliflar
  «Haqida» oynasida ko'rsatilgan.
- Hamma `models/*.bin` fayllar nginx'da gzip + 7 kunlik kesh bilan beriladi (`deploy.sh` o'zi sozlaydi). Katta Burj modeli (≈10 MB)
  faqat unga yaqinlashganda yuklanadi.
- Modellarni qayta yasash (ixtiyoriy, serverda kerak emas): `python3 tools/build_cars.py malibu --outdir site/models/cars` (numpy, scipy,
  scikit-image, meshoptimizer kerak); minoralar uchun `tools/build_landmarks.py`. Mashina tavsiflari: `tools/car_specs.py`.
