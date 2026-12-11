-- Safari Tanzania schema. Import into an empty MySQL or MariaDB database.
SET NAMES utf8mb4;

CREATE TABLE `accommodations` (
  `id` int(11) NOT NULL,
  `owner_id` int(11) NOT NULL,
  `accommodation_type` enum('guest_house','lodge','hotel') DEFAULT NULL,
  `name` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `location` varchar(150) NOT NULL,
  `region` varchar(100) DEFAULT NULL,
  `district` varchar(120) DEFAULT NULL,
  `ward_area` varchar(150) DEFAULT NULL,
  `area_other` varchar(150) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `rating` decimal(2,1) DEFAULT 0.0,
  `image_url` varchar(500) DEFAULT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `accommodation_amenities` (
  `id` int(11) NOT NULL,
  `accommodation_id` int(11) NOT NULL,
  `amenity_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `accommodation_images` (
  `id` int(11) NOT NULL,
  `accommodation_id` int(11) NOT NULL,
  `image_path` varchar(500) NOT NULL,
  `original_name` varchar(255) DEFAULT NULL,
  `is_cover` tinyint(1) NOT NULL DEFAULT 0,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `accommodation_services` (
  `id` int(11) NOT NULL,
  `accommodation_id` int(11) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` text DEFAULT NULL,
  `price` decimal(10,2) DEFAULT NULL,
  `is_visible` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `accommodation_workers` (
  `id` int(11) NOT NULL,
  `accommodation_id` int(11) NOT NULL,
  `worker_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `activity_logs` (
  `id` int(11) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `action` varchar(255) NOT NULL,
  `meta` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meta`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `admin_logs` (
  `id` int(11) NOT NULL,
  `admin_id` int(11) NOT NULL,
  `action` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `amenities` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `bookings` (
  `id` int(11) NOT NULL,
  `traveler_id` int(11) NOT NULL,
  `accommodation_id` int(11) DEFAULT NULL,
  `room_id` int(11) NOT NULL,
  `check_in` date NOT NULL,
  `check_out` date NOT NULL,
  `nights` int(11) DEFAULT NULL,
  `guests` int(11) NOT NULL DEFAULT 1,
  `total_price` decimal(10,2) NOT NULL,
  `booking_status` enum('confirmed','cancelled','completed') NOT NULL DEFAULT 'confirmed',
  `payment_status` enum('pending','paid','failed') NOT NULL DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `booking_items` (
  `id` int(11) NOT NULL,
  `booking_id` int(11) NOT NULL,
  `room_id` int(11) NOT NULL,
  `rooms_booked` int(11) NOT NULL DEFAULT 1,
  `price_per_room` decimal(10,2) NOT NULL,
  `subtotal` decimal(12,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `notifications` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `type` varchar(80) NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`payload`)),
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `owner_verifications` (
  `id` int(11) NOT NULL,
  `owner_id` int(11) NOT NULL,
  `business_name` varchar(150) NOT NULL,
  `property_type` enum('guest_house','lodge','hotel') NOT NULL,
  `registration_number` varchar(100) NOT NULL,
  `business_address` varchar(255) NOT NULL,
  `document_path` varchar(500) NOT NULL,
  `document_name` varchar(255) NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `admin_notes` text DEFAULT NULL,
  `submitted_at` timestamp NULL DEFAULT current_timestamp(),
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payments` (
  `id` int(11) NOT NULL,
  `booking_id` int(11) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `payment_method` enum('cash','card','mobile_money','bank_transfer') NOT NULL,
  `transaction_reference` varchar(150) DEFAULT NULL,
  `payment_status` enum('success','failed') NOT NULL DEFAULT 'success',
  `paid_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `platform_settings` (
  `key` varchar(100) NOT NULL,
  `value` text DEFAULT NULL,
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `rooms` (
  `id` int(11) NOT NULL,
  `accommodation_id` int(11) NOT NULL,
  `room_type` varchar(100) NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `capacity` int(11) NOT NULL DEFAULT 1,
  `total_rooms` int(11) NOT NULL DEFAULT 1,
  `room_amenities` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `room_rate_calendar` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(11) NOT NULL,
  `rate_date` date NOT NULL,
  `price` decimal(12,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_room_rate_date` (`room_id`,`rate_date`),
  KEY `idx_rate_date` (`rate_date`),
  CONSTRAINT `fk_room_rate_calendar_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_room_rate_positive` CHECK (`price` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `room_images` (
  `id` int(11) NOT NULL,
  `room_id` int(11) NOT NULL,
  `image_path` varchar(500) NOT NULL,
  `original_name` varchar(255) DEFAULT NULL,
  `is_cover` tinyint(1) NOT NULL DEFAULT 0,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `room_inventory` (
  `id` int(11) NOT NULL,
  `room_id` int(11) NOT NULL,
  `inventory_date` date NOT NULL,
  `booked_rooms` int(11) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `security_events` (
  `id` bigint(20) NOT NULL,
  `user_id` bigint(20) DEFAULT NULL,
  `event_type` varchar(100) NOT NULL,
  `meta` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meta`)),
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `service_images` (
  `id` int(11) NOT NULL,
  `service_id` int(11) NOT NULL,
  `image_path` varchar(500) NOT NULL,
  `original_name` varchar(255) DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `id` int(11) NOT NULL,
  `full_name` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `password` varchar(255) NOT NULL,
  `role` enum('traveler','owner','admin','worker') NOT NULL DEFAULT 'traveler',
  `owner_id` int(11) DEFAULT NULL,
  `status` enum('active','suspended') NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `accommodations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_acc_owner` (`owner_id`);

ALTER TABLE `accommodation_amenities`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uniq_acc_amenity` (`accommodation_id`,`amenity_id`),
  ADD KEY `fk_aa_amenity` (`amenity_id`);

ALTER TABLE `accommodation_images`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_acc_image_acc` (`accommodation_id`);

ALTER TABLE `accommodation_services`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_service_acc` (`accommodation_id`);

ALTER TABLE `accommodation_workers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uniq_acc_worker` (`accommodation_id`,`worker_id`),
  ADD KEY `fk_aw_worker` (`worker_id`);

ALTER TABLE `activity_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_activity_user` (`user_id`);

ALTER TABLE `admin_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_log_admin` (`admin_id`);

ALTER TABLE `amenities`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`);

ALTER TABLE `bookings`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_book_user` (`traveler_id`),
  ADD KEY `fk_book_room` (`room_id`);

ALTER TABLE `booking_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_bi_booking` (`booking_id`),
  ADD KEY `fk_bi_room` (`room_id`);

ALTER TABLE `notifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_notif_user` (`user_id`);

ALTER TABLE `owner_verifications`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `owner_id` (`owner_id`);

ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_pay_book` (`booking_id`);

ALTER TABLE `platform_settings`
  ADD PRIMARY KEY (`key`);

ALTER TABLE `rooms`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_room_acc` (`accommodation_id`);

ALTER TABLE `room_images`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_room_image_room` (`room_id`);

ALTER TABLE `room_inventory`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uniq_room_date` (`room_id`,`inventory_date`);

ALTER TABLE `security_events`
  ADD PRIMARY KEY (`id`);

ALTER TABLE `service_images`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_service_image_service` (`service_id`);

ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `fk_user_owner` (`owner_id`);

ALTER TABLE `accommodations`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `accommodation_amenities`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `accommodation_images`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `accommodation_services`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `accommodation_workers`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `activity_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `admin_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `amenities`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `bookings`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `booking_items`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `notifications`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `owner_verifications`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `payments`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `rooms`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `room_images`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `room_inventory`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `security_events`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT;

ALTER TABLE `service_images`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `users`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `accommodations`
  ADD CONSTRAINT `fk_acc_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

ALTER TABLE `accommodation_amenities`
  ADD CONSTRAINT `fk_aa_acc` FOREIGN KEY (`accommodation_id`) REFERENCES `accommodations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_aa_amenity` FOREIGN KEY (`amenity_id`) REFERENCES `amenities` (`id`) ON DELETE CASCADE;

ALTER TABLE `accommodation_images`
  ADD CONSTRAINT `fk_acc_image_acc` FOREIGN KEY (`accommodation_id`) REFERENCES `accommodations` (`id`) ON DELETE CASCADE;

ALTER TABLE `accommodation_services`
  ADD CONSTRAINT `fk_service_acc` FOREIGN KEY (`accommodation_id`) REFERENCES `accommodations` (`id`) ON DELETE CASCADE;

ALTER TABLE `accommodation_workers`
  ADD CONSTRAINT `fk_aw_acc` FOREIGN KEY (`accommodation_id`) REFERENCES `accommodations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_aw_worker` FOREIGN KEY (`worker_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

ALTER TABLE `activity_logs`
  ADD CONSTRAINT `fk_activity_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

ALTER TABLE `admin_logs`
  ADD CONSTRAINT `fk_log_admin` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

ALTER TABLE `bookings`
  ADD CONSTRAINT `fk_book_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_book_user` FOREIGN KEY (`traveler_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

ALTER TABLE `booking_items`
  ADD CONSTRAINT `fk_bi_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_bi_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE;

ALTER TABLE `notifications`
  ADD CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

ALTER TABLE `owner_verifications`
  ADD CONSTRAINT `fk_owner_verification_user` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

ALTER TABLE `payments`
  ADD CONSTRAINT `fk_pay_book` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE;

ALTER TABLE `rooms`
  ADD CONSTRAINT `fk_room_acc` FOREIGN KEY (`accommodation_id`) REFERENCES `accommodations` (`id`) ON DELETE CASCADE;

ALTER TABLE `room_images`
  ADD CONSTRAINT `fk_room_image_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE;

ALTER TABLE `room_inventory`
  ADD CONSTRAINT `fk_ri_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE;

ALTER TABLE `service_images`
  ADD CONSTRAINT `fk_service_image_service` FOREIGN KEY (`service_id`) REFERENCES `accommodation_services` (`id`) ON DELETE CASCADE;

ALTER TABLE `users`
  ADD CONSTRAINT `fk_user_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;


-- Hotel tenant accounts and 15-day PMS trial (also available as a migration).
CREATE TABLE `hotel_accounts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `owner_user_id` int(11) NOT NULL,
  `account_code` varchar(32) NOT NULL,
  `access_model` enum('marketplace_and_pms') NOT NULL DEFAULT 'marketplace_and_pms',
  `marketplace_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `pms_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `account_status` enum('trial','active','past_due','suspended','closed') NOT NULL DEFAULT 'trial',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`), UNIQUE KEY `uq_hotel_account_owner` (`owner_user_id`),
  UNIQUE KEY `uq_hotel_account_code` (`account_code`), KEY `idx_hotel_account_status` (`account_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `hotel_subscriptions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `hotel_account_id` bigint(20) unsigned NOT NULL,
  `plan_code` varchar(40) NOT NULL DEFAULT 'pms_standard',
  `plan_name` varchar(100) NOT NULL DEFAULT 'Hotel PMS Standard',
  `billing_cycle` enum('monthly','annual') NOT NULL DEFAULT 'monthly',
  `currency` char(3) NOT NULL DEFAULT 'TZS',
  `subscription_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `trial_started_at` datetime NOT NULL,
  `trial_ends_at` datetime NOT NULL,
  `current_period_start` datetime DEFAULT NULL,
  `current_period_end` datetime DEFAULT NULL,
  `next_billing_at` datetime DEFAULT NULL,
  `subscription_status` enum('trialing','active','past_due','cancelled','expired') NOT NULL DEFAULT 'trialing',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`), UNIQUE KEY `uq_hotel_subscription_account` (`hotel_account_id`),
  KEY `idx_subscription_status_due` (`subscription_status`,`next_billing_at`),
  CONSTRAINT `fk_hotel_subscription_account` FOREIGN KEY (`hotel_account_id`) REFERENCES `hotel_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `hotel_subscription_events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `hotel_account_id` bigint(20) unsigned NOT NULL,
  `subscription_id` bigint(20) unsigned DEFAULT NULL,
  `event_type` varchar(60) NOT NULL,
  `actor_user_id` int(11) DEFAULT NULL,
  `details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`details`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`), KEY `idx_hotel_subscription_event` (`hotel_account_id`,`created_at`),
  CONSTRAINT `fk_hotel_subscription_event_account` FOREIGN KEY (`hotel_account_id`) REFERENCES `hotel_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hotel_subscription_event_subscription` FOREIGN KEY (`subscription_id`) REFERENCES `hotel_subscriptions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Hotel PMS front desk and housekeeping operations (also available as a migration).
ALTER TABLE `bookings`
  ADD COLUMN `stay_status` enum('not_arrived','checked_in','checked_out','no_show') NOT NULL DEFAULT 'not_arrived',
  ADD COLUMN `actual_check_in_at` datetime DEFAULT NULL,
  ADD COLUMN `actual_check_out_at` datetime DEFAULT NULL,
  ADD COLUMN `checked_in_by` int(11) DEFAULT NULL,
  ADD COLUMN `checked_out_by` int(11) DEFAULT NULL,
  ADD KEY `idx_booking_stay_status` (`stay_status`);

CREATE TABLE `housekeeping_tasks` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `accommodation_id` int(11) NOT NULL,
  `room_id` int(11) DEFAULT NULL,
  `booking_id` int(11) DEFAULT NULL,
  `assigned_worker_id` int(11) DEFAULT NULL,
  `task_type` enum('cleaning','inspection','maintenance','linen_change','other') NOT NULL DEFAULT 'cleaning',
  `priority` enum('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  `task_status` enum('pending','in_progress','completed','cancelled') NOT NULL DEFAULT 'pending',
  `description` text DEFAULT NULL,
  `due_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_by` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_housekeeping_property_status` (`accommodation_id`,`task_status`),
  KEY `idx_housekeeping_worker_status` (`assigned_worker_id`,`task_status`),
  KEY `idx_housekeeping_room` (`room_id`),
  CONSTRAINT `fk_housekeeping_property` FOREIGN KEY (`accommodation_id`) REFERENCES `accommodations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_housekeeping_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_housekeeping_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Full hotel PMS expansion (existing databases: use sql/migrations/20261212_hotel_pms_full_operations.sql).
CREATE TABLE `hotel_room_units` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`room_id` int(11) NOT NULL,`room_number` varchar(30) NOT NULL,`floor_label` varchar(50) DEFAULT NULL,
 `unit_status` enum('available','occupied','dirty','cleaning','maintenance') NOT NULL DEFAULT 'available',`notes` text DEFAULT NULL,
 `created_at` timestamp NOT NULL DEFAULT current_timestamp(),`updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
 PRIMARY KEY(`id`),UNIQUE KEY `uq_room_unit_number`(`room_id`,`room_number`),KEY `idx_room_unit_status`(`room_id`,`unit_status`),
 CONSTRAINT `fk_room_unit_room` FOREIGN KEY(`room_id`) REFERENCES `rooms`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_guests` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`full_name` varchar(150) NOT NULL,`email` varchar(190) DEFAULT NULL,`phone` varchar(40) DEFAULT NULL,
 `nationality` varchar(80) DEFAULT NULL,`id_type` enum('national_id','passport','driving_licence','other') DEFAULT NULL,`id_number` varchar(100) DEFAULT NULL,`address` text DEFAULT NULL,`notes` text DEFAULT NULL,`created_by` int(11) NOT NULL,
 `created_at` timestamp NOT NULL DEFAULT current_timestamp(),`updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
 PRIMARY KEY(`id`),KEY `idx_hotel_guest_property`(`accommodation_id`,`full_name`),KEY `idx_hotel_guest_phone`(`phone`),
 CONSTRAINT `fk_hotel_guest_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE `bookings` MODIFY `traveler_id` int(11) DEFAULT NULL,
 ADD COLUMN `guest_profile_id` bigint(20) unsigned DEFAULT NULL,
 ADD COLUMN `booking_channel` enum('marketplace','hotel_website','walk_in','phone','manual') NOT NULL DEFAULT 'marketplace',
 ADD COLUMN `assigned_unit_id` bigint(20) unsigned DEFAULT NULL,
 ADD KEY `idx_booking_guest_profile`(`guest_profile_id`),ADD KEY `idx_booking_unit`(`assigned_unit_id`),
 ADD CONSTRAINT `fk_booking_guest_profile` FOREIGN KEY(`guest_profile_id`) REFERENCES `hotel_guests`(`id`) ON DELETE SET NULL,
 ADD CONSTRAINT `fk_booking_assigned_unit` FOREIGN KEY(`assigned_unit_id`) REFERENCES `hotel_room_units`(`id`) ON DELETE SET NULL;
CREATE TABLE `hotel_pos_categories` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`category_name` varchar(100) NOT NULL,`created_at` timestamp NOT NULL DEFAULT current_timestamp(),
 PRIMARY KEY(`id`),UNIQUE KEY `uq_pos_category`(`accommodation_id`,`category_name`),
 CONSTRAINT `fk_pos_category_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_pos_items` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`category_id` bigint(20) unsigned DEFAULT NULL,`item_name` varchar(150) NOT NULL,`item_description` varchar(255) DEFAULT NULL,
 `unit_price` decimal(12,2) NOT NULL,`stock_quantity` decimal(12,2) DEFAULT NULL,`track_stock` tinyint(1) NOT NULL DEFAULT 0,`is_available` tinyint(1) NOT NULL DEFAULT 1,
 `created_at` timestamp NOT NULL DEFAULT current_timestamp(),`updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
 PRIMARY KEY(`id`),KEY `idx_pos_item_property`(`accommodation_id`,`is_available`),
 CONSTRAINT `fk_pos_item_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE,
 CONSTRAINT `fk_pos_item_category` FOREIGN KEY(`category_id`) REFERENCES `hotel_pos_categories`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_pos_orders` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`order_number` varchar(40) NOT NULL,`guest_profile_id` bigint(20) unsigned DEFAULT NULL,`booking_id` int(11) DEFAULT NULL,
 `order_type` enum('restaurant','room_service','bar','other') NOT NULL DEFAULT 'restaurant',`order_status` enum('open','paid','void') NOT NULL DEFAULT 'open',
 `payment_method` enum('cash','mobile_money','card','bank_transfer','room_charge') DEFAULT NULL,`subtotal` decimal(12,2) NOT NULL DEFAULT 0,`tax_amount` decimal(12,2) NOT NULL DEFAULT 0,`total_amount` decimal(12,2) NOT NULL DEFAULT 0,
 `notes` text DEFAULT NULL,`served_by` int(11) NOT NULL,`paid_at` datetime DEFAULT NULL,`created_at` timestamp NOT NULL DEFAULT current_timestamp(),
 PRIMARY KEY(`id`),UNIQUE KEY `uq_pos_order_number`(`accommodation_id`,`order_number`),KEY `idx_pos_order_property_date`(`accommodation_id`,`created_at`),
 CONSTRAINT `fk_pos_order_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE,
 CONSTRAINT `fk_pos_order_guest` FOREIGN KEY(`guest_profile_id`) REFERENCES `hotel_guests`(`id`) ON DELETE SET NULL,
 CONSTRAINT `fk_pos_order_booking` FOREIGN KEY(`booking_id`) REFERENCES `bookings`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_pos_order_items` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`order_id` bigint(20) unsigned NOT NULL,`item_id` bigint(20) unsigned DEFAULT NULL,`item_name_snapshot` varchar(150) NOT NULL,`quantity` decimal(10,2) NOT NULL,`unit_price` decimal(12,2) NOT NULL,`line_total` decimal(12,2) NOT NULL,`created_at` timestamp NOT NULL DEFAULT current_timestamp(),
 PRIMARY KEY(`id`),KEY `idx_pos_line_order`(`order_id`),
 CONSTRAINT `fk_pos_line_order` FOREIGN KEY(`order_id`) REFERENCES `hotel_pos_orders`(`id`) ON DELETE CASCADE,
 CONSTRAINT `fk_pos_line_item` FOREIGN KEY(`item_id`) REFERENCES `hotel_pos_items`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_expenses` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`expense_date` date NOT NULL,`category` varchar(100) NOT NULL,`description` varchar(255) NOT NULL,`amount` decimal(12,2) NOT NULL,
 `payment_method` enum('cash','mobile_money','card','bank_transfer') NOT NULL DEFAULT 'cash',`reference_number` varchar(100) DEFAULT NULL,`recorded_by` int(11) NOT NULL,`created_at` timestamp NOT NULL DEFAULT current_timestamp(),
 PRIMARY KEY(`id`),KEY `idx_expense_property_date`(`accommodation_id`,`expense_date`),
 CONSTRAINT `fk_expense_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_staff_roles` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`role_name` varchar(80) NOT NULL,`permissions` json NOT NULL,`is_system_role` tinyint(1) NOT NULL DEFAULT 0,`created_at` timestamp NOT NULL DEFAULT current_timestamp(),
 PRIMARY KEY(`id`),UNIQUE KEY `uq_staff_role_property`(`accommodation_id`,`role_name`),
 CONSTRAINT `fk_staff_role_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `hotel_staff_assignments` (
 `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,`accommodation_id` int(11) NOT NULL,`worker_id` int(11) NOT NULL,`role_id` bigint(20) unsigned NOT NULL,`created_at` timestamp NOT NULL DEFAULT current_timestamp(),
 PRIMARY KEY(`id`),UNIQUE KEY `uq_staff_property_worker`(`accommodation_id`,`worker_id`),
 CONSTRAINT `fk_staff_assignment_property` FOREIGN KEY(`accommodation_id`) REFERENCES `accommodations`(`id`) ON DELETE CASCADE,
 CONSTRAINT `fk_staff_assignment_worker` FOREIGN KEY(`worker_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
 CONSTRAINT `fk_staff_assignment_role` FOREIGN KEY(`role_id`) REFERENCES `hotel_staff_roles`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
