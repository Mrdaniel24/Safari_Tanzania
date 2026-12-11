-- Safari Tanzania Hotel PMS: mandatory marketplace + PMS access, 15-day trial.
-- Back up the database before applying. Existing owners receive a trial starting at migration time.
CREATE TABLE IF NOT EXISTS hotel_accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_user_id INT NOT NULL,
  account_code VARCHAR(32) NOT NULL,
  access_model ENUM('marketplace_and_pms') NOT NULL DEFAULT 'marketplace_and_pms',
  marketplace_enabled TINYINT(1) NOT NULL DEFAULT 1,
  pms_enabled TINYINT(1) NOT NULL DEFAULT 1,
  account_status ENUM('trial','active','past_due','suspended','closed') NOT NULL DEFAULT 'trial',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hotel_account_owner (owner_user_id),
  UNIQUE KEY uq_hotel_account_code (account_code),
  KEY idx_hotel_account_status (account_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  hotel_account_id BIGINT UNSIGNED NOT NULL,
  plan_code VARCHAR(40) NOT NULL DEFAULT 'pms_standard',
  plan_name VARCHAR(100) NOT NULL DEFAULT 'Hotel PMS Standard',
  billing_cycle ENUM('monthly','annual') NOT NULL DEFAULT 'monthly',
  currency CHAR(3) NOT NULL DEFAULT 'TZS',
  subscription_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  trial_started_at DATETIME NOT NULL,
  trial_ends_at DATETIME NOT NULL,
  current_period_start DATETIME DEFAULT NULL,
  current_period_end DATETIME DEFAULT NULL,
  next_billing_at DATETIME DEFAULT NULL,
  subscription_status ENUM('trialing','active','past_due','cancelled','expired') NOT NULL DEFAULT 'trialing',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hotel_subscription_account (hotel_account_id),
  KEY idx_subscription_status_due (subscription_status,next_billing_at),
  CONSTRAINT fk_hotel_subscription_account FOREIGN KEY (hotel_account_id) REFERENCES hotel_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_subscription_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  hotel_account_id BIGINT UNSIGNED NOT NULL,
  subscription_id BIGINT UNSIGNED DEFAULT NULL,
  event_type VARCHAR(60) NOT NULL,
  actor_user_id INT DEFAULT NULL,
  details JSON DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_hotel_subscription_event (hotel_account_id,created_at),
  CONSTRAINT fk_hotel_subscription_event_account FOREIGN KEY (hotel_account_id) REFERENCES hotel_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_hotel_subscription_event_subscription FOREIGN KEY (subscription_id) REFERENCES hotel_subscriptions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create one hotel account and a 15-day PMS trial for every existing hotel owner.
INSERT IGNORE INTO hotel_accounts (owner_user_id,account_code,account_status)
SELECT u.id, CONCAT('HTL-',LPAD(u.id,8,'0')),'trial'
FROM users u WHERE u.role='owner';

INSERT IGNORE INTO hotel_subscriptions
(hotel_account_id,plan_code,plan_name,billing_cycle,currency,subscription_amount,trial_started_at,trial_ends_at,subscription_status)
SELECT ha.id,'pms_standard','Hotel PMS Standard','monthly','TZS',0.00,NOW(),DATE_ADD(NOW(),INTERVAL 15 DAY),'trialing'
FROM hotel_accounts ha;

-- Record the initial trial without creating duplicate events on repeated migration runs.
INSERT INTO hotel_subscription_events (hotel_account_id,subscription_id,event_type,details)
SELECT hs.hotel_account_id,hs.id,'trial_started',JSON_OBJECT('trial_days',15,'access_model','marketplace_and_pms')
FROM hotel_subscriptions hs
WHERE NOT EXISTS (
  SELECT 1 FROM hotel_subscription_events e
  WHERE e.hotel_account_id=hs.hotel_account_id AND e.event_type='trial_started'
);
