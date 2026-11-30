# Hunter Platform

Hunter is a premium dark/neon-purple, mobile-first platform with two business areas in one account and one balance:

1. **Hunter Nakrutka / SMM**: social media promotion (Instagram, TikTok, YouTube, Telegram and others) with automatic provider API integration.
2. **Hunter Hosting**: PHP shared hosting, VPS/VDS and domain registration, with subscriptions, renewals and provisioning hooks.

It is plain PHP 8.1+ and MySQL with no build step. It runs on ordinary shared hosting (Sysdc, cPanel) without Node.js or Composer.

---

## Contents

- [Features](#features)
- [Technical decisions](#technical-decisions)
- [Project structure](#project-structure)
- [Requirements](#requirements)
- [Local installation](#local-installation)
- [Sysdc / cPanel deployment](#sysdc--cpanel-deployment)
- [Admin login setup](#admin-login-setup)
- [Cron jobs](#cron-jobs)
- [Integrations that need credentials](#integrations-that-need-credentials)
- [Payment gateway setup](#payment-gateway-setup)
- [SMM provider setup](#smm-provider-setup)
- [Hosting provisioning and domains](#hosting-provisioning-and-domains)
- [Security](#security)
- [Multilingual support](#multilingual-support)
- [Testing](#testing)
- [GitHub setup (`hunter-platform` repository)](#github-setup-hunter-platform-repository)
- [Extending](#extending)

---

## Features

**Public website.** Home, Nakrutka, SMM catalogue (with search, platform filter and favorites), Hosting, VPS, VDS, Domains (live WHOIS search and transfer), Pricing, About, Contact (honeypot and rate limit), FAQ, Login, Registration, Password reset, Privacy and Terms.

**User dashboard.** Balance, quick actions, statistics, recent orders and expiry warnings. It also includes:

- New order form with live price calculation, discount and coupon quote, and link validation per platform.
- Order history with filters, order detail and refund requests.
- Favorites.
- Wallet (deposit by Click, Payme, Uzcard/Humo transfer or USDT TRC20), deposit history, transactions ledger and printable receipts.
- My services: hosting, VPS and domains, with renewal, auto-renew and nameserver management.
- Support tickets with attachments, and notifications (personal and broadcast).
- Profile, language, password change, and active sessions with remote sign-out.

**SMM system.** Categories, services (multilingual name and description), price per 1000, min/max, refill flag, average time, provider mapping, coupons, discount rules and personal discounts. Automatic dispatch to the provider and status sync by cron. Partial orders get proportional refunds; cancellations and provider rejections get full refunds. There is a refund request workflow.

**Payments.** An extensible gateway architecture with a real Click SHOP-API (prepare/complete with MD5 signature) and the Payme Merchant API (full JSON-RPC: Check, Create, Perform, Cancel, CheckTransaction, GetStatement). Uzcard/Humo uses a card transfer with receipt upload and staff verification. USDT TRC20 uses a TX hash verified on-chain via TronGrid. Every payment has a unique UUID, and duplicate protection works on three levels: row locks, `UNIQUE(gateway, gateway_transaction_id)` and `UNIQUE(deposits.payment_id)`. Each gateway can be toggled from the admin panel.

**Hosting store.** Shared, VPS and VDS plans: disk, bandwidth, RAM, CPU, PHP versions, MySQL, sites, mail and SSL, with 1, 3, 6 and 12-month pricing. Subscriptions, expiry notices at 14/7/3/1 days, auto-renew, expiration and suspension. Provisioning drivers are **WHM/cPanel API** and **Manual**. Domains have registration, transfer (EPP), renewal and nameservers, plus a registrar driver interface.

**Admin panel** (separate login, mobile-first, RBAC). Dashboard with KPIs and a 14-day revenue/orders chart, plus "needs attention" chips. Sections:

- Users: profile, balance adjust, block, personal discount, sign-out.
- Orders: status, resend, sync, refund.
- Refunds, SMM services, categories, and API providers (balance check and service import with markup).
- Hosting accounts (provision, activate, suspend, terminate, refund), plans and servers.
- Domains and domain zones (TLD pricing).
- Payments (verify/approve/reject, callbacks log) and transactions.
- Promo codes, discounts, support tickets, contact messages and notifications (broadcast or single user, optionally by e-mail).
- Languages (override any text in UZ, RU or EN), website settings (general, payments, SMTP), admin accounts, roles (permission checkboxes) and activity logs.

**UI.** Mobile-first design with a fixed bottom navigation, slide-out drawer, toasts, custom confirmation dialogs, loading states on every form (with double-submit protection), skeleton loaders, empty states and error pages (403, 404, 419, 429, 500, 503). Tables become cards on phones. It respects `prefers-reduced-motion`. There is no horizontal overflow on iPhone or desktop; this is verified automatically.

## Technical decisions

| Decision | Reason |
|---|---|
| **Custom lightweight MVC with a PSR-4 autoloader, no Composer** | Upload-and-run on shared hosting; no SSH or Composer required. |
| **Hand-written CSS design system instead of Tailwind** | Tailwind needs a Node build step; the requirement was no Node on the server and a reliable deploy. `public/assets/css/app.css` uses CSS variables (design tokens) and is easy to theme. |
| **Vanilla JS** (`public/assets/js/app.js`) | No framework or bundler; around 15 KB. |
| **PDO with real prepared statements** (`ATTR_EMULATE_PREPARES=false`) | SQL injection protection everywhere. Identifiers in the insert/update helpers are whitelisted by regex. |
| **Money as `DECIMAL(15,2)`; all balance changes through `Wallet`** | Every change locks the user row (`SELECT … FOR UPDATE`) and writes an immutable ledger row in `transactions` with `balance_before` and `balance_after`. |
| **Multilingual DB content as JSON text** `{"uz","ru","en"}` | Works on MySQL 5.7 and MariaDB; the admin edits three inputs per field. |
| **Secrets encrypted at rest** (libsodium secretbox with `APP_KEY`) | Provider API keys, WHM tokens, the Payme/Click keys, the SMTP password and EPP codes are never stored in plain text. |
| **Generic config-driven admin CRUD** (`app/Controllers/Admin/Resources.php`) | Ten resources share one tested engine; complex areas have dedicated controllers. |
| **Honest states** | Orders, payments and services become "success" only when the provider, gateway or server confirms, or when staff explicitly confirm with a checkbox. Ambiguous provider responses go to `awaiting_provider` and are never auto-marked as succeeded or refunded. |

## Project structure

```
hunter-platform/
├── public/                 ← web root (document root)
│   ├── index.php           front controller
│   ├── install.php         web installer entry (auto-locks after install)
│   ├── .htaccess           rewrites + Authorization header passthrough
│   └── assets/{css,js,img}
├── app/
│   ├── bootstrap.php, App.php, routes.php, helpers.php, Cron.php
│   ├── Core/               DB, Router, Request, Session, Csrf, Auth, AdminAuth (RBAC),
│   │                       RateLimiter, Validator, Lang, Settings, Crypto, Mailer (SMTP),
│   │                       Upload, Http, View, ActivityLog, ErrorHandler, Env, Config
│   ├── Middleware ↔ Core/Middleware.php (auth, guest, admin, perm:x, nocsrf)
│   ├── Controllers/        public, User/, Admin/ (incl. generic CrudController + Resources)
│   ├── Services/           Wallet, Pricing, Notifier, SubscriptionService,
│   │   ├── Smm/            ProviderInterface, SmmV2Provider, ProviderFactory, OrderService, LinkValidator
│   │   ├── Payment/        GatewayInterface, PaymentService, Click, Payme, ManualCard, Usdt
│   │   ├── Hosting/        ProvisionerInterface, WhmProvisioner, ManualProvisioner, HostingService
│   │   └── Domain/         RegistrarInterface, ManualRegistrar, WhoisChecker, DomainService
│   └── Views/              layouts, partials, public, auth, user, admin, emails, errors
├── config/                 app.php, database.php (read from .env)
├── database/               schema.sql (complete schema, FKs, indexes), seed.sql (starter data)
├── languages/              uz.php, ru.php, en.php (948 keys each)
├── install/                Installer.php + installer translations
├── cron/cron.php           CLI cron entry
├── storage/                logs, cache, sessions, uploads (private, not web-accessible)
├── tests/                  e2e.php, run.sh, check_translations.php, mock_provider.php, dev_router.php
└── .env.example
```

Credentials (`.env`), application code and uploads all live **outside** `public/`. Every non-public directory also has a `Require all denied` `.htaccess` as a second line of defence.

**Database tables:** `users, admins, roles, user_sessions, password_resets, rate_limits, categories, providers, services, favorites, orders, refunds, transactions, payments, deposits, payment_callbacks, servers, hosting_plans, subscriptions, hosting_accounts, domain_tlds, domains, coupons, coupon_uses, discount_rules, support_tickets, ticket_messages, notifications, notification_reads, contact_messages, settings, translations, activity_logs`.

## Requirements

- PHP **8.1+** with: `pdo_mysql, mbstring, openssl, sodium, curl, json, fileinfo, session` (plus `gd`, recommended).
- MySQL **5.7+** or MariaDB **10.3+**.
- Apache with `mod_rewrite` (standard on cPanel/Sysdc). For nginx, see the note below.

The installer checks all of these.

## Local installation

```bash
git clone <your repo> hunter-platform && cd hunter-platform
mysql -uroot -e "CREATE DATABASE hunter CHARACTER SET utf8mb4; CREATE USER 'hunter'@'localhost' IDENTIFIED BY 'secret'; GRANT ALL ON hunter.* TO 'hunter'@'localhost';"
php -S 127.0.0.1:8080 -t public tests/dev_router.php
# open http://127.0.0.1:8080/install.php and follow the 3 steps
```

The installer:

1. Checks the PHP version, extensions and writable folders.
2. Accepts MySQL details and **tests the connection**, refusing a database that already contains Hunter.
3. Creates all tables and the starter data.
4. Creates the first **Super Admin**, with a strong password required.
5. Writes `.env` (chmod 600) with a random `APP_KEY` and `CRON_TOKEN`.
6. Creates `storage/installed.lock`, after which the installer returns **403**.

## Sysdc / cPanel deployment

**Option A (recommended): the document root points to `public/`.**

1. Upload the whole `hunter-platform` folder, for example to `/home/USER/hunter-platform`.
2. In cPanel → *Domains*, set the domain's **Document Root** to `/home/USER/hunter-platform/public`.

**Option B: the host forces `public_html`.**

1. Upload the project to `/home/USER/hunter-platform` (a sibling of `public_html`, not inside it).
2. Copy the **contents** of `hunter-platform/public/` into `public_html/`, including the `.htaccess` file.
3. `public_html/index.php` detects `../hunter-platform/app/bootstrap.php` automatically.

**Then:**

1. cPanel → *MySQL Databases*: create a database and user, and grant ALL privileges.
2. cPanel → *Select PHP Version*: choose PHP **8.1–8.3** and enable `pdo_mysql, mbstring, openssl, sodium, curl, fileinfo`.
3. Make `storage/` (and its subfolders) writable, usually 755 or 775. The project root must be writable once so `.env` can be created.
4. Enable SSL (cPanel → *SSL/TLS Status* → AutoSSL / Let's Encrypt).
5. Open `https://your-domain/install.php` and complete the installer, using the **https** URL.
6. Delete `public/install.php` (or `public_html/install.php`). It is already locked, but removing it is extra safety.
7. Add the [cron job](#cron-jobs).
8. In the admin panel go to **Settings**: set the support contacts, then configure and enable the payment methods.

**Updating:** upload the new files over the old ones but **keep** `.env` and `storage/`. For future schema changes, run the new SQL from `database/` in phpMyAdmin.

**nginx (if used):** `root /path/hunter-platform/public; location / { try_files $uri /index.php?$query_string; }`. Deny access to everything outside `public/` and pass `HTTP_AUTHORIZATION` to PHP.

**No mod_rewrite?** Set `URL_MODE=query` in `.env`; URLs then use `index.php?_route=/path`.

## Admin login setup

- **URL:** `https://your-domain/admin`. The path is configurable in the installer or via `ADMIN_PATH` in `.env`; a non-obvious path is recommended.
- **First account:** the e-mail and password you entered in installer step 3 (Super Admin, all permissions).
- **More staff:** Admin → *Admin accounts* → Add. Built-in roles are **Super Admin**, **Manager**, **Support** and **Accountant**. Edit permissions in Admin → *Roles*.
- **Permissions:** `dashboard, users, users.view, users.balance, orders, refunds, services, categories, providers, hosting, servers, domains, payments, transactions, coupons, discounts, tickets, notifications, languages, settings, admins, logs`. Granting a parent (for example `users`) includes its children (`users.view`, `users.balance`), and `*` grants everything.
- **Lockout:** admin login locks for 15 minutes after 5 failures per IP. Every admin action goes to the *Activity logs*.
- **Forgotten Super Admin password:** generate a hash with `php -r "echo password_hash('NewPass123!', PASSWORD_DEFAULT);"` and set it in phpMyAdmin: `UPDATE admins SET password_hash='…' WHERE email='you@…';`.

## Cron jobs

Run every 5 minutes. The job syncs SMM order statuses, retries unsent orders, sends expiry notices, runs auto-renew, expires subscriptions, expires abandoned payments and cleans up.

```
*/5 * * * * /usr/local/bin/php /home/USER/hunter-platform/cron/cron.php >/dev/null 2>&1
```

If your host has no CLI cron, call `https://your-domain/cron/run?token=CRON_TOKEN` every 5 minutes; the token is in `.env`. The admin dashboard shows a warning if cron has not run in the last hour.

## Integrations that need credentials

These are fully implemented, but each needs your real credentials before it can work:

| Integration | Where to configure | What you need |
|---|---|---|
| **Click** (SHOP-API) | Admin → Settings → Payments | `service_id`, `merchant_id`, `merchant_user_id`, secret key from your Click merchant contract. Register the webhook URLs (below). |
| **Payme** (Merchant API) | Admin → Settings → Payments | Merchant ID and key (the test key first, then production). Account field `order_id`. Register the endpoint URL. |
| **Uzcard / Humo** | Admin → Settings → Payments | Card number and holder for transfers. There is no public Uzcard acquiring API; these payments are verified manually by staff. A Uzcard acquiring contract can be added as a new gateway driver. |
| **USDT TRC20** | Admin → Settings → Payments | Your TRON wallet address, the UZS/USDT rate and, optionally, a TronGrid API key. |
| **SMM providers** | Admin → API providers | The API URL and key of any "API v2" compatible SMM panel. |
| **cPanel/WHM provisioning** | Admin → Servers (driver "cPanel / WHM API") | WHM hostname, port 2087, username and API token; the plan's *Server package* must equal a WHM package name. |
| **Domain registrar API** | Not connected (`ManualRegistrar`) | Implement `RegistrarInterface` for your registrar (cctld.uz reseller, ResellerClub, OpenProvider…). Until then staff register domains and click *Mark as registered*. |
| **VPS/VDS provisioning** | Not connected (manual) | Implement `ProvisionerInterface` (for example Proxmox, Virtualizor or SolusVM). Until then staff create servers and click *Activate*. |
| **SMTP e-mail** | Admin → Settings → E-mail | SMTP host, port, user and password. Without SMTP, PHP `mail()` is used. Use "send test e-mail" to verify. |

Until a gateway is configured and enabled it is hidden from customers. The admin panel shows *Requires configuration* with the list of missing keys.

## Payment gateway setup

Register these webhook URLs in the merchant cabinets; Admin → Settings → Payments also shows them:

- Click **Prepare**: `https://your-domain/webhook/click/prepare`
- Click **Complete**: `https://your-domain/webhook/click/complete`
- Payme **endpoint**: `https://your-domain/webhook/payme`

**Verification rules:**

- **Click:** the MD5 `sign_string` is checked with your secret key, and the amount and `service_id` must match. The balance is credited only on a valid *Complete* with `error=0`.
- **Payme:** HTTP Basic auth uses `Paycom:<key>`, amounts are in tiyin, and the 12-hour timeout is enforced. The balance is credited only on `PerformTransaction`. `CancelTransaction` after perform reverses the deposit if the funds are still available; otherwise it returns `-31007`.
- **USDT:** the hash must be a confirmed TRC20 USDT transfer to your address, for at least the expected amount, and can be used only once.
- **Uzcard:** staff must tick *I confirm the funds were received*.
- All callbacks are logged in `payment_callbacks` and visible on the payment page in the admin panel.

## SMM provider setup

1. Admin → **API providers** → Add: name, driver `SMM panel API v2`, the API URL (for example `https://panel.com/api/v2`) and the API key. Set the **currency multiplier**: if the provider charges in USD, enter the UZS/USD rate.
2. Click **Check** to see the provider balance.
3. Click **Import services**, choose a category and markup %, and select the services. They are imported **inactive** so you can review names and prices, add the UZ/RU translations, then activate them.
4. For any service you can also manually set *Provider* and *Provider service ID*. Services without a provider are processed manually: the order stays *Pending* and staff update its status.

**Order states:**

| Status | Meaning |
|---|---|
| `pending` | Paid but not yet sent. |
| `processing` / `in_progress` / `completed` | The provider confirmed the order. |
| `partial` | Automatic proportional refund of the undelivered part. |
| `canceled` / `failed` | Automatic full refund. |
| `awaiting_provider` | The provider gave no clear answer (timeout or HTTP 5xx). Staff must check the provider panel before re-sending, so the order is never duplicated or falsely marked successful. |

## Hosting provisioning and domains

- **Server driver "Manual":** the order is charged, the account is created as *pending*, staff create it on the server, fill in the IP and panel URL, then tick *I confirm* and *Activate*. The subscription period starts at activation, never before.
- **Server driver "WHM":** `createacct` is called automatically after payment. The account is activated only if WHM returns `result=1`. Login details are e-mailed once and are never stored. On a clear error the account is marked *failed*; staff can retry or use *Cancel and refund*.
- **Domains:** the WHOIS availability check runs over TCP port 43, using the WHOIS server configured per zone. Registration and transfer orders are *pending* or *transferring* until staff, or a future registrar driver, confirm them.

## Security

- `password_hash`/`password_verify` with automatic rehash, and strong password rules.
- CSRF tokens on every POST. The only exceptions are the webhook routes, which are verified by signature or auth.
- PDO prepared statements everywhere, and output escaping with `e()` in all views.
- **Session security:** an HttpOnly, SameSite=Lax, Secure cookie on HTTPS, strict mode, ID regeneration on login, user-agent binding, idle timeout, and sessions stored in the private `storage/`.
- **Revocable sessions:** "Sign out other devices"; a password change or reset signs out every other session.
- **Rate limiting:** login (per IP and per e-mail), admin login, registration, password reset, contact form, orders, deposits, tickets and WHOIS.
- **Secure uploads:** extension whitelist, real MIME check (`finfo`) and image verification, random names, stored outside the web root and served only to the owner or staff.
- **RBAC** for the admin panel, and IDOR protection on every user resource (all queries are scoped to `user_id`).
- **Security headers:** CSP, X-Frame-Options, nosniff, Referrer-Policy and HSTS on HTTPS. `FORCE_HTTPS` redirects.
- Secrets live in `.env` (outside the web root, chmod 600) and are encrypted in the DB. `.gitignore` excludes `.env`, uploads, logs and the install lock.
- Audit logs cover logins, failed logins, payments, balance changes, order and status changes, and admin CRUD.
- Errors are logged to `storage/logs/`; production shows a friendly 500 page with `APP_DEBUG=false`.

## Multilingual support

- Uzbek (default), Russian and English. Every page, button, error, validation message, notification, e-mail and the installer is translated.
- Language is chosen from `?lang=`, then the session, then a cookie, then the browser, then the site default. It is saved to the user profile so e-mails and notifications arrive in the user's language.
- Files are `languages/{uz,ru,en}.php` with 948 keys each. `php tests/check_translations.php` verifies that all keys and placeholders are present in all three.
- Admin → **Languages** lets you override any string in the database without editing files.
- Catalogue content (categories, services, plans, tagline, address) has separate UZ/RU/EN fields in the admin forms.

## Testing

```bash
# Requires local MariaDB/MySQL (root access) — reinstalls into "hunter_test" and runs everything
DB_USER=hunter DB_PASS=secret bash tests/run.sh
```

`tests/e2e.php` runs **156 checks** against a running server and a mock SMM provider. They cover:

- CSRF, login throttling, IDOR protection and secure uploads.
- Registration, every user and admin page, and RBAC denials.
- Uzcard verification and double-approval protection.
- The full Payme JSON-RPC flow, including idempotency and cancel reversal.
- Click signature, prepare/complete and duplicate protection.
- Coupons, link validation and insufficient balance.
- Provider dispatch, rejection refunds, ambiguous responses, and completed/partial sync with proportional refunds.
- Refund workflow, hosting order/activation/renewal/expiry notice/failed-provision refund, domain order/nameservers/activation.
- Tickets, broadcast notifications with an XSS attempt, session revocation, cron, and ledger integrity (sum of transactions equals balance).

Mobile and desktop layouts were checked with Playwright (iPhone 13 and 1440px) on 37 pages, with no horizontal overflow.

## GitHub setup (`hunter-platform` repository)

The platform lives in the `hunter-platform/` folder of this repository, so unrelated files stay untouched. To publish it as its own repository named **hunter-platform**:

```bash
# 1. Create an EMPTY repository "hunter-platform" on github.com (no README/license).
# 2. From the root of this repository, export the folder history as its own branch:
git subtree split --prefix=hunter-platform -b hunter-platform-only
# 3. Push it to the new repository:
git push git@github.com:<your-user>/hunter-platform.git hunter-platform-only:main
```

Alternatively, copy the folder: `cp -r hunter-platform ~/hunter-platform && cd ~/hunter-platform && git init && git add . && git commit -m "Hunter platform" && git remote add origin … && git push -u origin main`.

Before pushing, confirm no secrets are included: `git status` must **not** list `.env`, `storage/uploads/*` or `storage/installed.lock`. These are covered by `.gitignore`.

## Extending

- **New SMM provider API:** implement `App\Services\Smm\ProviderInterface` and register it in `ProviderFactory::DRIVERS` and `make()`.
- **New payment gateway:** implement `GatewayInterface`, add it to `PaymentService::gateways()`, add webhook routes in `app/routes.php` (with the `nocsrf` flag and your own signature verification), add settings keys in `Admin\SystemController::SETTINGS`, and add the translations. Credit only through `PaymentService::complete()`.
- **New server panel (Proxmox, Virtualizor…):** implement `ProvisionerInterface` and return `created` only on confirmed success. Map the driver in `HostingService::provisioner()` and add it to the server driver options in `Resources.php`.
- **Domain registrar:** implement `RegistrarInterface` and return it from `DomainService::registrar()`.
- **New admin CRUD screen:** add a definition to `Admin\Resources::all()`; routes and navigation are generated from it.

**Starter catalogue:** `database/seed.sql` contains example categories, services, hosting plans and domain zones. **The prices are examples.** Review them in the admin panel before launch.
