# Integratsiyalar holati va kerakli ma'lumotlar

Barcha integratsiyalar real API hujjatlariga muvofiq yozilgan, lekin **jonli serverga qarshi sinab ko'rilmagan** (menda kalitlar yo'q).
Kalitlar kiritilmaguncha ular "kutilmoqda" holatida turadi: buyurtma yo'qolmaydi, "Vazifalar navbati"da `API kalitlari kutilmoqda` bo'lib turadi
va kalitlar kiritilgach "Qayta urinish" bilan bajariladi.

| Integratsiya | Fayl | Kerakli ma'lumot | Holat | Sinov usuli |
|---|---|---|---|---|
| ISPmanager 5/6 | `app/Integrations/Panels/IspManagerDriver.php` | host, port (1500), admin login/parol | Kalit kutilmoqda · mock API bilan test qilingan | Admin → Serverlar → Ulanishni tekshirish |
| cPanel / WHM | `…/CpanelDriver.php` | host, WHM user (root/reseller), **API token** | Kalit kutilmoqda | shu |
| Plesk | `…/PleskDriver.php` | host, **Secret key** (X-API-Key) | Kalit kutilmoqda | shu |
| Proxmox VE (VPS) | `app/Integrations/Vps/ProxmoxDriver.php` | host, `user@realm!tokenid`, token secret, `extra` JSON (pve_node, templates) | Kalit kutilmoqda | shu |
| Namecheap registrar | `…/Registrars/NamecheapRegistrar.php` | ApiUser, ApiKey, UserName, whitelisted IP | Kalit kutilmoqda | Sandbox rejimi (Sozlamalar → Registrator) |
| Click | `…/Payments/ClickGateway.php` | service_id, merchant_id, SECRET_KEY | Protokol testlari o'tgan · merchant akkaunt kerak | Click test muhiti |
| Payme | `…/Payments/PaymeGateway.php` | merchant ID, KEY | Protokol testlari o'tgan · merchant akkaunt kerak | Payme sandbox (test rejimi) |
| Uzcard/Humo | qo'lda | karta raqami | Ishlaydi (admin tasdiqlaydi) | — |
| USDT | qo'lda | hamyon, kurs | Ishlaydi (admin TxID ni tekshirib tasdiqlaydi) | — |
| SMTP | `app/Core/Mailer.php` | host, port, login, parol | Sozlash kerak | Sozlamalar → "Sinov xati" |

## Eslatmalar
- **Plesk** `suspend/unsuspend` buyruqlari (`customer --update -status`) va **ISPmanager** `webdomain.edit` parametrlari panel versiyasiga qarab farq qilishi mumkin — birinchi jonli sinovda tekshiring.
- **Proxmox**: shablon (template) VM lar oldindan tayyorlangan bo'lishi kerak; IP manzil DHCP dan keladi — hozircha admin xizmat sahifasida qo'lda kiritadi.
- **.uz domenlari**: umumiy registrator API yo'q; `Manual` rejim. Boshqa registrator qo'shish: `RegistrarDriver` interfeysini amalga oshirib, `RegistrarFactory` ga qo'shing.
- **Dedicated server, SSL, Business Email**: qo'lda bajariladi (vazifa navbati orqali). Avtomatlashtirish uchun mos API (masalan SSL reseller) kerak.
- **Payme**: to'lov amalga oshirilgach (xizmat berilgach) Payme orqali bekor qilish `-31007` bilan rad etiladi — qaytarish qo'lda kelishiladi.
