<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

/**
 * Create a booking with items and update room_inventory per date.
 * $items = [ ['room_id'=>int, 'rooms'=>int], ... ]
 * Returns booking id on success or throws exception on failure.
 */
function createBooking(int $travelerId, int $accommodationId, string $checkIn, string $checkOut, int $guests, array $items, string $source = 'marketplace'): int {
    global $pdo;
    $source = $source === 'hotel_website' ? 'hotel_website' : 'marketplace';

    // calculate nights
    $d1 = new DateTime($checkIn);
    $d2 = new DateTime($checkOut);
    $interval = $d1->diff($d2);
    $nights = (int)$interval->days;
    if ($d2 <= $d1) throw new InvalidArgumentException('Check-out must be after check-in');

    $today = (new DateTimeImmutable('today', new DateTimeZone('Africa/Dar_es_Salaam')))->format('Y-m-d');
    if ($checkIn < $today || $guests < 1 || !$items) {
        throw new InvalidArgumentException('Invalid booking dates, guests or rooms.');
    }
    $quantities = [];
    foreach ($items as $item) {
        $roomId = (int)($item['room_id'] ?? 0);
        $quantity = (int)($item['rooms'] ?? 0);
        if ($roomId < 1 || $quantity < 1) throw new InvalidArgumentException('Invalid room selection.');
        $quantities[$roomId] = ($quantities[$roomId] ?? 0) + $quantity;
    }

    $pdo->beginTransaction();
    try {
        $hotel = $pdo->prepare("SELECT owner_id FROM accommodations WHERE id = ? AND status = 'approved' FOR UPDATE");
        $hotel->execute([$accommodationId]);
        $ownerId = $hotel->fetchColumn();
        if ($ownerId === false) throw new InvalidArgumentException('This accommodation is unavailable.');

        // --- Final availability re-check: ensure every room has enough capacity for EVERY date ---
        // (uses MAX(booked) because we need the peak occupancy across any single date)
        $checkSql = "SELECT r.id, r.total_rooms, r.price, r.capacity,
                            COALESCE(MAX(ri.booked_rooms), 0) AS max_booked
                     FROM rooms r
                     LEFT JOIN room_inventory ri
                        ON ri.room_id = r.id AND ri.inventory_date >= :check_in AND ri.inventory_date < :check_out
                     WHERE r.accommodation_id = :acc_id
                     GROUP BY r.id, r.total_rooms, r.price, r.capacity";
        $checkStmt = $pdo->prepare($checkSql);
        $checkStmt->execute([':check_in' => $checkIn, ':check_out' => $checkOut, ':acc_id' => $accommodationId]);
        $currentInventory = [];
        foreach ($checkStmt->fetchAll() as $row) {
            $currentInventory[(int)$row['id']] = [
                'total'  => (int)$row['total_rooms'],
                'booked' => (int)$row['max_booked'],
                'price' => (float)$row['price'],
                'capacity' => (int)$row['capacity'],
            ];
        }

        $items = [];
        $total = 0;
        $capacity = 0;
        foreach ($quantities as $roomId => $roomsQty) {
            $inv = $currentInventory[$roomId] ?? null;
            if (!$inv) throw new InvalidArgumentException('Room does not belong to this accommodation.');
            if ($roomsQty > $inv['total'] - $inv['booked']) {
                throw new DomainException('A selected room type is no longer available for these dates.');
            }
            $nightlyRates = [];
            $rateStmt = $pdo->prepare('SELECT price FROM room_rate_calendar WHERE room_id = ? AND rate_date = ? LIMIT 1');
            foreach (new DatePeriod($d1, new DateInterval('P1D'), $d2) as $night) {
                $nightDate = $night->format('Y-m-d');
                $rateStmt->execute([$roomId, $nightDate]);
                $nightlyRates[] = $rateStmt->fetchColumn();
            }
            $roomSubtotal = 0.0;
            foreach ($nightlyRates as $nightRate) {
                $roomSubtotal += ($nightRate !== false ? (float)$nightRate : $inv['price']) * $roomsQty;
            }
            $averageNightly = $nights > 0 ? $roomSubtotal / ($nights * $roomsQty) : $inv['price'];
            $items[] = ['room_id' => $roomId, 'rooms' => $roomsQty, 'price' => $averageNightly, 'subtotal' => $roomSubtotal];
            $total += $roomSubtotal;
            $capacity += $inv['capacity'] * $roomsQty;
        }
        if ($guests > $capacity) throw new InvalidArgumentException('Selected rooms do not have enough space for all guests.');

        $sql = "INSERT INTO bookings (traveler_id, accommodation_id, room_id, check_in, check_out, nights, guests, total_price)
                VALUES (:traveler, :acc, :primary_room, :ci, :co, :nights, :guests, :total)";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            ':traveler' => $travelerId,
            ':acc' => $accommodationId,
            ':primary_room' => $items[0]['room_id'],
            ':ci' => $checkIn,
            ':co' => $checkOut,
            ':nights' => $nights,
            ':guests' => $guests,
            ':total' => $total,
        ]);
        $bookingId = (int)$pdo->lastInsertId();

        // insert booking items and update inventory per date
        $biSql = "INSERT INTO booking_items (booking_id, room_id, rooms_booked, price_per_room, subtotal)
                  VALUES (:booking_id, :room_id, :rooms_booked, :price, :subtotal)";
        $biStmt = $pdo->prepare($biSql);

        $invSql = "INSERT INTO room_inventory (room_id, inventory_date, booked_rooms)
                   VALUES (:room_id, :inv_date, :qty)
                   ON DUPLICATE KEY UPDATE booked_rooms = booked_rooms + :qty_update";
        $invStmt = $pdo->prepare($invSql);

        $period = new DatePeriod($d1, new DateInterval('P1D'), $d2);

        foreach ($items as $it) {
            $roomId = (int)$it['room_id'];
            $roomsQty = (int)$it['rooms'];
            $price = (float)$it['price'];
            $subtotal = (float)$it['subtotal'];

            $biStmt->execute([
                ':booking_id' => $bookingId,
                ':room_id' => $roomId,
                ':rooms_booked' => $roomsQty,
                ':price' => $price,
                ':subtotal' => $subtotal,
            ]);

            foreach ($period as $dt) {
                $date = $dt->format('Y-m-d');
                $invStmt->execute([':room_id' => $roomId, ':inv_date' => $date, ':qty' => $roomsQty, ':qty_update' => $roomsQty]);
            }
        }

        if ($ownerId) {
            $noteSql = 'INSERT INTO notifications (user_id, type, payload) VALUES (:user_id, :type, :payload)';
            $noteStmt = $pdo->prepare($noteSql);
            $payload = json_encode(['booking_id' => $bookingId, 'accommodation_id' => $accommodationId, 'check_in' => $checkIn, 'check_out' => $checkOut]);
            $noteStmt->execute([':user_id' => $ownerId, ':type' => 'new_booking', ':payload' => $payload]);
        }

        // activity log
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $actSql = 'INSERT INTO activity_logs (user_id, action, meta, ip_address) VALUES (:user_id, :action, :meta, :ip)';
        $actStmt = $pdo->prepare($actSql);
        $actStmt->execute([
            ':user_id' => $travelerId,
            ':action' => 'create_booking',
            ':meta' => json_encode(['booking_id' => $bookingId, 'accommodation_id' => $accommodationId, 'items' => $items, 'source' => $source]),
            ':ip' => $ip,
        ]);

        $pdo->commit();
        return $bookingId;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

/** Cancel an unpaid traveler booking and release its reserved nights once. */
function cancelTravelerBooking(int $bookingId, int $travelerId): bool {
    global $pdo;
    $find = $pdo->prepare('SELECT COALESCE(b.accommodation_id, r.accommodation_id)
                           FROM bookings b JOIN rooms r ON r.id = b.room_id
                           WHERE b.id = ? AND b.traveler_id = ?');
    $find->execute([$bookingId, $travelerId]);
    $hotelId = $find->fetchColumn();
    if ($hotelId === false) return false;

    $pdo->beginTransaction();
    try {
        $hotel = $pdo->prepare('SELECT id FROM accommodations WHERE id = ? FOR UPDATE');
        $hotel->execute([$hotelId]);
        $hotel->fetchColumn();

        $update = $pdo->prepare("UPDATE bookings SET booking_status = 'cancelled'
            WHERE id = ? AND traveler_id = ? AND booking_status = 'confirmed' AND payment_status <> 'paid'");
        $update->execute([$bookingId, $travelerId]);
        if (!$update->rowCount()) {
            $pdo->commit();
            return false;
        }

        $release = $pdo->prepare('UPDATE room_inventory ri
            JOIN booking_items bi ON bi.room_id = ri.room_id
            JOIN bookings b ON b.id = bi.booking_id
            SET ri.booked_rooms = GREATEST(0, ri.booked_rooms - bi.rooms_booked)
            WHERE b.id = ? AND ri.inventory_date >= b.check_in AND ri.inventory_date < b.check_out');
        $release->execute([$bookingId]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
