# ECHOBOUND — OUTPOST 09

Qorli stansiyada kechadigan 3D sarguzasht. GDD bo‘yicha birinchi MVP: bitta kichik xarita, 1–4 o‘yinchi.
Brauzerda ishlaydi (Three.js), shuning uchun telefonda o‘rnatmasdan ochiladi.

## O‘yinda nima bor

- **Tadqiqot:** ECHO skaneri o‘tmishdagi odamlarning 7 ta izini ko‘rsatadi, ularning 4 tasi ohang notasini beradi.
- **ECHO jumbog‘i:** topilgan ohangni rezonatorlarda chalib, laboratoriya eshigini ochasiz.
- **Mini poyga:** quvvat elementini 8 ta darvozadan o‘tib, 60 soniyada olib kelasiz. Oltin 20 s, kumush 26 s.
- O‘rgatish bosqichi, profil va daraja, erkak va ayol qahramon, subtitr, grafika va FPS sozlamalari, tugma o‘lchami.
- Xona kodi bilan 4 kishigacha birga o‘ynash, uzilganda 45 soniya ichida qaytish.

## Boshqarish

| | Telefon | Kompyuter |
|---|---|---|
| Yurish | chap joystik | W A S D |
| Qarash | o‘ng tomonni surish | sichqoncha |
| Yugurish | `»` | Shift |
| Sakrash | `↑` | Space |
| Skaner | to‘lqin tugmasi | Q |
| Ishlatish | ekrandagi tugma | E |
| Imo-ishora | qo‘l tugmasi | T |

## Ishga tushirish

```bash
npm install
npm run build   # dist/index.html va ../docs/echobound/ ni yaratadi
npm start       # http://localhost:8080, birga o‘ynash bilan
npm test
```

`dist/index.html` bitta faylning o‘zi yolg‘iz rejim uchun yetarli. Birga o‘ynash uchun `npm start` serveri kerak.

Server sozlamalari: `PORT` va `DATA_FILE` (profillar saqlanadigan JSON fayl). Diskni saqlamaydigan hostingda
qayta ishga tushganda profillar yo‘qoladi, shuning uchun `DATA_FILE` doimiy diskda bo‘lishi kerak.

Hozirgi server: https://echobound-wev7.onrender.com (Render, bepul tarif: 15 daqiqa jimlikdan keyin uxlaydi, profillar diskda qolmaydi).

## Tuzilishi

- `shared/`: xarita, fizika va qoidalar. Klient ham, server ham aynan shu kodni ishlatadi.
- `server/`: xonalar, tekshiruv va profillar. Natijani server hal qiladi.
- `client/`: grafika, qahramonlar, ovoz, boshqaruv va interfeys. Matnlar `client/text.js` da.
- `tools/bake_human.py`: qahramon modellarini tayyorlaydi. Natijasi `client/assets/` da, qayta ishga tushirish shart emas.

## Litsenziyalar

- Three.js: MIT.
- Odam modellari va teri teksturalari: MakeHuman, CC0 (npm `ara3d-data` 1.4.0 paketidan olingan).
- Kiyim, tabiat, binolar va barcha tovushlar kod bilan yaratilgan.
