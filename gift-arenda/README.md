# Ijaraga User NFT — NFT gift va username ijarasi (Telegram Mini App)

Telegram bot + Mini App: foydalanuvchilar NFT giftlar, usernamelar va anonim raqamlarni ijaraga beradi va oladi.
Barcha narxlar **so'mda**; balans Telegram Stars ⭐ orqali to'ldiriladi (`STAR_RATE`, standart 250 so'm = 1 ⭐). Ijara **10 daqiqadan** boshlanadi (test uchun) va istalgan muddatgacha — narx daqiqalarga proporsional. Giftlar **avtomatik beriladi** va muddat tugaganda **avtomatik qaytarib olinadi**.
npm paketlari kerak emas (Node 22+, ichki SQLite).

## Qanday ishlaydi

| | Gift (NFT) | Username / +888 raqam |
|---|---|---|
| Berish | Avtomatik: bot egasining hisobidan ijarachiga `transferGift` qiladi | Egasi Fragment'da biriktiradi va botda "✅ Berdim" tugmasini bosadi |
| Qaytarish | Avtomatik: muddat tugashi bilan bot giftni ijarachidan egasiga qaytaradi | Egasi qaytarib oladi va "↩️ Qaytib oldim" ni bosadi |
| Kafolat | Garov. Qaytmasa — har 5 daqiqada qayta urinadi, 24 soatdan so'ng garov egasiga o'tadi | Garov + administrator. 24 soatda topshirilmasa pul to'liq qaytadi |

**Muhim — nega Telegram Business kerak.** Bot gift o'tkazishi uchun u egasining ham, ijarachining ham
Telegram Business hisobiga ulanishi kerak (Sozlamalar → Telegram Business → Chat-botlar → @bot →
"Sovg'alar va yulduzlar" ruxsatlari). Telegram boshqa yo'l bermaydi: ijarachining ruxsatisiz giftni undan
qaytarib olib bo'lmaydi. Business uchun Telegram Premium kerak. Telegram har o'tkazish uchun gift
egasining yulduzlaridan haq oladi (ko'pincha 25 ⭐) — ilova buni ijaradan oldin tekshiradi.

Username va raqamlar uchun Telegram/Fragment'da bot API yo'q, shuning uchun ular egasi orqali (yarim avtomatik)
topshiriladi: pul ijara tugaguncha platformada ushlab turiladi.

### Pul oqimi
1. Ijarachi balansdan **ijara narxi + garov** to'laydi.
2. Ijara tugab, gift qaytgach: egasiga **narx − komissiya** (standart 10%), ijarachiga **garov** qaytadi.
3. Gift qaytmasa: egasiga **narx − komissiya + garov**, e'lon "yo'qolgan" bo'ladi, adminga xabar boradi.
4. Topshirishda xato bo'lsa — ijarachiga hammasi qaytadi.
5. Balans to'ldirish — Telegram Stars (avtomatik, so'mga o'giriladi). Click/Payme/CryptoBot keyin qo'shiladi. Pul yechish — so'rov, admin panelda tasdiqlanadi.

## Ishga tushirish

### Demo (Telegramsiz, kompyuterda)
```bash
cd gift-arenda
npm run demo        # http://localhost:3000
```
Soxta Telegram ishlaydi: giftlar, ulanish va to'lovlar xotirada. "Kirish" → **Demo sifatida kirish**, so'ng "Ijaralar"da **⏭ Demo: tugatish**
tugmasi avtomatik qaytarishni ko'rsatadi.

### VPS'ga o'rnatish (nft.gegonet.uz)
VPS'da root bilan bitta buyruq:
```bash
curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/claude/gifted-tesla-1be3ck/gift-arenda/deploy/install.sh | bash
```
Skript avval faqat `nft.gegonet.uz` ga tegishli eski nginx sozlamalari, papka va xizmatlarni o'chiradi
(zaxira: `/root/nft-backup-<sana>/`), boshqa domenlar, Marzban, Xray va gegovpn'ga tegmaydi. So'ng Node 22,
`gift-arenda` systemd xizmati, nginx (8443-port, Cloudflare orqali) va kundalik baza zaxirasini o'rnatadi.
Birinchi marta bot tokeni va admin ID so'raladi. Qayta ishga tushirish — yangilash (baza va sozlamalar saqlanadi).
Manzil: **`https://nft.gegonet.uz`** (portsiz). 443-portni Xray band qilgani uchun nginx 8443 da tinglaydi,
Cloudflare esa mehmonlarni 443 dan 8443 ga o'tkazadi. Cloudflare'da bir marta:
1. DNS → A yozuv `nft` → VPS IP, **Proxied** (to'q sariq bulut).
2. SSL/TLS → Overview → **Full**.
3. Rules → **Origin Rules** → Create rule: *Hostname equals `nft.gegonet.uz`* → *Destination Port → Rewrite to `8443`* → Deploy.

### Qo'shimcha imkoniyatlar
- **Top reyting** — haftalik / oylik / umumiy; ijarachilar, egalar va mashhur e'lonlar; "Top 10 ga kirish uchun yana N so'm".
- **Referal** — `t.me/<bot>?start=ref_<id>` yoki `sayt/?ref=<id>`. Taklif qilgan odamga do'stining har bir
  ijarasidan platforma komissiyasining `REF_PCT`% avtomatik tushadi.
- **Xizmatlar** — Telegram giftlar (katalog) va Telegram Premium 3/6/12 oy, o'ziga yoki do'stiga, balansdan.
  Bot ularni rasmiy `sendGift` / `giftPremiumSubscription` bilan **o'z Stars balansidan** yuboradi
  (foydalanuvchilar to'ldirgan Stars botda yig'iladi). Telegram rad etsa pul darhol qaytadi, adminga xabar boradi.
  Do'stga yuborish uchun do'st avval botga /start yozgan bo'lishi kerak.
- E'lon oynasida narx hisob-kitobi (ijara × kun, garov, jami, balans, yetmaydi) va "Telegram'da ko'rish".

### Sayt (Telegram'siz)
Xuddi shu manzil oddiy brauzerda ham to'liq ishlaydi — Telegram bloklangan joylarda (masalan, Rossiyada) ham.
Kirish: "Telegram orqali kirish" → bot bir martalik kodni tasdiqlaydi → sayt o'zi kiradi (parolsiz).
Havola ochilmasa, botga `/start login_<kod>` yuboriladi. Telefon, planshet va kompyuterga moslashgan,
uz/ru tillari, qorong'i/yorug' mavzu, saralanganlar, ulashish havolalari (`/?item=ID`) va
"Bosh ekranga qo'shish" (PWA) bor.

### Haqiqiy bot
1. @BotFather → `/newbot` → token oling. So'ng Bot Settings → Configure Mini App → URL = serveringiz manzili.
2. BotFather → Bot Settings → **Business Mode** ni yoqing (aks holda bot Business hisobga ulanmaydi).
3. Serverda o'zgaruvchilar:

| O'zgaruvchi | Ma'nosi |
|---|---|
| `BOT_TOKEN` | BotFather tokeni (majburiy) |
| `BASE_URL` | `https://...` — server manzili (Mini App URL) |
| `ADMIN_IDS` | Admin Telegram id'lari, vergul bilan |
| `WEBHOOK_SECRET` | Qo'yilsa webhook, bo'lmasa long polling |
| `COMMISSION_PCT` | Platforma ulushi, standart 10 |
| `REF_PCT` | Referalga beriladigan ulush (platforma komissiyasidan), standart 20 |
| `SERVICE_PCT` | Telegram gift va Premium ustama foizi, standart 10 |
| `SUPPORT_USERNAME` | Yordam uchun Telegram username (bo'lmasa — bot) |
| `RETURN_GRACE_HOURS` | Qaytmasa garov egasiga o'tishigacha soat, standart 24 |
| `DB_FILE` | SQLite fayl yo'li |

```bash
BOT_TOKEN=123:ABC BASE_URL=https://gift.example.uz ADMIN_IDS=11111111 npm start
```
Render: repo ildizidagi `render.yaml` ichida `gift-arenda` xizmati bor (disk bilan — ma'lumotlar saqlanadi).

### Testlar
```bash
npm test
```
Gift berish/qaytarish, qayta urinish, garovni o'tkazish, uzaytirish, qo'lda ijaralar, Stars to'lovi va
initData imzosi tekshiriladi.

## Tuzilish
- `src/service.js` — ijara qoidalari, balans, avtomatik qaytarish (fon ishchisi `tick()` har 20 soniyada)
- `src/bot.js` — /start, to'lovlar, Business ulanishlar, inline tugmalar
- `src/tg.js` — Bot API mijozi va testlar uchun soxta Telegram
- `src/auth.js` — Mini App `initData` imzosini tekshirish
- `src/server.js` — HTTP API, rasm/sticker proksi (token brauzerga chiqmaydi), demo ma'lumotlar
- `web/index.html` — Mini App: animatsiyali ochilish, bozor, ijaralar, top, profil, e'lonlarim, admin

## So'm, daqiqalik ijara va admin panel

- Narx — kunlik (so'm); ijara narxi `kunlik × daqiqa / 1440`, 10 so'mgacha yuqoriga yaxlitlanadi. Eng kam muddat `MIN_MINUTES` (10).
  1 soatdan qisqa ijarada "1 soat qoldi" eslatmasi yuborilmaydi.
- Env: `STAR_RATE`, `MIN_TOPUP` (5 000), `MAX_TOPUP`, `MIN_WITHDRAW` (20 000), `MIN_MINUTES`.
- Admin panel (iOS uslubi) — faqat `ADMIN_IDS`: umumiy ko'rsatkichlar va 14 kunlik grafik, foydalanuvchilar (qidiruv, bloklash,
  balans ±, tarix), ijaralar (holat filtri, qo'lda yakunlash), e'lonlar (yashirish/o'chirish), Telegram xizmat buyurtmalari,
  yechish so'rovlari, hammaga xabar yuborish va **sozlamalar** (komissiya, Stars kursi, ustama, referal, minimumlar — serverni qayta ishga tushirmasdan).

## Alohida admin panel va muammolarni topish

- Admin panel endi alohida sahifa: **https://nft.gegonet.uz/admin** (Telegram orqali kirish, faqat `ADMIN_IDS`). Mijozlar ilovasida admin bo'limi yo'q.
- Sayt qotib qolmasligi uchun Telegram skripti fonda yuklanadi, Google Fonts olib tashlangan: telegram.org yoki VPN bilan muammo bo'lsa ham sayt ochiladi.
- Sayt ochilmasa VPS'da: `curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/claude/gifted-tesla-1be3ck/gift-arenda/deploy/doctor.sh | bash`
  — xizmat, nginx, DNS va Cloudflare qaysi bosqichda uzilayotganini ko'rsatadi.

## Parol bilan admin kirish, Premiumsiz ijarachilar, avatarlar

- `/admin` sahifasida Telegram yoki **parol** bilan kirasiz (`ADMIN_PASSWORD`, birinchi `ADMIN_IDS` nomidan). Kirgach: «Admin panel» yoki «Mijoz ilovasi» tanlanadi.
  Parol GitHub'da saqlanmaydi, faqat serverdagi `/etc/gift-arenda.env` da. O'rnatishda berish:
  `curl -fsSL <install.sh> | ADMIN_PASSWORD='parolingiz' bash`. 5 ta noto'g'ri urinishdan keyin 10 daqiqa bloklanadi.
- Telegram Premium bo'lmagan ijarachi botni Business'ga ulay olmaydi. U **garovli** giftni baribir oladi (egasining boti avtomatik topshiradi),
  muddat tugagach giftni o'zi egasiga yuboradi, egasi «Qaytib oldim»ni bosadi. Qaytarmasa — 24 soatdan keyin garov egasiga o'tadi.
- Foydalanuvchi rasmlari `/avatar?id=` orqali bot orqali olinadi (reyting, profil); rasm bo'lmasa — ism harfi.

## Yopiq bozor: faqat administrator sotadi

Standart rejimda e'lon qo'shish va giftlarni yuklash **faqat `ADMIN_IDS` dagi administratorga** ruxsat etilgan; boshqa foydalanuvchilar faqat ijaraga oladi
("E'lonlarim" bo'limi ularda ko'rinmaydi). Hammaga ochish uchun `OPEN_MARKET=1`. Admin botni o'z Telegram Business hisobiga ulaydi
(giftlar shu hisobdan avtomatik topshiriladi), usernamelar/raqamlarni esa qo'lda qo'shadi.

## Cloudflare Tunnel (eng ishonchli yo'l, port va Origin Rule kerak emas)

Cloudflare Origin Rule/SSL bilan muammo bo'lsa yoki sayt provayderda ochilmasa:
1. Cloudflare → DNS: `nft` **A yozuvini o'chiring** (tunnel o'zi CNAME yaratadi). Boshqa yozuvlarga tegmang.
2. https://one.dash.cloudflare.com → Networks → Tunnels → **Create a tunnel** → Cloudflared → nom: `ijaraga` → ko'rsatilgan buyruqdagi **token**ni (`eyJ...`) nusxalang.
3. VPS'da: `curl -fsSL https://raw.githubusercontent.com/Abdulaziz0196/Abdulaziz/claude/gifted-tesla-1be3ck/gift-arenda/deploy/tunnel.sh | CF_TUNNEL_TOKEN='eyJ...' bash`
4. Tunnel sahifasida **Public Hostname**: Subdomain `nft`, Domain `gegonet.uz`, Type `HTTP`, URL `localhost:3100` → Save.
5. `https://nft.gegonet.uz/healthz` → `{"ok":true}`. BotFather'dagi URL o'zgarmaydi.

Skript Xray/nginx'ga tegmaydi; serverda boshqa cloudflared bo'lsa, uni o'zgartirmaydi.
