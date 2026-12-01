# Xavfsizlik

**Amalga oshirilgan:**
- Parollar bcrypt (`password_hash`) bilan; parol siyosati (8+ belgi, harf+raqam; admin 10+).
- Har bir POST so'rov CSRF tokeni bilan; faqat imzo/Basic-auth bilan himoyalangan to'lov webhooklari istisno.
- Barcha SQL — tayyorlangan so'rovlar (PDO, `EMULATE_PREPARES=false`). Chiqish `htmlspecialchars` bilan.
- Sessiya: `HttpOnly`, `SameSite=Lax`, HTTPS da `Secure`, kirishda ID almashtiriladi, 2 soat harakatsizlikdan so'ng tugaydi, o'z `storage/sessions` papkasi.
- Brute-force himoyasi: login (IP+email), 2FA, parolni tiklash, ro'yxatdan o'tish, domen tekshiruvi, promokod uchun limitlar.
- TOTP 2FA (Google Authenticator mos). Admin uchun yoqish tavsiya etiladi.
- Maxfiy kalitlar (server parollari, API tokenlar, to'lov kalitlari, EPP kodlari, xizmat parollari) bazada **AES-256-GCM** bilan shifrlangan; kalit `config/config.php` da. Admin sahifalari ularni qayta ko'rsatmaydi.
- Rollar: customer / staff (ko'rish + support) / admin (to'liq). Boshqa mijoz ma'lumotiga kirish (IDOR) testlar bilan tekshirilgan.
- Sarlavhalar: CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS (HTTPS da).
- Audit jurnali (kirish, to'lov, admin amallari). `.htaccess` `app/`, `config/`, `storage/` va boshqalarni yopadi; `/install` o'rnatishdan so'ng yopiladi.
- Foydalanuvchi mavjudligini bilib olishga qarshi: parolni tiklash javobi bir xil.

**Sizdan talab etiladi:** HTTPS, admin 2FA, `config/config.php` zaxirasi va maxfiyligi, PHP va hosting yangilanishlari, baza zaxira nusxalari,
mijoz to'lov tizimlari kalitlarini faqat admin panel orqali kiritish (chat/e-mailga yubormang).

**Ma'lum cheklovlar:** CSP da `style-src 'unsafe-inline'` bor (inline stil atributlari uchun); e-mail tasdiqlash majburiy emas (ro'yxatdan o'tish to'sib qo'yilmasligi uchun);
parol tiklagandan so'ng boshqa sessiyalar avtomatik tugatilmaydi.
