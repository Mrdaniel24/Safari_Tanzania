ALTER TABLE properties ADD COLUMN training INTEGER NOT NULL DEFAULT 0 CHECK(training IN (0,1));
--> statement-breakpoint
ALTER TABLE properties ADD COLUMN hold_minutes INTEGER NOT NULL DEFAULT 120 CHECK(hold_minutes BETWEEN 15 AND 1440);
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN capacity INTEGER NOT NULL DEFAULT 2 CHECK(capacity BETWEEN 1 AND 20);
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN arrival_at TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN departure_at TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN checked_in_at TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN checked_out_at TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN hold_state TEXT NOT NULL DEFAULT 'confirmed' CHECK(hold_state IN ('confirmed','pending','expired','cancelled'));
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN hold_until TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN customer_user_id TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN request_key TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN guests_count INTEGER NOT NULL DEFAULT 1 CHECK(guests_count BETWEEN 1 AND 20);
--> statement-breakpoint
CREATE UNIQUE INDEX booking_customer_request ON bookings(customer_user_id,request_key);
--> statement-breakpoint
CREATE INDEX bookings_hold_expiry ON bookings(hold_state,hold_until);
--> statement-breakpoint
CREATE INDEX bookings_room_time ON bookings(room_id,arrival_at,departure_at);
--> statement-breakpoint
DROP TRIGGER prevent_room_overlap;
--> statement-breakpoint
CREATE TRIGGER prevent_room_overlap BEFORE INSERT ON bookings
WHEN NEW.status IN ('Confirmed','Checked in') AND EXISTS (
 SELECT 1 FROM bookings b WHERE b.room_id=NEW.room_id AND b.status IN ('Confirmed','Checked in')
 AND (b.hold_state<>'pending' OR b.hold_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))
 AND COALESCE(b.arrival_at,strftime('%Y-%m-%dT%H:%M:%fZ',b.arrival||'T00:00:00+03:00'))<COALESCE(NEW.departure_at,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.departure||'T00:00:00+03:00'))
 AND COALESCE(b.departure_at,strftime('%Y-%m-%dT%H:%M:%fZ',b.departure||'T00:00:00+03:00'))>COALESCE(NEW.arrival_at,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.arrival||'T00:00:00+03:00'))
)
BEGIN SELECT RAISE(ABORT,'Room already reserved for these dates'); END;
--> statement-breakpoint
CREATE TRIGGER prevent_room_overlap_update BEFORE UPDATE OF status,arrival_at,departure_at,hold_state ON bookings
WHEN NEW.status IN ('Confirmed','Checked in') AND EXISTS (
 SELECT 1 FROM bookings b WHERE b.id<>NEW.id AND b.room_id=NEW.room_id AND b.status IN ('Confirmed','Checked in')
 AND (b.hold_state<>'pending' OR b.hold_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))
 AND COALESCE(b.arrival_at,strftime('%Y-%m-%dT%H:%M:%fZ',b.arrival||'T00:00:00+03:00'))<COALESCE(NEW.departure_at,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.departure||'T00:00:00+03:00'))
 AND COALESCE(b.departure_at,strftime('%Y-%m-%dT%H:%M:%fZ',b.departure||'T00:00:00+03:00'))>COALESCE(NEW.arrival_at,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.arrival||'T00:00:00+03:00'))
)
BEGIN SELECT RAISE(ABORT,'Room already reserved for these dates'); END;
--> statement-breakpoint
DROP TRIGGER checkout_paid;
--> statement-breakpoint
DROP TRIGGER checkout_service_paid;
--> statement-breakpoint
CREATE TRIGGER public_booking_ready BEFORE INSERT ON bookings
WHEN NEW.hold_state='pending' AND NOT EXISTS(
 SELECT 1 FROM rooms r JOIN public_listings l ON l.property_id=r.property_id
 WHERE r.id=NEW.room_id AND r.property_id=NEW.property_id AND l.published=1 AND r.capacity>=NEW.guests_count AND r.status<>'Maintenance'
 AND (NEW.arrival<>date('now','+3 hours') OR r.status='Available')
)
BEGIN SELECT RAISE(ABORT,'Room is not available'); END;
