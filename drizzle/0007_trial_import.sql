ALTER TABLE bookings ADD COLUMN legacy_reference TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN legacy_status TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN legacy_payment_status TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN legacy_room_number TEXT;
