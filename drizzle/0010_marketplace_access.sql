CREATE TRIGGER public_booking_access BEFORE INSERT ON bookings
WHEN NEW.hold_state='pending' AND NOT EXISTS (
 SELECT 1 FROM properties p WHERE p.id=NEW.property_id AND
 (p.training=1 OR (p.approval='approved' AND MAX(COALESCE(p.trial_ends_at,''),COALESCE(p.subscription_ends_at,''))>strftime('%Y-%m-%dT%H:%M:%fZ','now')))
)
BEGIN SELECT RAISE(ABORT,'Room is not available'); END;
