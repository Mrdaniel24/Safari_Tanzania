-- Safari Tanzania PMS expansion: physical rooms, guest profiles, walk-ins,
-- restaurant POS, expenses, accounting periods and property staff permissions.
-- BACK UP DATABASE FIRST. Apply after the two 20261211 PMS migrations.

CREATE TABLE IF NOT EXISTS hotel_room_units (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 room_id INT NOT NULL,
 room_number VARCHAR(30) NOT NULL,
 floor_label VARCHAR(50) DEFAULT NULL,
 unit_status ENUM('available','occupied','dirty','cleaning','maintenance') NOT NULL DEFAULT 'available',
 notes TEXT DEFAULT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 UNIQUE KEY uq_room_unit_number(room_id,room_number),
 KEY idx_room_unit_status(room_id,unit_status),
 CONSTRAINT fk_room_unit_room FOREIGN KEY(room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_guests (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 full_name VARCHAR(150) NOT NULL,
 email VARCHAR(190) DEFAULT NULL,
 phone VARCHAR(40) DEFAULT NULL,
 nationality VARCHAR(80) DEFAULT NULL,
 id_type ENUM('national_id','passport','driving_licence','other') DEFAULT NULL,
 id_number VARCHAR(100) DEFAULT NULL,
 address TEXT DEFAULT NULL,
 notes TEXT DEFAULT NULL,
 created_by INT NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 KEY idx_hotel_guest_property(accommodation_id,full_name),
 KEY idx_hotel_guest_phone(phone),
 CONSTRAINT fk_hotel_guest_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE bookings
 MODIFY traveler_id INT(11) DEFAULT NULL,
 ADD COLUMN guest_profile_id BIGINT UNSIGNED DEFAULT NULL,
 ADD COLUMN booking_channel ENUM('marketplace','hotel_website','walk_in','phone','manual') NOT NULL DEFAULT 'marketplace',
 ADD COLUMN assigned_unit_id BIGINT UNSIGNED DEFAULT NULL,
 ADD KEY idx_booking_guest_profile(guest_profile_id),
 ADD KEY idx_booking_unit(assigned_unit_id);

ALTER TABLE bookings
 ADD CONSTRAINT fk_booking_guest_profile FOREIGN KEY(guest_profile_id) REFERENCES hotel_guests(id) ON DELETE SET NULL,
 ADD CONSTRAINT fk_booking_assigned_unit FOREIGN KEY(assigned_unit_id) REFERENCES hotel_room_units(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS hotel_pos_categories (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 category_name VARCHAR(100) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 UNIQUE KEY uq_pos_category(accommodation_id,category_name),
 CONSTRAINT fk_pos_category_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_pos_items (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 category_id BIGINT UNSIGNED DEFAULT NULL,
 item_name VARCHAR(150) NOT NULL,
 item_description VARCHAR(255) DEFAULT NULL,
 unit_price DECIMAL(12,2) NOT NULL,
 stock_quantity DECIMAL(12,2) DEFAULT NULL,
 track_stock TINYINT(1) NOT NULL DEFAULT 0,
 is_available TINYINT(1) NOT NULL DEFAULT 1,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 KEY idx_pos_item_property(accommodation_id,is_available),
 CONSTRAINT fk_pos_item_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE,
 CONSTRAINT fk_pos_item_category FOREIGN KEY(category_id) REFERENCES hotel_pos_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_pos_orders (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 order_number VARCHAR(40) NOT NULL,
 guest_profile_id BIGINT UNSIGNED DEFAULT NULL,
 booking_id INT DEFAULT NULL,
 order_type ENUM('restaurant','room_service','bar','other') NOT NULL DEFAULT 'restaurant',
 order_status ENUM('open','paid','void') NOT NULL DEFAULT 'open',
 payment_method ENUM('cash','mobile_money','card','bank_transfer','room_charge') DEFAULT NULL,
 subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
 tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 notes TEXT DEFAULT NULL,
 served_by INT NOT NULL,
 paid_at DATETIME DEFAULT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 UNIQUE KEY uq_pos_order_number(accommodation_id,order_number),
 KEY idx_pos_order_property_date(accommodation_id,created_at),
 CONSTRAINT fk_pos_order_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE,
 CONSTRAINT fk_pos_order_guest FOREIGN KEY(guest_profile_id) REFERENCES hotel_guests(id) ON DELETE SET NULL,
 CONSTRAINT fk_pos_order_booking FOREIGN KEY(booking_id) REFERENCES bookings(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_pos_order_items (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 order_id BIGINT UNSIGNED NOT NULL,
 item_id BIGINT UNSIGNED DEFAULT NULL,
 item_name_snapshot VARCHAR(150) NOT NULL,
 quantity DECIMAL(10,2) NOT NULL,
 unit_price DECIMAL(12,2) NOT NULL,
 line_total DECIMAL(12,2) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 KEY idx_pos_line_order(order_id),
 CONSTRAINT fk_pos_line_order FOREIGN KEY(order_id) REFERENCES hotel_pos_orders(id) ON DELETE CASCADE,
 CONSTRAINT fk_pos_line_item FOREIGN KEY(item_id) REFERENCES hotel_pos_items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_expenses (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 expense_date DATE NOT NULL,
 category VARCHAR(100) NOT NULL,
 description VARCHAR(255) NOT NULL,
 amount DECIMAL(12,2) NOT NULL,
 payment_method ENUM('cash','mobile_money','card','bank_transfer') NOT NULL DEFAULT 'cash',
 reference_number VARCHAR(100) DEFAULT NULL,
 recorded_by INT NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 KEY idx_expense_property_date(accommodation_id,expense_date),
 CONSTRAINT fk_expense_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_staff_roles (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 role_name VARCHAR(80) NOT NULL,
 permissions JSON NOT NULL,
 is_system_role TINYINT(1) NOT NULL DEFAULT 0,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 UNIQUE KEY uq_staff_role_property(accommodation_id,role_name),
 CONSTRAINT fk_staff_role_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hotel_staff_assignments (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 accommodation_id INT NOT NULL,
 worker_id INT NOT NULL,
 role_id BIGINT UNSIGNED NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id),
 UNIQUE KEY uq_staff_property_worker(accommodation_id,worker_id),
 CONSTRAINT fk_staff_assignment_property FOREIGN KEY(accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE,
 CONSTRAINT fk_staff_assignment_worker FOREIGN KEY(worker_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT fk_staff_assignment_role FOREIGN KEY(role_id) REFERENCES hotel_staff_roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create common role templates for every currently registered property.
INSERT IGNORE INTO hotel_staff_roles(accommodation_id,role_name,permissions,is_system_role)
SELECT a.id,'Receptionist',JSON_OBJECT('front_desk',true,'guests',true,'bookings',true,'room_status',true,'pos',false,'expenses',false,'reports',false,'staff',false),1 FROM accommodations a;
INSERT IGNORE INTO hotel_staff_roles(accommodation_id,role_name,permissions,is_system_role)
SELECT a.id,'Housekeeping',JSON_OBJECT('front_desk',false,'guests',false,'bookings',false,'room_status',true,'housekeeping',true,'pos',false,'expenses',false,'reports',false,'staff',false),1 FROM accommodations a;
INSERT IGNORE INTO hotel_staff_roles(accommodation_id,role_name,permissions,is_system_role)
SELECT a.id,'Restaurant Staff',JSON_OBJECT('front_desk',false,'guests',false,'bookings',false,'room_status',false,'pos',true,'expenses',false,'reports',false,'staff',false),1 FROM accommodations a;
INSERT IGNORE INTO hotel_staff_roles(accommodation_id,role_name,permissions,is_system_role)
SELECT a.id,'Accountant',JSON_OBJECT('front_desk',false,'guests',false,'bookings',false,'room_status',false,'pos',true,'expenses',true,'reports',true,'staff',false),1 FROM accommodations a;
INSERT IGNORE INTO hotel_staff_roles(accommodation_id,role_name,permissions,is_system_role)
SELECT a.id,'Hotel Manager',JSON_OBJECT('front_desk',true,'guests',true,'bookings',true,'room_status',true,'housekeeping',true,'pos',true,'expenses',true,'reports',true,'staff',true),1 FROM accommodations a;
