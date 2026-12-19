CREATE TABLE properties (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE members (
 property_id TEXT NOT NULL REFERENCES properties(id),
 user_id TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','manager','receptionist','housekeeping','cashier')),
 PRIMARY KEY(property_id,user_id)
);
--> statement-breakpoint
CREATE TABLE invitations (
 property_id TEXT NOT NULL REFERENCES properties(id), email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('manager','receptionist','housekeeping','cashier')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(property_id,email)
);
--> statement-breakpoint
CREATE TABLE rooms (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), number TEXT NOT NULL, type TEXT NOT NULL, rate INTEGER NOT NULL CHECK(rate>=0),
 status TEXT NOT NULL DEFAULT 'Available' CHECK(status IN ('Available','Occupied','Dirty','Cleaning','Maintenance')),
 UNIQUE(property_id,number)
);
--> statement-breakpoint
CREATE TABLE guests (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE bookings (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), room_id TEXT NOT NULL REFERENCES rooms(id), guest_id TEXT NOT NULL REFERENCES guests(id),
 arrival TEXT NOT NULL, departure TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(status IN ('Confirmed','Checked in','Checked out','Cancelled')),
 total INTEGER NOT NULL CHECK(total>=0), source TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK(arrival<departure)
);
--> statement-breakpoint
CREATE TABLE payments (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), booking_id TEXT NOT NULL REFERENCES bookings(id),
 amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, reference TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(property_id,booking_id,reference)
);
--> statement-breakpoint
CREATE TRIGGER prevent_room_overlap BEFORE INSERT ON bookings
WHEN EXISTS(SELECT 1 FROM bookings b WHERE b.room_id=NEW.room_id AND b.status IN ('Confirmed','Checked in') AND b.arrival<NEW.departure AND b.departure>NEW.arrival)
BEGIN SELECT RAISE(ABORT,'Room already reserved for these dates'); END;
--> statement-breakpoint
CREATE TRIGGER prevent_excess_payment BEFORE INSERT ON payments
WHEN NEW.amount+(SELECT COALESCE(SUM(amount),0) FROM payments WHERE booking_id=NEW.booking_id)>(SELECT total FROM bookings WHERE id=NEW.booking_id)
BEGIN SELECT RAISE(ABORT,'Payment exceeds balance'); END;
--> statement-breakpoint
CREATE INDEX bookings_property_date ON bookings(property_id,arrival,departure);
--> statement-breakpoint
CREATE INDEX payments_property_booking ON payments(property_id,booking_id);
--> statement-breakpoint
CREATE TRIGGER checked_in_room BEFORE UPDATE OF status ON bookings
WHEN NEW.status='Checked in' AND OLD.status='Confirmed' AND (SELECT status FROM rooms WHERE id=NEW.room_id)<>'Available'
BEGIN SELECT RAISE(ABORT,'Room is not available'); END;
--> statement-breakpoint
CREATE TRIGGER occupy_room AFTER UPDATE OF status ON bookings
WHEN NEW.status='Checked in' AND OLD.status='Confirmed'
BEGIN UPDATE rooms SET status='Occupied' WHERE id=NEW.room_id; END;
--> statement-breakpoint
CREATE TRIGGER checkout_paid BEFORE UPDATE OF status ON bookings
WHEN NEW.status='Checked out' AND OLD.status='Checked in' AND (SELECT COALESCE(SUM(amount),0) FROM payments WHERE booking_id=NEW.id)<NEW.total
BEGIN SELECT RAISE(ABORT,'Guest balance is outstanding'); END;
--> statement-breakpoint
CREATE TRIGGER dirty_room AFTER UPDATE OF status ON bookings
WHEN NEW.status='Checked out' AND OLD.status='Checked in'
BEGIN UPDATE rooms SET status='Dirty' WHERE id=NEW.room_id; END;
