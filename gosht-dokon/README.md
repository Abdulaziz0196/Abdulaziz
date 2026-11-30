# Go'shtBor — onlayn go'sht do'koni

- `index.html` — xaridorlar uchun do'kon (bosh sahifa, katalog, savat, buyurtmalar, profil)
- `admin.html` — admin panel (statistika, mahsulotlar, buyurtmalar, mijozlar, ombor, hisobotlar, sozlamalar). Boshlang'ich PIN: `1234` — darhol o'zgartiring.
- `data.js` — mahsulotlar, sozlamalar va ma'lumot saqlash (hozircha brauzer xotirasi)
- `style.css` — kunduzgi va tungi rejim

Hozircha ma'lumotlar har bir qurilmaning o'z brauzerida saqlanadi, shuning uchun
boshqa telefondan berilgan buyurtmalar admin panelga kelmaydi — ular Telegram orqali keladi
(admin → Sozlamalar → Telegram username). Keyingi qadam: ma'lumotlar bazasini ulash.

## Xarita va yetkazib berish
- Xarita: Leaflet (`vendor/leaflet`, BSD-2 litsenziya) + OpenStreetMap. Manzil nomi Nominatim orqali avtomatik topiladi.
- Admin → Sozlamalar → **Do'kon joylashuvi**: do'konni xaritada belgilang (masofa va "yo'l ko'rsatish" shu nuqtadan).
- Admin → Sozlamalar: dostavka narxi, har km narxi, bepul yetkazish chegarasi, eng uzoq masofa.
- Mijoz savatda xaritadan joy tanlaydi yoki "Joylashuvimni aniqlash" bosadi; admin buyurtmada xarita va Yandex/Google yo'l tugmalarini ko'radi.
