-- Allow reception to record verified cash collections for walk-in reservations.
ALTER TABLE payments
 MODIFY payment_method ENUM('cash','card','mobile_money','bank_transfer') NOT NULL;
