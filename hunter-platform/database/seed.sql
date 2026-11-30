-- =====================================================================
-- Hunter Platform — initial data
-- Starter catalogue: all prices are EXAMPLES. Review them in the admin
-- panel before launch. Services without a provider are processed
-- manually by staff (orders stay "pending" until an admin handles them).
-- =====================================================================
SET NAMES utf8mb4;

INSERT INTO roles (name, slug, permissions) VALUES
('Super Admin', 'super-admin', '["*"]'),
('Manager', 'manager', '["dashboard","users","orders","refunds","services","categories","providers","hosting","servers","domains","payments","transactions","coupons","discounts","tickets","notifications"]'),
('Support', 'support', '["dashboard","users.view","orders","refunds","tickets","notifications"]'),
('Accountant', 'accountant', '["dashboard","payments","transactions","users.view"]');

INSERT INTO settings (`key`, `value`) VALUES
('site_name', 'Hunter'),
('site_tagline', '{"uz":"SMM va hosting xizmatlari bir joyda","ru":"SMM и хостинг в одном месте","en":"SMM and hosting in one place"}'),
('default_lang', 'uz'),
('currency', 'UZS'),
('currency_symbol', 'so''m'),
('support_email', 'support@example.com'),
('support_phone', '+998 90 000 00 00'),
('support_telegram', '@hunter_support'),
('address', '{"uz":"Toshkent, O''zbekiston","ru":"Ташкент, Узбекистан","en":"Tashkent, Uzbekistan"}'),
('registration_enabled', '1'),
('maintenance_mode', '0'),
('min_deposit', '5000'),
('max_deposit', '50000000'),
('refund_window_days', '30'),
('gateway_click_enabled', '0'),
('gateway_payme_enabled', '0'),
('gateway_uzcard_enabled', '0'),
('gateway_usdt_enabled', '0'),
('click_service_id', ''),
('click_merchant_id', ''),
('click_merchant_user_id', ''),
('click_secret_key', ''),
('payme_merchant_id', ''),
('payme_key', ''),
('payme_test_mode', '1'),
('uzcard_card_number', ''),
('uzcard_card_holder', ''),
('usdt_trc20_address', ''),
('usdt_rate', '12800'),
('trongrid_api_key', ''),
('smtp_host', ''),
('smtp_port', '587'),
('smtp_user', ''),
('smtp_pass', ''),
('smtp_secure', 'tls'),
('mail_from', 'no-reply@example.com'),
('mail_from_name', 'Hunter'),
('nameserver1', 'ns1.example.com'),
('nameserver2', 'ns2.example.com');

INSERT INTO categories (platform, slug, name, description, sort_order) VALUES
('instagram', 'instagram-followers', '{"uz":"Instagram obunachilar","ru":"Instagram подписчики","en":"Instagram followers"}', '{"uz":"Profil uchun obunachilar","ru":"Подписчики на профиль","en":"Followers for your profile"}', 1),
('instagram', 'instagram-likes', '{"uz":"Instagram layklar","ru":"Instagram лайки","en":"Instagram likes"}', NULL, 2),
('instagram', 'instagram-views', '{"uz":"Instagram ko''rishlar","ru":"Instagram просмотры","en":"Instagram views"}', NULL, 3),
('tiktok', 'tiktok-followers', '{"uz":"TikTok obunachilar","ru":"TikTok подписчики","en":"TikTok followers"}', NULL, 4),
('tiktok', 'tiktok-views', '{"uz":"TikTok ko''rishlar","ru":"TikTok просмотры","en":"TikTok views"}', NULL, 5),
('youtube', 'youtube-subscribers', '{"uz":"YouTube obunachilar","ru":"YouTube подписчики","en":"YouTube subscribers"}', NULL, 6),
('youtube', 'youtube-views', '{"uz":"YouTube ko''rishlar","ru":"YouTube просмотры","en":"YouTube views"}', NULL, 7),
('telegram', 'telegram-members', '{"uz":"Telegram a''zolar","ru":"Telegram участники","en":"Telegram members"}', NULL, 8),
('telegram', 'telegram-views', '{"uz":"Telegram post ko''rishlar","ru":"Telegram просмотры постов","en":"Telegram post views"}', NULL, 9),
('other', 'other-networks', '{"uz":"Boshqa tarmoqlar","ru":"Другие сети","en":"Other networks"}', NULL, 10);

INSERT INTO services (category_id, name, description, rate_per_1000, min_qty, max_qty, link_type, refill, avg_time, sort_order) VALUES
(1, '{"uz":"Instagram obunachilar — Premium","ru":"Instagram подписчики — Премиум","en":"Instagram followers — Premium"}', '{"uz":"Real ko''rinishdagi profillar, 30 kun kafolat","ru":"Профили с аватарами, гарантия 30 дней","en":"Profiles with avatars, 30-day refill guarantee"}', 45000, 100, 50000, 'profile', 1, '0-6h', 1),
(1, '{"uz":"Instagram obunachilar — Tezkor","ru":"Instagram подписчики — Быстрые","en":"Instagram followers — Fast"}', NULL, 25000, 50, 20000, 'profile', 0, '0-1h', 2),
(2, '{"uz":"Instagram layklar","ru":"Instagram лайки","en":"Instagram likes"}', NULL, 9000, 50, 100000, 'post', 0, '0-30m', 1),
(3, '{"uz":"Instagram Reels ko''rishlar","ru":"Просмотры Instagram Reels","en":"Instagram Reels views"}', NULL, 1500, 500, 1000000, 'post', 0, '0-30m', 1),
(4, '{"uz":"TikTok obunachilar","ru":"TikTok подписчики","en":"TikTok followers"}', NULL, 39000, 100, 50000, 'profile', 1, '0-12h', 1),
(5, '{"uz":"TikTok ko''rishlar","ru":"TikTok просмотры","en":"TikTok views"}', NULL, 600, 1000, 10000000, 'video', 0, '0-1h', 1),
(6, '{"uz":"YouTube obunachilar","ru":"YouTube подписчики","en":"YouTube subscribers"}', NULL, 120000, 100, 10000, 'channel', 1, '1-3d', 1),
(7, '{"uz":"YouTube ko''rishlar","ru":"YouTube просмотры","en":"YouTube views"}', NULL, 25000, 500, 1000000, 'video', 1, '0-24h', 1),
(8, '{"uz":"Telegram kanal a''zolari","ru":"Участники Telegram канала","en":"Telegram channel members"}', NULL, 30000, 100, 100000, 'channel', 0, '0-6h', 1),
(9, '{"uz":"Telegram post ko''rishlar","ru":"Просмотры постов Telegram","en":"Telegram post views"}', NULL, 900, 100, 1000000, 'post', 0, '0-30m', 1);

INSERT INTO servers (name, driver, hostname, nameserver1, nameserver2, location) VALUES
('Main shared server', 'manual', 'server1.example.com', 'ns1.example.com', 'ns2.example.com', 'Tashkent');

INSERT INTO hosting_plans (type, slug, name, description, disk_gb, bandwidth_gb, ram_mb, cpu_cores, php_versions, mysql_databases, websites, email_accounts, ssl_included, price_monthly, price_quarterly, price_semiannual, price_annual, server_id, is_featured, sort_order) VALUES
('shared', 'start', '{"uz":"Start","ru":"Старт","en":"Start"}', '{"uz":"Shaxsiy sayt va bloglar uchun","ru":"Для личных сайтов и блогов","en":"For personal sites and blogs"}', 5, 50, 512, 1, '7.4, 8.0, 8.1, 8.2, 8.3', 2, 1, 5, 1, 19000, 54000, 102000, 190000, 1, 0, 1),
('shared', 'business', '{"uz":"Biznes","ru":"Бизнес","en":"Business"}', '{"uz":"Kompaniya saytlari uchun","ru":"Для сайтов компаний","en":"For company websites"}', 20, 0, 1024, 2, '7.4, 8.0, 8.1, 8.2, 8.3', 10, 5, 25, 1, 39000, 111000, 210000, 390000, 1, 1, 2),
('shared', 'pro', '{"uz":"Pro","ru":"Про","en":"Pro"}', '{"uz":"Internet-do''konlar va yuqori yuklama","ru":"Интернет-магазины и высокая нагрузка","en":"Online stores and high traffic"}', 50, 0, 2048, 4, '7.4, 8.0, 8.1, 8.2, 8.3', 0, 0, 0, 1, 69000, 196000, 372000, 690000, 1, 0, 3),
('vps', 'vps-s', '{"uz":"VPS S","ru":"VPS S","en":"VPS S"}', NULL, 25, 1000, 2048, 1, NULL, 0, 0, 0, 0, 89000, 255000, 480000, 890000, NULL, 0, 1),
('vps', 'vps-m', '{"uz":"VPS M","ru":"VPS M","en":"VPS M"}', NULL, 50, 2000, 4096, 2, NULL, 0, 0, 0, 0, 159000, 455000, 860000, 1590000, NULL, 1, 2),
('vds', 'vds-pro', '{"uz":"VDS Pro","ru":"VDS Pro","en":"VDS Pro"}', '{"uz":"Ajratilgan resurslar","ru":"Выделенные ресурсы","en":"Dedicated resources"}', 100, 5000, 8192, 4, NULL, 0, 0, 0, 0, 349000, 1000000, 1890000, 3490000, NULL, 1, 1);

UPDATE hosting_plans SET os_options = 'Ubuntu 24.04, Ubuntu 22.04, Debian 12, AlmaLinux 9, Windows Server 2022' WHERE type IN ('vps','vds');

INSERT INTO domain_tlds (tld, register_price, renew_price, transfer_price, whois_server, is_featured, sort_order) VALUES
('uz', 60000, 60000, 60000, 'whois.cctld.uz', 1, 1),
('com', 165000, 175000, 165000, 'whois.verisign-grs.com', 1, 2),
('net', 185000, 195000, 185000, 'whois.verisign-grs.com', 0, 3),
('org', 175000, 185000, 175000, 'whois.pir.org', 0, 4),
('ru', 45000, 55000, 45000, 'whois.tcinet.ru', 0, 5),
('io', 520000, 520000, 520000, 'whois.nic.io', 0, 6);
