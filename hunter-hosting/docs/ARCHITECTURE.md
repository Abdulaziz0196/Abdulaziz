# Arxitektura

- **Front controller**: `public/index.php` → `Router` (`app/routes.php`) → Controller → View (`app/Views`, PHP shablonlar, layout: public / account / admin / install / email).
- **Core**: `Config`, `DB` (PDO), `Session`, `Csrf`, `Auth`, `I18n`, `Crypto`, `Setting` (DB sozlamalar, shifrlanadigan), `Mailer` (SMTP/mail()), `Http` (cURL), `RateLimit`, `Audit`, `Totp`.
- **Services**: `Pricing` (davr chegirmalari, promo), `Billing` (buyurtma → hisob-faktura → to'lov → bajarish, idempotent), `Provisioner` (vazifalar navbati), `DomainService`, `Installer`.
- **Integrations**: `ServerDriver` interfeysi (ISPmanager, cPanel, Plesk, Proxmox, Manual), `RegistrarDriver` (Manual, Namecheap), `ClickGateway`, `PaymeGateway`.
- **Oqim**: mijoz buyurtma beradi → `orders/order_items/invoices` → to'lov (`Billing::markPaid`, tranzaksiyada qulflanadi) → `services`/`domains` + `tasks` →
  `Provisioner::run` → driver. Kalit yo'q → task `awaiting_credentials`; qo'lda → `manual`; xato → `failed` (cron 5 martagacha qayta urinadi).
- **Cron**: yangilash hisoblari (avto-to'lov balansdan), to'xtatish/o'chirish, domen muddati, vazifalar, tozalash.
- **Ma'lumotlar bazasi**: `database/schema.sql` (InnoDB, utf8mb4): users, plans, tlds, promo_codes, server_nodes, orders, order_items, invoices, payments, payme_transactions, services, domains, tasks, tickets, ticket_messages, settings, rate_limits, audit_logs, password_resets.
- **Yangi mahsulot turi/registrator/panel qo'shish**: yangi driver klassi yozing → `DriverFactory`/`RegistrarFactory` ga qo'shing.
