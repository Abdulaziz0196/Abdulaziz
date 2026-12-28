# GEGO Super Car 3D

Chizma asosida kod bilan qurilgan 3D model, brauzer shourumi va haydash trassasi (three.js 0.160, `vendor/` ichida).

Sahifa ishlatadigan fayllar:

- `index.html`, `main.js`: sahna, zal, kamera, tugmalar.
- `drive.js`: haydash rejimi: boshqaruv, kamera, tovush, tutun, to'qnashuv, asboblar.
- `physics.js`: olti erkinlik darajali kuzov, osma, shina, dvigatel, ezilish kuchlari va trassa chizig'i.
- `damage.js`: kuzov ezilishi, uziladigan qismlar, oyna darzi, uchqun, ta'mirlash.
- `world.js`: osmon, yo'l, tribuna, daraxtlar, tog'lar.
- `materials.js`, `textures.js`: bo'yoq, charm, karbon, ekran va belgi teksturalari.
- `car-data.js`: tayyor model (gzip, base64). Soya va LED yog'dusi oldindan hisoblangan.

Modelni quruvchi fayllar (o'zgartirilsa `car-data.js` qayta yasaladi):

- `car.js`: kuzov, g'ildirak, dvigatel. `BODY` jadvali kuzovning nazorat nuqtalari (metrda).
- `interior.js`: o'rindiq, torpedo, rul, konsol, eshik ichi.
- `surface.js`: sirtni silliqlash va panellarga kesish.
- `bake.js`, `build.cjs`: hammasini yig'ib `car-data.js` yozadi:
  `npm i --no-save three@0.160.0 three-mesh-bvh@0.7.3 playwright && node build.cjs 28`

Ishga tushirish: `python3 -m http.server` va brauzerda `http://localhost:8000`.

## Kolleksiya, uchish, ovoz, muxlislar

- `aircraft.js`: VH-5 vertolyoti va B-5 raketa-samolyoti (qurolsiz, fuqaro ko'rinishida), kabinalari va asboblar ekrani bilan.
- `fly.js`: uchish fizikasi, qo'nish, halokat, kameralar, boshqaruv (klaviatura, geympad, sensorli tugmalar), tovush.
- `sound.js`: dvigatel ovozi haqiqiy yozuvlardan (`snd/`): BMW, Mercedes S63 AMG, Ferrari 360, BMW 320 va superkar; glushitel portlashlari ham haqiqiy. Manbalar va litsenziya: `snd/MANBA.md`.
- `people.js`: tribunadagi muxlislar va bayroqlar; mashina yaqinlashganda jonlanadi.
- `ao.js`: burchaklardagi tabiiy soya (Yuqori va Maksimal sifat).
- Migalka va sirena: maydonda "Migalka" tugmasi yoki M klavishi (chiroq, chiroq va sirena, o'chiq).
