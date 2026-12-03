# GegoVPN — Telegram bot (sotuv + avtomatik kalit)

Reklamasiz VPN uchun bot. Mijoz botga kiradi → 3 kun bepul sinaydi yoki sotib oladi → bot Marzban panelida kalit yaratib beradi.

## Mini App (menyusiz oqim)
`/start` bosilsa bot faqat qisqa xabar va bitta **"GegoVPN'ni ochish"** tugmasini beradi. Tugma Telegram ichida sayt (`public/index.html`) ochadi: sinov, sotib olish, balans to'ldirish, kalit, referal. Foydalanuvchini Telegram o'zi tanitadi (parol yo'q, `initData` imzosi serverda tekshiriladi). Mijoz kalitni nusxalab APK ilovaga kiritadi.
- `.env` da `WEBAPP_URL` (HTTPS manzil) ni yozing. Bo'sh bo'lsa, bot eski tugmali menyuga qaytadi.
- BotFather: `/mybots → Bot Settings → Menu Button` ga ham shu manzilni qo'yish mumkin.
- Mini App uchun HTTPS majburiy: Caddy (`server/Caddyfile` namunasi bor) yoki Cloudflare orqali `HTTP_PORT` ga yo'naltiring.
- Qo'lda to'lov: Mini App kartani ko'rsatadi, mijoz chekni **botga rasm qilib** yuboradi, adminga tasdiqlash tugmasi boradi.

## Narxlar (`src/pricing.js`)
| Muddat | 1 qurilma | Oyiga |
|---|---|---|
| 1 oy | 99 ₽ | 99 ₽ |
| 2 oy | 166 ₽ | 83 ₽ |
| 3 oy | 225 ₽ | 75 ₽ |

Qo'shimcha qurilma: **+50 ₽/oy** (har biri). Eng ko'pi 5 qurilma. Referal: do'st **birinchi** xaridini qilsa taklif qilgan odamga **+10 ₽**. Yangi foydalanuvchiga **3 kun bepul** (1 qurilma, bir marta).

## Balans: so'm va rubl
- Hisob ichkarida **rublda** (tiyin aniqligida) yuritiladi; mijoz so'mda to'laydi, bot kurs bo'yicha rublga o'giradi va ikkalasini ko'rsatadi.
- Kurs: `/rate 150` (admin buyrug'i). To'lov paytidagi kurs qo'llanadi.
- Rus kartasi bilan qo'lda to'lasa — summa to'g'ridan-to'g'ri rublda hisoblanadi.

## To'lov usullari
1. **Humo avtomatik.** Bot mijozga summani noyob qilib beradi (masalan 30 047 so'm) va 30 daqiqa kutadi. Sizdagi Humo tekshiruvchi dastur to'lov kelganda shu manzilga so'rov yuborishi kerak:
   ```
   POST http://SERVER:8080/webhook/humo
   x-secret: <WEBHOOK_SECRET>
   {"amount": 30047}
   ```
   Bot mos hisobni topib, balansga qo'shadi va mijozga xabar yuboradi. (Sizdagi avtomat dastur qanday ishlashini ko'rsangiz, shunga moslab beraman.)
2. **Qo'lda** (UZ karta yoki RU karta): mijoz chek rasmini yuboradi, adminga "✅/❌" tugmali xabar boradi.

## Qurilmalar
Har bir qurilma = alohida kalit (Marzban'da `g<id>_1`, `g<id>_2` …). Qurilma sonini kalit soni cheklaydi, shuning uchun bitta kalitni hamma ishlata olmaydi.

## O'rnatish
1. **Panel serveri** (VPS): Marzban o'rnatiladi, `VLESS + Reality` inbound qo'shiladi. Keyin Marzban "Nodes" bo'limidan boshqa davlatlardagi serverlar ulanadi — foydalanuvchi bitta kalitda barcha davlatlarni ko'radi.
2. `cp .env.example .env`, to'ldiring, `npm install`, `npm start` (Node 22.5+).
3. systemd yoki `pm2` bilan doimiy ishga tushiring. Webhook portini faqat Humo dasturi manzilidan oching yoki Caddy/HTTPS orqasiga qo'ying.
4. Test: `npm test`.

## 1000 foydalanuvchi uchun VPS (taxminiy, narxlarni tekshiring)
Cheklov protsessor emas, **trafik va kanal**. Taxmin: bir vaqtda 300–400 kishi, oyiga o'rtacha 15–30 GB/kishi → jami **15–30 TB/oy**.

| Vazifa | Tavsiya | Taxminiy narx |
|---|---|---|
| Panel + bot | 1 ta: 2 vCPU, 2–4 GB RAM, 40 GB SSD | ~$5–8/oy |
| VPN node (har bir davlat) | 2 vCPU, 2 GB RAM, **1 Gbit port, ≥20 TB trafik yoki cheksiz** | ~$4–10/oy |
| Boshlang'ich davlatlar | Germaniya, Finlyandiya/Niderlandiya, Turkiya, Qozog'iston | 3–4 node |
| 1000 kishiga | 4–6 node, yukni davlatlar bo'yicha taqsimlash | jami ~$40–70/oy |

Maslahat: 100–200 mijozgacha 2–3 node yetadi; mijoz o'sgan sari node qo'shing (Marzban'da bir necha daqiqa). Trafik limitiga tez yetsangiz, arzon-cheksiz trafikli provayderlarni qidiring. Hetzner kabi provayderlarda VPN uchun foydalanish shartlarini oldindan o'qing.

## Keyingi bosqich: APK
Bot hozircha kalit havolasini beradi; mijoz Hiddify/v2rayNG ilovasiga qo'shadi. Keyingi qadam — **GegoVPN nomli o'z APK'ingiz**: ochiq manbali klientni (Hiddify) rebrend qilib, kalitni bot havolasi orqali bir bosishda qo'shiladigan, reklamasiz qilish. Buning uchun Android build muhiti va logotip kerak.
