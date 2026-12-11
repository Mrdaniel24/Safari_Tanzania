-- Hotel PMS operations: front desk stay lifecycle and housekeeping tasks.
-- Apply after hotel PMS tenant migration. Back up before applying.
ALTER TABLE bookings
  ADD COLUMN stay_status ENUM('not_arrived','checked_in','checked_out','no_show') NOT NULL DEFAULT 'not_arrived',
  ADD COLUMN actual_check_in_at DATETIME DEFAULT NULL,
  ADD COLUMN actual_check_out_at DATETIME DEFAULT NULL,
  ADD COLUMN checked_in_by INT DEFAULT NULL,
  ADD COLUMN checked_out_by INT DEFAULT NULL,
  ADD KEY idx_booking_stay_status (stay_status);

CREATE TABLE IF NOT EXISTS housekeeping_tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  accommodation_id INT NOT NULL,
  room_id INT DEFAULT NULL,
  booking_id INT DEFAULT NULL,
  assigned_worker_id INT DEFAULT NULL,
  task_type ENUM('cleaning','inspection','maintenance','linen_change','other') NOT NULL DEFAULT 'cleaning',
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  task_status ENUM('pending','in_progress','completed','cancelled') NOT NULL DEFAULT 'pending',
  description TEXT DEFAULT NULL,
  due_at DATETIME DEFAULT NULL,
  completed_at DATETIME DEFAULT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_housekeeping_property_status (accommodation_id,task_status),
  KEY idx_housekeeping_worker_status (assigned_worker_id,task_status),
  KEY idx_housekeeping_room (room_id),
  CONSTRAINT fk_housekeeping_property FOREIGN KEY (accommodation_id) REFERENCES accommodations(id) ON DELETE CASCADE,
  CONSTRAINT fk_housekeeping_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
  CONSTRAINT fk_housekeeping_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
