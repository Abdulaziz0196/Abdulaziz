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
2. `cp .env.example .env`, to'ldiring, `npm install`, `npm start` (Node 18+; 22.5+ bo'lsa tezroq o'rnatilgan baza ishlatiladi).
3. systemd yoki `pm2` bilan doimiy ishga tushiring. Webhook portini faqat Humo dasturi manzilidan oching yoki Caddy/HTTPS orqasiga qo'ying.
4. Test: `npm test`.

## Hostingga o'rnatish (cPanel "Setup Node.js App", sysdc.uz kabi) — beta uchun
VPS hali yo'q bo'lsa, botni oddiy hostingda ishga tushirsa bo'ladi. Hostingda doimiy jarayon o'chirib qo'yiladi, shuning uchun bot **webhook** rejimida ishlaydi: Telegram har xabarni saytingizga yuboradi va bot o'zi uyg'onadi.

1. **Subdomen** oching, masalan `bot.gegovpn.uz`, va unga **SSL (HTTPS)** yoqing (panelda "SSL/TLS" yoki "Let's Encrypt").
2. Fayllarni yuklang: `https://abdulaziz0196.github.io/Abdulaziz/gegovpn/bot.zip` ni yuklab, panel "File Manager"da masalan `gegovpn-bot/` papkasiga **Extract** qiling.
3. **Setup Node.js App → Create Application**:
   - Node.js version: **eng yangisini** tanlang (22 bo'lsa 22; 18/20 ham ishlaydi).
   - Application mode: Production
   - Application root: `gegovpn-bot`
   - Application URL: `bot.gegovpn.uz`
   - Application startup file: `src/index.js`
4. Shu sahifada **Run NPM Install** ni bosing.
5. `gegovpn-bot/.env` faylini yarating (`.env.example` dan nusxa) va to'ldiring. Eng kamida:
   ```
   BOT_TOKEN=BotFather bergan token
   ADMIN_IDS=sizning Telegram ID raqamingiz
   BOT_USERNAME=gegovpnapp
   PUBLIC_URL=https://bot.gegovpn.uz
   ```
   (`WEBAPP_URL` shart emas: bo'sh bo'lsa `PUBLIC_URL/app` ishlatiladi.)
   (`PORT` yozmang — hosting o'zi beradi.)
6. **Restart** ni bosing, keyin brauzerda `https://bot.gegovpn.uz/health` oching: `{"ok":true}` chiqsa, bot ishlayapti. Telegramda @gegovpnapp ga `/start` yozing.

**Bot imkoniyatlari:** `/start` — logoli banner, holat va balans, «🚀 Ilovani ochish» (Mini App), tariflar, kalitlar, ilovani yuklab olish, qo'llanma, do'stlar (+10 ₽), promokod, yordam. Chat pastida doimiy «GegoVPN» tugmasi chiqadi. Obuna tugashiga 1 kun qolganda bot o'zi eslatadi.

**Admin panel:** botga `/admin` yozing yoki `/start` menyusidagi **🛠 Admin panel** tugmasini bosing (faqat `ADMIN_IDS` dagilarga ko'rinadi). Ichida: statistika va daromad, cheklarni rasm bilan ko'rib tasdiqlash/rad etish, mijoz qidirish va balans qo'shish/yechish, kurs, promokodlar (yaratish/o'chirish), hammaga xabar yuborish.

**Beta cheklovi:** Marzban (VPN serveri) hali ulanmagan bo'lsa, menyu, Mini App, balans va to'lovlar ishlaydi, lekin **kalit berilmaydi** (sinov/sotib olishda xato chiqadi, pul qaytariladi). VPS + Marzban ulangach `.env` ga `MARZBAN_*` qatorlarini yozib Restart qilasiz.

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
