-- Platform governance and subscription history. No payment gateway is implied.
CREATE TABLE platform_admins(user_id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE platform_settings(id INTEGER PRIMARY KEY CHECK(id=1), commission_bps INTEGER CHECK(commission_bps BETWEEN 0 AND 10000));
INSERT INTO platform_settings(id,commission_bps) VALUES(1,NULL);
ALTER TABLE properties ADD COLUMN approval TEXT NOT NULL DEFAULT 'pending' CHECK(approval IN ('pending','approved','suspended'));
ALTER TABLE properties ADD COLUMN trial_ends_at TEXT;
ALTER TABLE properties ADD COLUMN subscription_ends_at TEXT;
UPDATE properties SET trial_ends_at=strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+15 days');
CREATE TABLE subscription_receipts(
 id TEXT PRIMARY KEY,property_id TEXT NOT NULL REFERENCES properties(id),
 amount INTEGER NOT NULL CHECK(amount>=0),reference TEXT NOT NULL,ends_at TEXT NOT NULL,
 recorded_by TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(property_id,reference)
);
CREATE TABLE platform_audit(
 id TEXT PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,property_id TEXT REFERENCES properties(id),
 detail TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE marketplace_commissions(
 booking_id TEXT PRIMARY KEY REFERENCES bookings(id),property_id TEXT NOT NULL REFERENCES properties(id),
 gross INTEGER NOT NULL CHECK(gross>=0),commission_bps INTEGER NOT NULL CHECK(commission_bps BETWEEN 0 AND 10000),
 platform_amount INTEGER NOT NULL CHECK(platform_amount>=0),hotel_amount INTEGER NOT NULL CHECK(hotel_amount>=0),
 kind TEXT NOT NULL CHECK(kind='trial'),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(platform_amount+hotel_amount=gross)
);
CREATE TABLE hotel_applications(
 id TEXT PRIMARY KEY,owner_user_id TEXT NOT NULL,property_id TEXT NOT NULL UNIQUE REFERENCES properties(id),
 type TEXT NOT NULL,area TEXT NOT NULL,contact TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL,website TEXT NOT NULL,description TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
