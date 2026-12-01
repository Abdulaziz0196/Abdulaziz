-- Hunter Hosting — database schema (MySQL 5.7+ / MariaDB 10.3+, utf8mb4)
-- Each statement ends with ";" at end of line. No semicolons inside statements.

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(32) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer','staff','admin') NOT NULL DEFAULT 'customer',
  lang CHAR(2) NOT NULL DEFAULT 'uz',
  balance DECIMAL(14,2) NOT NULL DEFAULT 0,
  status ENUM('active','blocked') NOT NULL DEFAULT 'active',
  email_verified_at DATETIME NULL,
  verify_token_hash CHAR(64) NULL,
  totp_secret_enc TEXT NULL,
  totp_enabled TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at DATETIME NULL,
  last_login_ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  KEY idx_pr_hash (token_hash),
  CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  k VARCHAR(190) NOT NULL PRIMARY KEY,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  window_start INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  k VARCHAR(100) NOT NULL PRIMARY KEY,
  v MEDIUMTEXT NULL,
  is_secret TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS server_nodes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type ENUM('ispmanager','cpanel','plesk','proxmox','manual') NOT NULL,
  host VARCHAR(190) NOT NULL DEFAULT '',
  port INT UNSIGNED NOT NULL DEFAULT 0,
  username VARCHAR(100) NOT NULL DEFAULT '',
  secret_enc TEXT NULL,
  ip VARCHAR(45) NOT NULL DEFAULT '',
  ns1 VARCHAR(190) NOT NULL DEFAULT '',
  ns2 VARCHAR(190) NOT NULL DEFAULT '',
  extra TEXT NULL,
  max_accounts INT UNSIGNED NOT NULL DEFAULT 0,
  verify_ssl TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plans (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('hosting','vps','dedicated','ssl','email') NOT NULL,
  slug VARCHAR(60) NOT NULL,
  name VARCHAR(100) NOT NULL,
  desc_uz VARCHAR(255) NOT NULL DEFAULT '',
  desc_ru VARCHAR(255) NOT NULL DEFAULT '',
  desc_en VARCHAR(255) NOT NULL DEFAULT '',
  disk_gb INT UNSIGNED NOT NULL DEFAULT 0,
  disk_type VARCHAR(10) NOT NULL DEFAULT 'SSD',
  sites INT NOT NULL DEFAULT 1,
  dbs INT NOT NULL DEFAULT 1,
  mailboxes INT NOT NULL DEFAULT 1,
  cpu INT UNSIGNED NOT NULL DEFAULT 0,
  ram_mb INT UNSIGNED NOT NULL DEFAULT 0,
  bandwidth_gb INT NOT NULL DEFAULT 0,
  price_month DECIMAL(14,2) NOT NULL,
  setup_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  free_domain TINYINT(1) NOT NULL DEFAULT 0,
  free_ssl TINYINT(1) NOT NULL DEFAULT 1,
  daily_backup TINYINT(1) NOT NULL DEFAULT 1,
  is_popular TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  yearly_only TINYINT(1) NOT NULL DEFAULT 0,
  panel_package VARCHAR(100) NOT NULL DEFAULT '',
  node_id INT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_plans_slug (slug),
  KEY idx_plans_type (type, is_active, sort_order),
  CONSTRAINT fk_plans_node FOREIGN KEY (node_id) REFERENCES server_nodes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tlds (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tld VARCHAR(30) NOT NULL,
  price_1y DECIMAL(14,2) NOT NULL,
  price_2y DECIMAL(14,2) NOT NULL,
  price_3y DECIMAL(14,2) NOT NULL,
  renew_price DECIMAL(14,2) NOT NULL,
  transfer_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  registrar VARCHAR(30) NOT NULL DEFAULT 'manual',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_tlds_tld (tld)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promo_codes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  kind ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  value DECIMAL(14,2) NOT NULL,
  max_uses INT UNSIGNED NOT NULL DEFAULT 0,
  used INT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_promo_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  status ENUM('pending','paid','cancelled') NOT NULL DEFAULT 'pending',
  subtotal DECIMAL(14,2) NOT NULL,
  discount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total DECIMAL(14,2) NOT NULL,
  promo_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  KEY idx_orders_user (user_id),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  kind ENUM('plan','domain') NOT NULL,
  plan_id INT UNSIGNED NULL,
  domain VARCHAR(190) NULL,
  months INT UNSIGNED NOT NULL DEFAULT 1,
  price DECIMAL(14,2) NOT NULL,
  config TEXT NULL,
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  number VARCHAR(30) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  kind ENUM('order','renewal','topup') NOT NULL DEFAULT 'order',
  order_id INT UNSIGNED NULL,
  ref_id INT UNSIGNED NULL,
  ref_type VARCHAR(20) NULL,
  status ENUM('unpaid','paid','cancelled') NOT NULL DEFAULT 'unpaid',
  description VARCHAR(255) NOT NULL DEFAULT '',
  subtotal DECIMAL(14,2) NOT NULL,
  discount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total DECIMAL(14,2) NOT NULL,
  due_at DATETIME NOT NULL,
  paid_at DATETIME NULL,
  payment_method VARCHAR(20) NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_inv_number (number),
  KEY idx_inv_user (user_id, status),
  CONSTRAINT fk_inv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  method ENUM('click','payme','uzcard','usdt','balance','manual') NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  status ENUM('pending','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
  provider_txn VARCHAR(100) NULL,
  reference VARCHAR(255) NULL,
  raw TEXT NULL,
  created_at DATETIME NOT NULL,
  completed_at DATETIME NULL,
  KEY idx_pay_invoice (invoice_id),
  KEY idx_pay_txn (method, provider_txn),
  CONSTRAINT fk_pay_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payme_transactions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  paycom_id VARCHAR(40) NOT NULL,
  paycom_time BIGINT NOT NULL,
  create_time BIGINT NOT NULL,
  perform_time BIGINT NOT NULL DEFAULT 0,
  cancel_time BIGINT NOT NULL DEFAULT 0,
  amount BIGINT NOT NULL,
  state INT NOT NULL,
  reason INT NULL,
  invoice_id INT UNSIGNED NOT NULL,
  UNIQUE KEY uq_payme_id (paycom_id),
  KEY idx_payme_inv (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  plan_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NULL,
  domain VARCHAR(190) NOT NULL DEFAULT '',
  status ENUM('pending','awaiting_setup','active','suspended','terminated','cancelled') NOT NULL DEFAULT 'pending',
  node_id INT UNSIGNED NULL,
  remote_user VARCHAR(100) NULL,
  remote_pass_enc TEXT NULL,
  remote_id VARCHAR(100) NULL,
  ip VARCHAR(45) NULL,
  panel_url VARCHAR(255) NULL,
  billing_months INT UNSIGNED NOT NULL DEFAULT 1,
  price DECIMAL(14,2) NOT NULL,
  next_due_at DATETIME NULL,
  auto_renew TINYINT(1) NOT NULL DEFAULT 1,
  usage_disk_mb INT UNSIGNED NOT NULL DEFAULT 0,
  usage_traffic_mb INT UNSIGNED NOT NULL DEFAULT 0,
  usage_synced_at DATETIME NULL,
  config TEXT NULL,
  note TEXT NULL,
  created_at DATETIME NOT NULL,
  activated_at DATETIME NULL,
  KEY idx_svc_user (user_id),
  KEY idx_svc_due (status, next_due_at),
  CONSTRAINT fk_svc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_svc_plan FOREIGN KEY (plan_id) REFERENCES plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS domains (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(190) NOT NULL,
  status ENUM('pending','active','expired','cancelled') NOT NULL DEFAULT 'pending',
  registrar VARCHAR(30) NOT NULL DEFAULT 'manual',
  years INT UNSIGNED NOT NULL DEFAULT 1,
  price DECIMAL(14,2) NOT NULL DEFAULT 0,
  nameservers TEXT NULL,
  registered_at DATETIME NULL,
  expires_at DATETIME NULL,
  auto_renew TINYINT(1) NOT NULL DEFAULT 0,
  epp_enc TEXT NULL,
  note TEXT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_domains_name (name),
  KEY idx_dom_user (user_id),
  CONSTRAINT fk_dom_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tasks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(40) NOT NULL,
  ref_type VARCHAR(20) NOT NULL,
  ref_id INT UNSIGNED NOT NULL,
  payload TEXT NULL,
  status ENUM('pending','done','failed','awaiting_credentials','manual') NOT NULL DEFAULT 'pending',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NULL,
  KEY idx_tasks_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tickets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  subject VARCHAR(190) NOT NULL,
  department ENUM('sales','technical','billing') NOT NULL DEFAULT 'technical',
  priority ENUM('low','normal','high') NOT NULL DEFAULT 'normal',
  status ENUM('open','answered','customer_reply','closed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  KEY idx_tk_user (user_id),
  KEY idx_tk_status (status, updated_at),
  CONSTRAINT fk_tk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  is_staff TINYINT(1) NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_tm_ticket (ticket_id),
  CONSTRAINT fk_tm_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  entity VARCHAR(40) NULL,
  entity_id INT UNSIGNED NULL,
  ip VARCHAR(45) NULL,
  meta TEXT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_audit_created (created_at),
  KEY idx_audit_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
