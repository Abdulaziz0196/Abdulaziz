# Narda — PWA (o'zbekcha / русский / English)

Brauzerda ishlaydigan va telefonga ilova sifatida o'rnatiladigan narda (PWA). Server kodi kerak emas — oddiy statik fayllar.

## Nimalar bor
- 🔑 **Kirish = ro'yxatdan o'tish (bitta oyna)**: login va parol yozasiz. Hisob bo'lmasa — o'sha zahoti yaratiladi, bor bo'lsa — kirasiz (parol noto'g'ri bo'lsa aytadi). Reyting hisobga bog'lanadi — boshqa telefonda kirsangiz ham saqlanadi. «Mehmon sifatida» ham o'ynash mumkin.
- 🌐 **Online**: «Xona yaratish» → havolani do'stingizga yuboring → u ochib «Qo'shilish»ni bosadi. Har kim o'z telefonida o'ynaydi, zarni server tashlaydi. Mehmon o'z toshlarini pastda ko'radi.
  - **Reytingli online**: ikkala o'yinchi hisobga kirgan bo'lishi kerak; reytingni server hisoblaydi (g'olib +3…+20 × ochko, raqib reytingiga qarab), maslahat yo'q.
  - **Reytingsiz online**: mashq — admin uchun strelka, murabbiy va maslahat.
- 🟢 **Admin uchun avto-strelka**: navbatingiz kelganda eng yaxshi yurish doskada yashil strelka bilan ko'rinadi (online va kompyuterga qarshi reytingsiz o'yinda). Boshqalarda bu yo'q.
- **Qisqa narda** (urish bor) va **Uzun narda** (urish yo'q, "bosh"dan bittadan, 6 lik blok qoidasi).
- **Kompyuter raqib**: Oson / O'rtacha / Qiyin.
- **Reytingli** rejim: 0 balldan boshlanadi. G'alaba: oson +5, o'rta +10, qiyin +20 (mars ×2, koks ×3). Mag'lubiyat: oson −8, o'rta −5, qiyin −3. Darajalar: Yangi boshlovchi → Havaskor (100) → Tajribali (300) → Usta (600) → Grossmeyster (1000).
- **Reytingsiz** rejim — admin uchun o'rgatuvchi vositalar:
  - 💡 **Maslahat**: eng yaxshi 3 yurish, yutish ehtimoli va doskada yashil strelka.
  - 🎓 **Murabbiy**: har yurishingizdan keyin baho (zo'r / yaxshi / xato), yaxshiroq yurish va *nega*.
  - **Yutish ehtimoli** chizig'i.
- **Darslar** (8 ta, faqat admin): doska, yurish yo'nalishi (strelka), urish, chiqarish, strategiya, uzun narda.
- **Strelka** tugmasi (⋯ menyu) — toshlar qaysi tomonga yurishini doskada ko'rsatadi.
- Reytingli o'yinda maslahat va murabbiy **yo'q**.
- Oflayn ishlaydi, o'yin saqlanadi (keyin «Davom ettirish»).

## Admin
Admin — faqat **`abu_usrri`** loginli hisob. Shu login bilan kirsangiz (yoki ro'yxatdan o'tsangiz) admin avtomatik yoqiladi: darslar, strelka, murabbiy, maslahat va yutish ehtimoli. Boshqa hisoblarda admin bo'limi umuman ko'rinmaydi. Adminlikni server tekshiradi (PIN yo'q). Boshqa loginni admin qilish: `deploy.sh` ni `ADMINS=login1,login2` bilan ishga tushiring.

## VPS'ga o'rnatish (gegonet.uz/narda)
VPS'da (root) bitta buyruq:
```
curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/main/narda/deploy.sh | REF=main bash
```
(PR merge qilinmagan bo'lsa `main` o'rniga branch nomini yozing.)

Skript: fayllarni `/var/www/narda` ga qo'yadi, nginx'ga `/narda/` va online server (`/narda/api.php`, PHP) ni qo'shadi va tekshiradi. Online xonalar `/var/lib/narda` da saqlanadi (2 kundan keyin o'chadi). Natija:
- `https://s.gegonet.uz:8443/narda/` — darhol ishlaydi (mavjud bot sayti orqali).
- `https://gegonet.uz:8443/narda/`
- `https://gegonet.uz/narda/` — VPS'da 443 port VPN (Reality) bilan band. Shuning uchun **Cloudflare** → gegonet.uz → **Rules → Origin Rules** → *Create rule*: `Hostname equals gegonet.uz` → **Destination port: 8443** → Deploy. SSL/TLS rejimi **Full** bo'lsin.

Yangilash — shu buyruqni qayta ishga tushirish. Kod o'zgarganda `sw.js` dagi `VERSION` ni oshiring.

## Telefonga o'rnatish
iPhone: Safari → Ulashish → «Bosh ekranga qo'shish». Android (Chrome): menyu → «Ilovani o'rnatish».

## Tekshiruv
`node narda/tests/engine.test.js` — qoidalar va AI testlari.
