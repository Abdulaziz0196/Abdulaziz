# Lite Launcher

Samsung Galaxy A21s kabi kuchsiz telefonlar uchun yengil bosh ekran (launcher).
Hech qanday qo'shimcha kutubxonasiz, oddiy Java'da yozilgan: APK hajmi ~37 KB. Android 8.0 va undan yangi istalgan telefonda ishlaydi.

## Imkoniyatlar
- Soat va o'zbekcha sana
- Ilova qidiruvi: lotin va kirill yozuvida (`ютуб` → YouTube)
- Avtomatik papkalar: Ijtimoiy, O'yinlar, Media, Moliya, Foydali, Tizim
- Namoz vaqtlari (internetsiz hisoblanadi) va qibla yo'nalishi, 21 ta shahar
- Bosh ekranda 8 ta sevimli ilova
- Qorong'i dizayn; "Tez ochish" rejimi (standart yoqilgan): ilovalar animatsiyasiz darhol ochiladi
- 🎮 O'yin rejimi: fon ilovalarini yopadi, quvvat tejash, zaryad, harorat va bo'sh xotirani tekshiradi,
  o'yin paytida qo'ng'iroq va xabarlarni bloklaydi, launcherga qaytganda hammasini qayta yoqadi
- ⚡ Tozalash: fon ilovalarini yopadi va bo'sh RAMni ko'rsatadi
- 🚀 Telefonni tezlashtirish maslahatlari (sozlamalarda)

## Boshqarish
- Yuqoriga suring: barcha ilovalar
- Pastga suring: bildirishnomalar
- 🎮 tugmasini bosib turing: o'yinni almashtirish
- Ilovani bosib turing: bosh ekranga qo'shish, chapga surish, o'chirish
- Bo'sh joyni bosib turing yoki ⚙: sozlamalar

## O'rnatish
`LiteLauncher-1.1.apk` ni telefonga yuklab oling va oching. "Noma'lum manbalar"ga ruxsat bering.
Keyin ⚙ → "Asosiy launcher qilib tanlash".

## Yig'ish
Android SDK (platform 34) va Gradle 8.14 kerak:

```
echo "sdk.dir=/path/to/android-sdk" > local.properties
gradle assembleRelease
```
