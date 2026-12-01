# Hosting sotuvini yoqish (ketma-ket ro'yxat)

Admin panel bosh sahifasidagi **"Sotuvni yoqish ro'yxati"** shu qadamlarni yashil qiladi.

1. **O'rnatish va HTTPS** — [INSTALL_SYSDC.md](INSTALL_SYSDC.md). Admin 2FA yoqilgan.
2. **Cron** — har 15 daqiqada `cron/run.php`.
3. **E-mail (SMTP)** — Sozlamalar → E-mail. Sinov xatini yuboring. (Parolni tiklash, hisob-fakturalar, xizmat tayyor xatlari shu orqali ketadi.)
4. **Tariflar va narxlar** — Admin → Tariflar. Namunadagi narxlar **faqat misol**: o'zingizniki bilan almashtiring. Davr chegirmalari: Sozlamalar → Umumiy.
5. **Hosting serveri ulash** — Admin → Serverlar → "Qo'shish": turi (ISPmanager / cPanel-WHM / Plesk), host, login/token, IP, NS.
   "Ulanishni tekshirish" yashil bo'lishi kerak. Tarifda "Panel paketi" ga panelingizdagi preset/package nomini yozing.
6. **To'lov usullari** — Sozlamalar → To'lov tizimlari:
   - **Click**: merchant kabinetidan `service_id`, `merchant_id`, `SECRET_KEY`; Click kabinetiga callback: `https://domen/pay/click`
   - **Payme**: `merchant ID`, `KEY`; endpoint: `https://domen/pay/payme`
   - **Uzcard/Humo** karta o'tkazma: karta raqami — mijoz chek raqamini yuboradi, siz Admin → To'lovlar da tasdiqlaysiz
   - **USDT**: hamyon manzili va kurs
   Ulanmagan usul mijozga "hozircha ulanmagan" deb o'chiq ko'rinadi — soxta tugma yo'q.
7. **Domenlar** — Admin → Domen zonalari: narxlar. Registrator API ulamasangiz domenlar qo'lda ro'yxatdan o'tkaziladi.
8. **Yuridik matnlar** — Foydalanish shartlari va Maxfiylik siyosati namuna (qoralama): `lang/*.php` ichidagi `terms.*` / `privacy.*` ni yurist bilan yangilang.
9. **Sinov buyurtmasi** — o'zingiz mijoz sifatida ro'yxatdan o'ting, eng arzon tarifni oling, to'lang (yoki Admin → Hisob-fakturalar → "To'langan deb belgilash"),
   serverda akkaunt yaratilganini, e-mail kelganini, paneldan kirishni tekshiring. Keyin xizmatni to'xtating/o'chiring.
10. **Ommaga e'lon** — shundan keyingina reklama qiling.

**Pul, domen yoki xizmat xarid qilish, to'lov tizimlari bilan shartnoma tuzish — sizning qaroringiz va hisobingizdan;** platforma buni o'zi qilmaydi.
