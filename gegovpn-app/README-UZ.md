# GegoVPN Android ilovasi (APK)

Ilova **Hiddify** (ochiq manbali, GPL-3.0, sing-box yadrosi) asosida qurilgan. Biz uning kodini o'zgartirmay saqlaymiz,
`patch.py` esa uni GegoVPN'ga moslaydi. Shu papka ilovaning to'liq o'zgartirishlari manbasi (GPL talabi).

## Nima o'zgargan (`patch.py`)
- Nom: **GegoVPN**, paket: `uz.gegovpn.app`, ikonka: logotip
- Binafsha mavzu, doim qorong'i (tizim ranglari o'chirilgan)
- Til: **avval o'zbek**, keyin rus va ingliz (sozlamalardan tanlanadi; tayyor tarjimalar bor)
- `gegovpn://import/<obuna-havolasi>` havolasi kalitni ilovaga o'zi qo'shadi (Mini App'dagi "Ilovada ochish")
- Hiddify'ning o'z yangilanish tekshiruvi o'chirilgan (mijozga begona yangilanish chiqmasligi uchun)

## APK olish
GitHub → **Actions** → **Build GegoVPN APK** → **Run workflow**. Tugagach pastdagi **Artifacts** dan `GegoVPN-apk` ni yuklang.
- Telefon uchun odatda `app-arm64-v8a-release.apk`.
- Imzo kaliti qo'yilmasa, APK sinov imzosi bilan chiqadi (o'rnatish mumkin). Do'konga yoki doimiy yangilanishga
  chiqishdan oldin `GEGO_KEYSTORE_B64`, `GEGO_STORE_PASSWORD`, `GEGO_KEY_PASSWORD`, `GEGO_KEY_ALIAS` sirlarini qo'shing.
  Kalitni yo'qotmang: yo'qolsa, ilovani yangilab bo'lmaydi.

## Qolgan ishlar
- Bosh ekran va ro'yxatlarni taqdim etilgan dizaynga yaqinlashtirish (hozir Hiddify tartibi, GegoVPN ranglarida)
- Mini App'da "Ilovada ochish" tugmasi va APK yuklab olish havolasi
- Hiddify'ning aloqa havolalari (bug report, Telegram kanal) o'zimizniki bilan almashtirish
