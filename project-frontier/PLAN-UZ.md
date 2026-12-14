# PROJECT FRONTIER — Holat tahlili va ish rejasi

Sana: 2026-12-14. Holat: **reja**. Hali hech qanday o'yin kodi yozilmagan va hech narsa sinovdan o'tmagan.

---

## 1. Repository tekshiruvi natijasi

`Abdulaziz0196/Abdulaziz` repository'si va uning barcha branchlari tekshirildi (`main` va 24 ta `claude/*` branch).

| Nima topildi | PROJECT FRONTIER'ga aloqasi |
|---|---|
| hunter-hosting, hunter-platform (PHP hosting platformasi) | Yo'q |
| gegovpn, gegovpn-app, gegovpn-php (VPN bot/ilova) | Yo'q |
| mypay, bank-app (to'lov ilovasi) | Yo'q |
| lite-launcher (Android launcher, Java) | Yo'q |
| ios-app (SwiftUI) + `.github/workflows/build-ipa.yml` | Yo'q, lekin GitHub Actions macOS runner'da IPA yig'ish tajribasi bor |
| server/ (Qobiq terminal bridge, VPS'da ishlaydi) | Bilvosita: VPS'da allaqachon xizmatlar ishlayotgan bo'lishi mumkin, RAM hisobga olinadi |
| city3d.html (brauzerdagi 3D shahar demo) | Yo'q (veb demo, Unreal emas) |

**Unreal Engine fayllari (`.uproject`, `.uasset`, `.umap`, C++ `Source/`) — birorta ham yo'q.**

Xulosa: PROJECT FRONTIER noldan boshlanadi. Hech narsa "tayyor" emas.

## 2. Nima tayyor, nima tayyor emas

| Qism | Holat |
|---|---|
| Loyiha g'oyasi va qarorlar (4v4 Arena, botlar, Classic keyinroq) | Tayyor (sizning master kontekstingiz) |
| Unreal loyiha fayli | Yo'q |
| Personaj, xarita, qurol, animatsiya | Yo'q |
| C++ gameplay kodi | Yo'q |
| Touch boshqaruv | Yo'q |
| Bot (AI) | Yo'q |
| Dedicated server build | Yo'q |
| Backend / lobby / matchmaking | Yo'q |
| Unreal Editor ishlaydigan kompyuter (GPU) | Yo'q |
| iOS build uchun Mac | Yo'q |
| Apple Developer akkaunt | Noma'lum (sizdan so'raladi) |
| VPS | Bor (Ubuntu 24.04, 2 vCPU, 4 GB RAM, 30 GB) — hozir unda nima ishlayotgani noma'lum |

## 3. Muhim texnik haqiqatlar (oldindan bilish kerak)

1. **Unreal Editor telefonda ishlamaydi.** Unga GPU'li Windows (yoki Linux) kompyuter kerak. Laptop yo'q, demak — bulutdagi kompyuter (cloud workstation).
2. **iOS build faqat Mac'da yig'iladi** (Xcode faqat macOS'da). Windows workstation Android build qila oladi, lekin iOS uchun baribir Mac kerak bo'ladi.
3. **iPhone'ga o'rnatish uchun amalda Apple Developer Program kerak** (yiliga 99 $). Sababi: bulutdagi Mac'ga iPhone'ni kabel bilan ulab bo'lmaydi, eng qulay yo'l — TestFlight.
4. **Android'da test bepul**: APK faylni telefonga yuklab o'rnatish mumkin. Shuning uchun dastlabki bosqichlarni Android'da tekshiramiz, iPhone'ni esa o'yin biroz shakllangandan keyin qo'shamiz.
5. **Mobil telefonda UE5'ning Lumen va Nanite texnologiyalari ishlatilmaydi** (ular PC/konsol uchun). Mobil realizm boshqacha olinadi: oldindan "pishirilgan" yorug'lik (baked lighting), sifatli teksturalar, LOD (uzoqdagi obyektlarni soddalashtirish), mobil forward renderer.
6. **Telefon orqali Editor bilan ishlash juda noqulay.** Bluetooth klaviatura + sichqoncha (yoki HDMI orqali televizor/monitor) bo'lsa, ish ancha osonlashadi.
7. Men (Claude) C++ kodni yoza olaman, lekin uni **kompilyatsiya qilish va o'yinda sinash workstation'da bo'ladi**. Kompilyatsiya qilinmagan kod "tayyor" deb hisoblanmaydi.

## 4. Eng tejamkor cloud workstation ish jarayoni

### Tavsiya etilgan yo'l (bosqichma-bosqich xarajat)

| Bosqich | Nima uchun | Variant | Taxminiy narx |
|---|---|---|---|
| A. Kod va reja | Arxitektura, C++ kod yozish | Shu Claude Code sessiyasi + GitHub | 0 |
| B. Editor + Android build | Loyiha yaratish, kompilyatsiya, sinash, APK | Google Cloud: Windows VM + NVIDIA T4 GPU | Yangi akkauntga 300 $ sinov krediti (90 kun). Kredit tugaguncha amalda bepul |
| B (zaxira) | Agar Google Cloud GPU bermasa | AWS g4dn.xlarge (T4) yoki Shadow PC (oylik obuna) | AWS: soatiga taxminan 0.5–0.8 $; Shadow: oyiga taxminan 30–45 € |
| C. iOS build | iPhone 11 Pro'ga build | Ijaraga Mac (masalan, Scaleway Mac mini — minimal ijara 24 soat) + Apple Developer Program | Mac: kuniga taxminan 3–6 €; Apple: yiliga 99 $ |

Narxlar taxminiy. Har biri to'lovdan oldin rasmiy saytda tekshiriladi va **siz tasdiqlamaguningizcha hech narsa sotib olinmaydi**.

### Google Cloud bilan ishlash tartibi (B bosqich)

1. Google Cloud akkaunt ochish (karta tasdiqlash uchun so'raladi, 300 $ kredit beriladi).
2. GPU ishlatish uchun akkauntni "paid" holatga o'tkazish kerak (kredit baribir ishlaydi) va GPU kvotasini so'rash (odatda 1 ta T4).
3. **Byudjet ogohlantirishi** qo'yish (masalan 50 $, 100 $, 250 $) — pul kutilmaganda yechilmasligi uchun.
4. VM: Windows Server, 8 vCPU, 32 GB RAM, 1× T4, 250 GB SSD. Arzonlashtirish uchun "Spot" rejimi (ammo u o'chib qolishi mumkin).
5. O'rnatiladi: Epic Games Launcher → Unreal Engine 5 (bitta barqaror versiya, keyin o'zgartirmaymiz) + Android target, Visual Studio 2022 (C++), Android Studio/SDK/NDK (UE versiyasi talab qilgan versiyalar), Git + Git LFS.
6. Ulanish: iPhone yoki Android'dan "Windows App" (RDP) yoki Moonlight/Parsec orqali.
7. **Ishlamagan paytda VM albatta to'xtatiladi** (Stop). To'xtagan VM uchun faqat disk haqi olinadi (250 GB uchun oyiga bir necha o'n dollar atrofida — kreditdan yechiladi).

### Kod va fayllarni saqlash

- Unreal loyiha uchun **alohida private repository** tavsiya qilinadi (masalan `project-frontier`). Hozirgi `Abdulaziz` repository'si boshqa loyihalar bilan to'la, Unreal fayllari esa juda katta.
- Katta fayllar (`.uasset`, `.umap`) Git LFS orqali. GitHub LFS bepul limiti cheklangan — o'sishini kuzatamiz.
- Maxfiy kalitlar, parollar, Apple sertifikatlari **hech qachon** repository'ga qo'yilmaydi.

## 5. VPS'da nimalarni joylashtirish mumkin

VPS: 2 vCPU, 4 GB RAM, 30 GB NVMe.

| Xizmat | VPS'ga mosmi? | Izoh |
|---|---|---|
| Backend API (o'yinchi profili, mehmon login, sozlamalar) | Ha | Node.js yoki Go, kam resurs |
| PostgreSQL (kichik) | Ha | Akkauntlar, statistika |
| Redis | Ha | Matchmaking navbati, sessiyalar |
| Lobby + matchmaking (WebSocket) | Ha | 8 slot to'lmasa botlar bilan to'ldirish qarori shu yerda |
| "Versiya / menyu holati" API | Ha | Masalan: Classic = "Ishlab chiqilmoqda", minimal client versiyasi |
| HTTPS (Caddy) | Ha | Bepul sertifikat |
| Crash/log yig'ish (kichik) | Ha | Hajmi cheklangan holda |
| UE5 Linux dedicated server — 1 ta 4v4 test o'yini | Ehtimol ha, **o'lchab ko'ramiz** | 8 o'yinchi + botlar uchun taxminan 1 CPU yadro va 0.5–1.5 GB RAM. Real o'lchovsiz va'da berilmaydi |
| Bir vaqtda ko'p 4v4 o'yin yoki 50 kishilik Classic | Yo'q | Keyin alohida game server'lar kerak bo'ladi |
| Unreal Editor, build, shader kompilyatsiya | Yo'q | GPU va katta disk kerak |
| Perforce / katta asset ombori | Yo'q | 30 GB disk yetmaydi |

Avval VPS'da hozir nima ishlayotganini bilishimiz kerak (GegoVPN bot, terminal bridge va boshqalar RAM egallagan bo'lishi mumkin).

## 6. iPhone 11 Pro uchun birinchi test build qanday olinadi

iPhone 11 Pro: A13 chip, 4 GB RAM. UE5 mobil uchun yaxshi, lekin "Ultra" grafika real testsiz va'da qilinmaydi.

Ketma-ketlik:
1. Apple Developer Program'ga a'zo bo'lish (99 $/yil) — **siz tasdiqlaganingizdan keyin**.
2. App Store Connect'da ilova yozuvi yaratish (Bundle ID, masalan `com.<sizning-nomingiz>.frontier`).
3. Bulutdagi Mac'ni qisqa muddatga (24 soat) ijaraga olish.
4. Mac'ga Xcode + o'sha UE5 versiyasi o'rnatiladi, loyiha GitHub'dan yuklab olinadi.
5. UE5'da iOS uchun "Shipping/Development" paket yig'iladi va imzolanadi.
6. Xcode/Transporter orqali App Store Connect'ga yuklanadi.
7. iPhone'da **TestFlight** ilovasi orqali o'rnatiladi (ichki testerlar uchun Apple review kerak emas).
8. iPhone'da tekshiramiz: FPS, qizish, RAM, boshqaruv.

Tejash: Mac faqat build kunlari ijaraga olinadi. Dastlabki 1–7 qadamlar Android'da sinaladi.

## 7. Arxitektura (qisqa)

- **Client**: UE5, C++ asos + Blueprint (sozlash va UI). Android va iOS.
- **Server**: UE5 Linux **dedicated authoritative server**. Harakat, o'q, zarar, o'lim — faqat server qaror qiladi. Client faqat input yuboradi va natijani ko'rsatadi.
- **Harakat**: CharacterMovementComponent (o'rnatilgan client prediction bilan).
- **O'q otish**: client "otdim" deb yuboradi → server nurni (trace) tekshiradi → zarar beradi. Keyinroq ping uchun "lag compensation".
- **Botlar**: server'da ishlaydigan AIController + Behavior Tree/StateTree + NavMesh. Bot oddiy o'yinchi bilan bir xil Character'ni ishlatadi — shuning uchun "odamga o'xshash" harakat qiladi.
- **Backend (VPS)**: lobby, matchmaking, profil. O'yin ichidagi mantiq unda emas.
- **Grafika sozlamalari**: UE Scalability + Device Profiles → Low / Medium / High / Ultra. iPhone 11 Pro uchun boshlang'ich — Medium, 30/60 FPS chegarasi, qizish holatiga qarab avtomatik pasaytirish.
- **Asos shablon**: Third Person C++ shabloni (toza va tushunarli). Epic'ning Lyra namunasi faqat o'rganish uchun ma'lumotnoma.
- **Vaqtinchalik assetlar**: Epic Manny/Quinn manekeni va bepul Fab assetlari (litsenziyasi tekshiriladi). Original personaj va qurol keyin almashtiriladi. PUBG materiallari ishlatilmaydi.

## 8. Birinchi playable milestone — bosqichma-bosqich reja

Har bosqich: men kod/yo'riqnoma beraman → workstation'da kompilyatsiya → sinov → siz tasdiqlaysiz → keyingi bosqich.

| # | Bosqich | Natija | Qanday tekshiriladi |
|---|---|---|---|
| 0 | Muhit tayyorlash | Private repo, workstation, UE5 o'rnatilgan, bo'sh C++ loyiha kompilyatsiya bo'ladi | Editor ochiladi, bo'sh xarita Play'da ishlaydi; bo'sh APK Android telefonda ochiladi |
| 1 | Bitta personaj (vaqtinchalik manekin) | Xaritada personaj paydo bo'ladi | Editor Play + Android'da ko'rinadi |
| 2 | Kichik test xaritasi | ~100×100 m maydon, to'siqlar, 2 ta spawn zona (A va B jamoa) | Android'da FPS o'lchanadi |
| 3 | TPS kamera | Yelka ortidan kamera, devorga kirmaydi | Qo'lda sinov |
| 4 | Yurish, yugurish, sakrash | Animatsiyalar bilan | Qo'lda sinov |
| 5 | Bitta avtomatik qurol | Qo'lda ko'rinadi, o'q-dorilar, qayta o'qlash | Qo'lda sinov |
| 6 | Nishonga olish va o'q uzish | Nishon (ADS), zarar, o'lim, qayta tug'ilish | Nishonga o'q tegishi va HP kamayishi |
| 7 | Mobil touch boshqaruv | Chap joystik, o'ng tomonda kamera surish, otish/sakrash/nishon tugmalari | Android telefonda o'ynab ko'riladi |
| 8 | Oddiy bot | Yuradi, o'yinchini ko'radi, otadi, o'ladi | 1 o'yinchi vs 1 bot |
| 9 | 4v4 multiplayer | Dedicated server, 8 slot, bo'sh joylarni bot to'ldiradi | 2 ta haqiqiy telefon + 6 bot, server VPS'da yoki workstation'da |

Eslatma: 1–8 bosqichlarni boshidan **"server-authoritative" uslubda** yozamiz (lokal sinovda ham "listen server" orqali). Shunda 9-bosqichda hammasini qayta yozishga to'g'ri kelmaydi.

Keyin (milestone'dan keyin): iPhone 11 Pro'da TestFlight build, grafik sozlamalar, VPS'da lobby/matchmaking, Classic menyu yozuvi "Ishlab chiqilmoqda".

## 9. Hozirgi navbatdagi vazifa (siz bajarasiz)

**Bosqich 0, 1-qism — ma'lumot yig'ish. Hech narsa sotib olinmaydi.**

1. VPS'da quyidagi buyruqlarni ishga tushirib, natijasini yuboring (parol va kalitlarni yubormang):
   ```bash
   lsb_release -a; nproc; free -h; df -h /
   systemctl list-units --type=service --state=running --no-pager | head -40
   docker ps 2>/dev/null
   ss -tulpn | head -30
   curl -s ipinfo.io/country
   ```
2. Quyidagilarga javob bering:
   - Bluetooth klaviatura va sichqoncha (yoki HDMI orqali ulanadigan TV/monitor) bormi?
   - Apple Developer Program a'zoligi bormi?
   - Bank kartangiz Google Cloud'da ro'yxatdan o'tish uchun ishlaydimi (300 $ kredit uchun karta tasdiqlanadi)?
   - O'yinchilar asosan qaysi davlatdan bo'ladi (server joylashuvi va ping uchun)?
3. Ruxsat bering: men GitHub'da `project-frontier` nomli **private** repository yaratib, unga bo'sh UE5 C++ loyiha tuzilmasini va ushbu rejani joylashtiraymi?
