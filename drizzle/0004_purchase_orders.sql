CREATE TABLE purchase_orders (
 id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id),
 supplier_id TEXT NOT NULL REFERENCES suppliers(id), item_id TEXT NOT NULL REFERENCES stock_items(id),
 quantity REAL NOT NULL CHECK(quantity>0), unit_cost INTEGER NOT NULL CHECK(unit_cost>=0),
 status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Approved','Received','Cancelled')),
 note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 approved_at TEXT
);
--> statement-breakpoint
CREATE INDEX purchase_orders_property ON purchase_orders(property_id,created_at);
--> statement-breakpoint
CREATE TABLE purchase_receipts (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES purchase_orders(id),
 quantity REAL NOT NULL CHECK(quantity>0), reference TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(order_id,reference)
);
--> statement-breakpoint
CREATE TRIGGER validate_purchase_receipt BEFORE INSERT ON purchase_receipts
WHEN NOT EXISTS (
 SELECT 1 FROM purchase_orders p
 WHERE p.id=NEW.order_id AND p.status='Approved'
 AND ROUND(NEW.quantity+COALESCE((SELECT SUM(quantity) FROM purchase_receipts WHERE order_id=p.id),0),3)<=p.quantity
)
BEGIN SELECT RAISE(ABORT,'Purchase receipt exceeds remaining quantity or order is not approved'); END;
--> statement-breakpoint
CREATE TRIGGER post_purchase_receipt AFTER INSERT ON purchase_receipts
BEGIN
 INSERT INTO stock_movements(id,property_id,item_id,supplier_id,quantity,unit_cost,reason,reference)
 SELECT NEW.id,property_id,item_id,supplier_id,NEW.quantity,unit_cost,'Purchase order receipt',NEW.reference
 FROM purchase_orders WHERE id=NEW.order_id;
 UPDATE purchase_orders SET status='Received' WHERE id=NEW.order_id
 AND ROUND((SELECT SUM(quantity) FROM purchase_receipts WHERE order_id=NEW.order_id),3)=quantity;
END;
