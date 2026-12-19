CREATE TABLE room_rates (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), room_id TEXT NOT NULL REFERENCES rooms(id),
 start_date TEXT NOT NULL, end_date TEXT NOT NULL, rate INTEGER NOT NULL CHECK(rate>=0), closed INTEGER NOT NULL DEFAULT 0 CHECK(closed IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK(start_date<end_date)
);
--> statement-breakpoint
CREATE INDEX room_rates_lookup ON room_rates(property_id,room_id,start_date,end_date);
--> statement-breakpoint
CREATE TABLE suppliers (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', UNIQUE(property_id,name)
);
--> statement-breakpoint
CREATE TABLE stock_items (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), sku TEXT NOT NULL, name TEXT NOT NULL, department TEXT NOT NULL,
 unit TEXT NOT NULL, reorder_level REAL NOT NULL DEFAULT 0 CHECK(reorder_level>=0), UNIQUE(property_id,sku)
);
--> statement-breakpoint
CREATE TABLE stock_movements (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), item_id TEXT NOT NULL REFERENCES stock_items(id),
 supplier_id TEXT REFERENCES suppliers(id), quantity REAL NOT NULL CHECK(quantity<>0), unit_cost INTEGER NOT NULL DEFAULT 0 CHECK(unit_cost>=0),
 reason TEXT NOT NULL, reference TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE menu_stock_links (
 menu_id TEXT PRIMARY KEY REFERENCES menu_items(id), property_id TEXT NOT NULL REFERENCES properties(id), item_id TEXT NOT NULL REFERENCES stock_items(id),
 units REAL NOT NULL CHECK(units>0)
);
--> statement-breakpoint
CREATE TRIGGER stock_nonnegative BEFORE INSERT ON stock_movements
WHEN NEW.quantity+(SELECT COALESCE(SUM(quantity),0) FROM stock_movements WHERE item_id=NEW.item_id)<0
BEGIN SELECT RAISE(ABORT,'Insufficient stock'); END;
--> statement-breakpoint
CREATE TRIGGER consume_pos_stock AFTER INSERT ON service_orders
WHEN EXISTS(SELECT 1 FROM menu_stock_links WHERE menu_id=NEW.menu_id AND property_id=NEW.property_id)
BEGIN
 INSERT INTO stock_movements(id,property_id,item_id,quantity,reason,reference)
 SELECT NEW.id||'-pos',NEW.property_id,item_id,-units*NEW.quantity,'POS consumption',NEW.id FROM menu_stock_links WHERE menu_id=NEW.menu_id AND property_id=NEW.property_id;
END;
--> statement-breakpoint
CREATE INDEX stock_movements_item ON stock_movements(property_id,item_id);
--> statement-breakpoint
CREATE TABLE night_audits (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id), business_date TEXT NOT NULL,
 room_receipts INTEGER NOT NULL, pos_receipts INTEGER NOT NULL, expenses INTEGER NOT NULL,
 expected_cash INTEGER NOT NULL, counted_cash INTEGER NOT NULL, unresolved_arrivals INTEGER NOT NULL,
 due_departures INTEGER NOT NULL, open_orders INTEGER NOT NULL, note TEXT NOT NULL,
 closed_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(property_id,business_date)
);
