-- Safari Tanzania: date-specific room rates
-- Run once after backing up the database.
CREATE TABLE IF NOT EXISTS room_rate_calendar (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    room_id INT NOT NULL,
    rate_date DATE NOT NULL,
    price DECIMAL(12,2) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_room_rate_date (room_id, rate_date),
    KEY idx_rate_date (rate_date),
    CONSTRAINT fk_room_rate_calendar_room
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT chk_room_rate_positive CHECK (price > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
