# Domenni ulash

Bu hujjat ikki holatni qamrab oladi: (1) **sizning platformangiz domeni** (masalan `hunter.uz`) ni Sysdc hostingiga ulash;
(2) **mijozlar domenlari** ni sotilgan hostingga ulash.

## 1. Platforma domenini ulash
1. Domen registratorida (domenni sotib olgan joy) DNS yozuvlarini oching.
2. Variant A — hosting NS lari: registratorda Nameserver larni Sysdc bergan NS larga almashtiring (Sysdc xabarida ko'rsatilgan, masalan `ns1.…`, `ns2.…`). 24 soatgacha tarqaladi.
3. Variant B — faqat A yozuv: `@` va `www` uchun **A** yozuv = hosting IP manzili.
4. Hosting panelida domenni "Addon/Parked domain" sifatida qo'shing, **SSL (Let's Encrypt)** ni yoqing, HTTPS ga yo'naltirishni yoqing.
5. `config/config.php` dagi `app_url` ni `https://hunter.uz` ga to'g'rilang (o'rnatishda to'g'ri kiritilgan bo'lsa, o'zgartirish shart emas).
6. Tekshiruv: `https://hunter.uz/install` → bosh sahifaga qaytarsa, o'rnatish yopiq (to'g'ri).

## 2. Mijoz domeni → sotilgan hosting
Mijoz kabinetidagi "Xizmatlarim → xizmat" sahifasida server **NS** lari (agar server tugunida ko'rsatilgan bo'lsa) va **IP** ko'rinadi.
Mijozga ikki yo'l: registratorda NS larni shu NS larga almashtirish **yoki** A yozuvni xizmat IP siga yo'naltirish.
Domen biz orqali ro'yxatdan o'tkazilgan bo'lsa — kabinetdagi "Domenlarim → Nameserverlar" orqali o'zgartiradi
(registrator API ulangan bo'lsa avtomatik, aks holda administrator vazifalar navbatida qo'lda bajaradi).

## 3. Domen sotuvi (registrator)
- Admin → Domen zonalari: har bir zona uchun narx va registrator (`Manual` yoki `Namecheap API`).
- `.uz` domenlarini API orqali ro'yxatdan o'tkazish uchun `.uz` akkreditatsiyali registrator va uning API si kerak; hozircha `Manual`
  rejimi ishlaydi: buyurtma "Vazifalar navbati"ga tushadi, siz registrator kabinetida domenni olasiz va "Bajarildi" ni bosasiz.
- Mavjudlik tekshiruvi WHOIS orqali **dastlabki**; yakuniy tasdiq registrator tomonidan buyurtma vaqtida bo'ladi.
