CREATE TABLE menu_items (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), name TEXT NOT NULL, category TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>0), active INTEGER NOT NULL DEFAULT 1, UNIQUE(property_id,name)
);
--> statement-breakpoint
CREATE TABLE service_orders (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), menu_id TEXT NOT NULL REFERENCES menu_items(id),
 booking_id TEXT REFERENCES bookings(id), item_name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0),
 unit_price INTEGER NOT NULL CHECK(unit_price>0), total INTEGER NOT NULL CHECK(total>0), outlet TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','Paid')), payment_method TEXT, payment_reference TEXT, paid_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE expenses (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), expense_date TEXT NOT NULL, category TEXT NOT NULL,
 description TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, reference TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE housekeeping_tasks (
 room_id TEXT PRIMARY KEY REFERENCES rooms(id), property_id TEXT NOT NULL REFERENCES properties(id), assigned_to TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TRIGGER checkout_service_paid BEFORE UPDATE OF status ON bookings
WHEN NEW.status='Checked out' AND OLD.status='Checked in' AND EXISTS(SELECT 1 FROM service_orders WHERE booking_id=NEW.id AND status='Open')
BEGIN SELECT RAISE(ABORT,'Room service balance is outstanding'); END;
--> statement-breakpoint
CREATE TRIGGER active_room_service BEFORE INSERT ON service_orders
WHEN NEW.booking_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bookings WHERE id=NEW.booking_id AND property_id=NEW.property_id AND status='Checked in')
BEGIN SELECT RAISE(ABORT,'Room service requires an active stay'); END;
--> statement-breakpoint
CREATE INDEX service_orders_property ON service_orders(property_id,created_at);
--> statement-breakpoint
CREATE INDEX expenses_property_date ON expenses(property_id,expense_date);
