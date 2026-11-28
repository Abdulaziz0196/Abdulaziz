-- =====================================================================
-- Hunter Platform — MySQL / MariaDB schema
-- Compatible with MySQL 5.7+ / MariaDB 10.3+ (InnoDB, utf8mb4)
-- Multilingual content columns (name, description, ...) store JSON text:
--   {"uz":"...","ru":"...","en":"..."}
-- Money is stored in the site currency (default UZS) as DECIMAL(15,2).
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- Access control
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  slug          VARCHAR(50)  NOT NULL UNIQUE,
  permissions   TEXT NOT NULL COMMENT 'JSON array of permission keys, ["*"] = all',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admins (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id         INT UNSIGNED NOT NULL,
  name            VARCHAR(120) NOT NULL,
  email           VARCHAR(190) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at   DATETIME NULL,
  last_login_ip   VARCHAR(45) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_admins_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(120) NOT NULL,
  email             VARCHAR(190) NOT NULL UNIQUE,
  phone             VARCHAR(30) NULL,
  password_hash     VARCHAR(255) NOT NULL,
  balance           DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  discount_percent  DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  lang              CHAR(2) NOT NULL DEFAULT 'uz',
  status            ENUM('active','blocked') NOT NULL DEFAULT 'active',
  email_notifications TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at     DATETIME NULL,
  last_login_ip     VARCHAR(45) NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_status (status),
  INDEX idx_users_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  session_hash   CHAR(64) NOT NULL UNIQUE,
  ip             VARCHAR(45) NULL,
  user_agent     VARCHAR(255) NULL,
  last_activity  DATETIME NOT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_us_user (user_id),
  CONSTRAINT fk_us_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL UNIQUE,
  expires_at  DATETIME NOT NULL,
  used_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rl_key      CHAR(64) NOT NULL UNIQUE,
  hits        INT UNSIGNED NOT NULL DEFAULT 0,
  reset_at    DATETIME NOT NULL,
  INDEX idx_rl_reset (reset_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- SMM catalogue
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  platform    ENUM('instagram','tiktok','youtube','telegram','other') NOT NULL DEFAULT 'other',
  slug        VARCHAR(120) NOT NULL UNIQUE,
  name        TEXT NOT NULL COMMENT 'JSON {uz,ru,en}',
  description TEXT NULL COMMENT 'JSON {uz,ru,en}',
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cat_platform (platform, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS providers (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  driver        VARCHAR(40) NOT NULL DEFAULT 'smm_v2' COMMENT 'Provider driver class key',
  api_url       VARCHAR(255) NOT NULL,
  api_key       TEXT NULL COMMENT 'Encrypted with APP_KEY',
  balance       DECIMAL(15,4) NULL,
  currency      VARCHAR(10) NULL,
  rate_multiplier DECIMAL(10,4) NOT NULL DEFAULT 1.0000 COMMENT 'Provider currency -> site currency',
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  last_sync_at  DATETIME NULL,
  notes         TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id          INT UNSIGNED NOT NULL,
  provider_id          INT UNSIGNED NULL,
  provider_service_id  VARCHAR(60) NULL,
  name                 TEXT NOT NULL COMMENT 'JSON {uz,ru,en}',
  description          TEXT NULL COMMENT 'JSON {uz,ru,en}',
  rate_per_1000        DECIMAL(15,4) NOT NULL COMMENT 'Selling price per 1000 units',
  provider_rate        DECIMAL(15,4) NULL COMMENT 'Cost per 1000 from provider (site currency)',
  min_qty              INT UNSIGNED NOT NULL DEFAULT 10,
  max_qty              INT UNSIGNED NOT NULL DEFAULT 10000,
  link_type            ENUM('any','profile','post','video','channel') NOT NULL DEFAULT 'any',
  refill               TINYINT(1) NOT NULL DEFAULT 0,
  cancel               TINYINT(1) NOT NULL DEFAULT 0,
  avg_time             VARCHAR(60) NULL,
  sort_order           INT NOT NULL DEFAULT 0,
  is_active            TINYINT(1) NOT NULL DEFAULT 1,
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_srv_cat (category_id, is_active, sort_order),
  INDEX idx_srv_provider (provider_id, provider_service_id),
  CONSTRAINT fk_srv_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  CONSTRAINT fk_srv_provider FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS favorites (
  user_id     INT UNSIGNED NOT NULL,
  service_id  INT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, service_id),
  CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id            INT UNSIGNED NOT NULL,
  service_id         INT UNSIGNED NOT NULL,
  provider_id        INT UNSIGNED NULL,
  provider_order_id  VARCHAR(80) NULL,
  link               VARCHAR(500) NOT NULL,
  quantity           INT UNSIGNED NOT NULL,
  charge             DECIMAL(15,2) NOT NULL,
  discount           DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  provider_charge    DECIMAL(15,4) NULL,
  start_count        INT NULL,
  remains            INT NULL,
  refunded_amount    DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  status             ENUM('pending','awaiting_provider','processing','in_progress','completed','partial','canceled','refunded','failed') NOT NULL DEFAULT 'pending',
  provider_response  TEXT NULL,
  error_message      VARCHAR(500) NULL,
  coupon_id          INT UNSIGNED NULL,
  last_checked_at    DATETIME NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ord_user (user_id, created_at),
  INDEX idx_ord_status (status),
  INDEX idx_ord_provider (provider_id, provider_order_id),
  CONSTRAINT fk_ord_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ord_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ord_provider FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refunds (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id     INT UNSIGNED NOT NULL,
  user_id      INT UNSIGNED NOT NULL,
  amount       DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  reason       VARCHAR(500) NOT NULL,
  status       ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  admin_id     INT UNSIGNED NULL,
  admin_note   VARCHAR(500) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at  DATETIME NULL,
  INDEX idx_ref_status (status),
  CONSTRAINT fk_ref_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_ref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ref_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Money: ledger, payments, deposits
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid            CHAR(36) NOT NULL UNIQUE,
  user_id         INT UNSIGNED NOT NULL,
  type            ENUM('deposit','order','refund','hosting','domain','vps','renewal','adjustment','bonus') NOT NULL,
  amount          DECIMAL(15,2) NOT NULL COMMENT 'Signed: + credit, - debit',
  balance_before  DECIMAL(15,2) NOT NULL,
  balance_after   DECIMAL(15,2) NOT NULL,
  reference_type  VARCHAR(40) NULL,
  reference_id    INT UNSIGNED NULL,
  description     VARCHAR(255) NULL,
  admin_id        INT UNSIGNED NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tx_user (user_id, created_at),
  INDEX idx_tx_ref (reference_type, reference_id),
  INDEX idx_tx_type (type, created_at),
  CONSTRAINT fk_tx_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id                      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid                    CHAR(36) NOT NULL UNIQUE,
  user_id                 INT UNSIGNED NOT NULL,
  gateway                 VARCHAR(30) NOT NULL,
  amount                  DECIMAL(15,2) NOT NULL,
  currency                VARCHAR(10) NOT NULL DEFAULT 'UZS',
  status                  ENUM('pending','processing','paid','failed','canceled','expired') NOT NULL DEFAULT 'pending',
  gateway_transaction_id  VARCHAR(120) NULL,
  gateway_state           INT NULL COMMENT 'Gateway specific state (e.g. Payme state)',
  gateway_data            TEXT NULL COMMENT 'JSON: gateway payload / customer submission',
  receipt_file            VARCHAR(120) NULL,
  verified_by             INT UNSIGNED NULL COMMENT 'Admin ID for manual verification',
  admin_note              VARCHAR(255) NULL,
  paid_at                 DATETIME NULL,
  canceled_at             DATETIME NULL,
  created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_gateway_tx (gateway, gateway_transaction_id),
  INDEX idx_pay_user (user_id, created_at),
  INDEX idx_pay_status (status, gateway),
  CONSTRAINT fk_pay_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_pay_admin FOREIGN KEY (verified_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per credited payment. UNIQUE(payment_id) is the final guard
-- against crediting the same payment twice.
CREATE TABLE IF NOT EXISTS deposits (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id      INT UNSIGNED NOT NULL UNIQUE,
  user_id         INT UNSIGNED NOT NULL,
  amount          DECIMAL(15,2) NOT NULL,
  bonus           DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  transaction_id  INT UNSIGNED NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dep_user (user_id, created_at),
  CONSTRAINT fk_dep_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dep_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dep_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_callbacks (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  gateway     VARCHAR(30) NOT NULL,
  payment_id  INT UNSIGNED NULL,
  payload     MEDIUMTEXT NULL,
  response    TEXT NULL,
  ip          VARCHAR(45) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pc_gateway (gateway, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Hosting / VPS / Domains
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS servers (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  driver        VARCHAR(30) NOT NULL DEFAULT 'manual' COMMENT 'manual | whm',
  hostname      VARCHAR(190) NOT NULL,
  ip_address    VARCHAR(45) NULL,
  port          INT UNSIGNED NULL,
  api_username  VARCHAR(120) NULL,
  api_token     TEXT NULL COMMENT 'Encrypted with APP_KEY',
  nameserver1   VARCHAR(190) NULL,
  nameserver2   VARCHAR(190) NULL,
  max_accounts  INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 = unlimited',
  location      VARCHAR(120) NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  notes         TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hosting_plans (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type               ENUM('shared','vps','vds') NOT NULL DEFAULT 'shared',
  slug               VARCHAR(120) NOT NULL UNIQUE,
  name               TEXT NOT NULL COMMENT 'JSON {uz,ru,en}',
  description        TEXT NULL COMMENT 'JSON {uz,ru,en}',
  disk_gb            INT UNSIGNED NOT NULL DEFAULT 1,
  bandwidth_gb       INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 = unlimited',
  ram_mb             INT UNSIGNED NULL,
  cpu_cores          INT UNSIGNED NULL,
  php_versions       VARCHAR(120) NULL,
  mysql_databases    INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '0 = unlimited',
  websites           INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '0 = unlimited',
  email_accounts     INT UNSIGNED NOT NULL DEFAULT 0,
  ssl_included       TINYINT(1) NOT NULL DEFAULT 1,
  os_options         VARCHAR(255) NULL COMMENT 'VPS/VDS: comma separated OS list',
  price_monthly      DECIMAL(15,2) NOT NULL,
  price_quarterly    DECIMAL(15,2) NULL,
  price_semiannual   DECIMAL(15,2) NULL,
  price_annual       DECIMAL(15,2) NULL,
  server_id          INT UNSIGNED NULL,
  provision_package  VARCHAR(120) NULL COMMENT 'Package name on the provisioning server',
  is_featured        TINYINT(1) NOT NULL DEFAULT 0,
  is_active          TINYINT(1) NOT NULL DEFAULT 1,
  sort_order         INT NOT NULL DEFAULT 0,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_hp_type (type, is_active, sort_order),
  CONSTRAINT fk_hp_server FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscriptions (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  type             ENUM('hosting','vps','vds','domain') NOT NULL,
  plan_id          INT UNSIGNED NULL,
  period_months    INT UNSIGNED NOT NULL DEFAULT 1,
  price            DECIMAL(15,2) NOT NULL,
  status           ENUM('pending','active','suspended','expired','canceled') NOT NULL DEFAULT 'pending',
  auto_renew       TINYINT(1) NOT NULL DEFAULT 0,
  starts_at        DATETIME NULL,
  expires_at       DATETIME NULL,
  last_notice_days INT NULL COMMENT 'Last expiry notice threshold sent (days)',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sub_user (user_id, type),
  INDEX idx_sub_expiry (status, expires_at),
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sub_plan FOREIGN KEY (plan_id) REFERENCES hosting_plans(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hosting_accounts (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  plan_id          INT UNSIGNED NULL,
  server_id        INT UNSIGNED NULL,
  subscription_id  INT UNSIGNED NOT NULL,
  type             ENUM('shared','vps','vds') NOT NULL DEFAULT 'shared',
  domain           VARCHAR(190) NULL,
  username         VARCHAR(60) NULL,
  os               VARCHAR(80) NULL,
  ip_address       VARCHAR(45) NULL,
  status           ENUM('pending','active','suspended','terminated','failed') NOT NULL DEFAULT 'pending',
  provision_ref    VARCHAR(190) NULL,
  provision_log    TEXT NULL,
  control_panel_url VARCHAR(255) NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ha_user (user_id),
  INDEX idx_ha_status (status),
  CONSTRAINT fk_ha_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ha_plan FOREIGN KEY (plan_id) REFERENCES hosting_plans(id) ON DELETE SET NULL,
  CONSTRAINT fk_ha_server FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE SET NULL,
  CONSTRAINT fk_ha_sub FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS domain_tlds (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tld             VARCHAR(30) NOT NULL UNIQUE COMMENT 'Without leading dot, e.g. uz, com',
  register_price  DECIMAL(15,2) NOT NULL,
  renew_price     DECIMAL(15,2) NOT NULL,
  transfer_price  DECIMAL(15,2) NULL,
  whois_server    VARCHAR(120) NULL,
  is_featured     TINYINT(1) NOT NULL DEFAULT 0,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  sort_order      INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS domains (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  subscription_id  INT UNSIGNED NOT NULL,
  name             VARCHAR(190) NOT NULL UNIQUE COMMENT 'Full domain e.g. example.uz',
  tld              VARCHAR(30) NOT NULL,
  action           ENUM('register','transfer') NOT NULL DEFAULT 'register',
  status           ENUM('pending','active','expired','transferring','canceled','failed') NOT NULL DEFAULT 'pending',
  nameservers      VARCHAR(500) NULL,
  registrar        VARCHAR(60) NULL,
  registrar_ref    VARCHAR(120) NULL,
  epp_code         TEXT NULL COMMENT 'Encrypted transfer code',
  registered_at    DATETIME NULL,
  expires_at       DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dom_user (user_id),
  INDEX idx_dom_status (status, expires_at),
  CONSTRAINT fk_dom_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dom_sub FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Marketing
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS coupons (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code            VARCHAR(40) NOT NULL UNIQUE,
  type            ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  value           DECIMAL(15,2) NOT NULL,
  applies_to      ENUM('all','smm','hosting','domain') NOT NULL DEFAULT 'all',
  min_amount      DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  max_uses        INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 = unlimited',
  per_user_limit  INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '0 = unlimited',
  used_count      INT UNSIGNED NOT NULL DEFAULT 0,
  starts_at       DATETIME NULL,
  expires_at      DATETIME NULL,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_uses (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  coupon_id       INT UNSIGNED NOT NULL,
  user_id         INT UNSIGNED NOT NULL,
  reference_type  VARCHAR(40) NOT NULL,
  reference_id    INT UNSIGNED NOT NULL,
  discount        DECIMAL(15,2) NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cu_coupon_user (coupon_id, user_id),
  CONSTRAINT fk_cu_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
  CONSTRAINT fk_cu_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS discount_rules (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(120) NOT NULL,
  scope        ENUM('all','smm','hosting','domain') NOT NULL DEFAULT 'smm',
  category_id  INT UNSIGNED NULL COMMENT 'Optional SMM category restriction',
  min_amount   DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Minimum order amount',
  percent      DECIMAL(5,2) NOT NULL,
  starts_at    DATETIME NULL,
  ends_at      DATETIME NULL,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dr_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Support & communication
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS support_tickets (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  subject        VARCHAR(190) NOT NULL,
  department     ENUM('general','smm','hosting','domain','billing','technical') NOT NULL DEFAULT 'general',
  priority       ENUM('low','normal','high') NOT NULL DEFAULT 'normal',
  status         ENUM('open','answered','customer_reply','closed') NOT NULL DEFAULT 'open',
  order_id       INT UNSIGNED NULL,
  last_reply_at  DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tk_user (user_id, status),
  INDEX idx_tk_status (status, last_reply_at),
  CONSTRAINT fk_tk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tk_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_messages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_id   INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NULL,
  admin_id    INT UNSIGNED NULL,
  message     TEXT NOT NULL,
  attachment  VARCHAR(120) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tm_ticket (ticket_id, created_at),
  CONSTRAINT fk_tm_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_tm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tm_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NULL COMMENT 'NULL = broadcast to all users',
  type        VARCHAR(30) NOT NULL DEFAULT 'info',
  title       VARCHAR(190) NOT NULL,
  body        TEXT NULL,
  link        VARCHAR(255) NULL,
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_nt_user (user_id, is_read, created_at),
  CONSTRAINT fk_nt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id INT UNSIGNED NOT NULL,
  user_id         INT UNSIGNED NOT NULL,
  read_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, user_id),
  CONSTRAINT fk_nr_nt FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
  CONSTRAINT fk_nr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  email       VARCHAR(190) NOT NULL,
  subject     VARCHAR(190) NULL,
  message     TEXT NOT NULL,
  ip          VARCHAR(45) NULL,
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- System
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  `key`       VARCHAR(100) NOT NULL PRIMARY KEY,
  `value`     TEXT NULL,
  updated_at  DATETIME NULL ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS translations (
  id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lang    CHAR(2) NOT NULL,
  t_key   VARCHAR(150) NOT NULL,
  t_value TEXT NOT NULL,
  UNIQUE KEY uq_tr (lang, t_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_type   ENUM('user','admin','system','guest') NOT NULL,
  actor_id     INT UNSIGNED NULL,
  action       VARCHAR(80) NOT NULL,
  entity_type  VARCHAR(40) NULL,
  entity_id    INT UNSIGNED NULL,
  ip           VARCHAR(45) NULL,
  user_agent   VARCHAR(255) NULL,
  details      TEXT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_al_actor (actor_type, actor_id, created_at),
  INDEX idx_al_action (action, created_at),
  INDEX idx_al_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
