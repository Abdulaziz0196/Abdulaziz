# MyPay: saytni ishga tushirish (5 daqiqa)

## 1. Saytni Render'da oching
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Abdulaziz0196/Abdulaziz)

1. Tugmani bosing, Render'ga GitHub bilan kiring.
2. Reja: **Starter** (pullik, ma'lumotlar o'chib ketmasligi uchun doimiy disk kerak).
3. Qiymatlarni so'raganda hozircha **hammasini bo'sh qoldiring**. Sayt test rejimida (soxta pul) ochiladi.
4. Deploy tugagach Render manzil beradi: `https://mypay-xxxx.onrender.com`. Shu manzilni nusxalang.

## 2. Click'da MyPay uchun yangi kassa
merchant.click.uz → Kassalar → yangi kassa. Eski kassalarni (bot, evilsmm) ishlatmang.

| Maydon | Qiymat |
|---|---|
| Prepare URL | `https://mypay-xxxx.onrender.com/click/prepare` |
| Complete URL | `https://mypay-xxxx.onrender.com/click/complete` |

Kassadan `service_id` va `secret_key` ni, profildan `merchant_id` ni oling.

## 3. Render → mypay → Environment
| Kalit | Qiymat |
|---|---|
| `GATEWAY` | `click` |
| `CLICK_SERVICE_ID` | kassa raqami |
| `CLICK_MERCHANT_ID` | firma raqami |
| `CLICK_SECRET_KEY` | maxfiy kalit (hech kimga bermang, chatga yozmang) |
| `BASE_URL` | `https://mypay-xxxx.onrender.com` |
| `TEST_PHONES` | o'z raqamingiz, masalan `901234567` |

Saqlang. Render o'zi qayta ishga tushadi.

## 4. Sinov
Saytga o'z raqamingiz bilan kiring → To'ldirish → 1 000 so'm → Click'da to'lang.
Bir necha soniyada hamyonga tushishi kerak. Tushmasa: Render → Logs va merchant.click.uz da shu tranzaksiyaning xato kodini yuboring.

## Hali yo'q (haqiqiy foydalanuvchilar uchun kerak)
- Haqiqiy SMS provayder (Eskiz yoki PlayMobile). Shu paytgacha faqat `TEST_PHONES` dagi raqamlar kira oladi.
- Hamyondan pul yechish va operator to'lovlari.
- Nasiya uchun litsenziyali moliyalovchi va yurist tekshiruvi.
