<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || getenv('SAFARI_STAGING_TEST') !== '1') {
    exit("Run only against an isolated staging database with SAFARI_STAGING_TEST=1.\n");
}

require_once __DIR__ . '/../models/Booking.php';

if (($argv[1] ?? '') === 'reserve') {
    try {
        $id = createBooking((int)$argv[2], (int)$argv[3], $argv[5], $argv[6], 2, [
            ['room_id' => (int)$argv[4], 'rooms' => 1, 'price' => 1],
        ], $argv[7] ?? 'marketplace');
        echo $id;
        exit(0);
    } catch (DomainException) {
        exit(2);
    }
}

function verifyBookingCheck(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$tag = bin2hex(random_bytes(6));
$ids = [];
$hotelId = 0;
try {
    $account = $pdo->prepare("INSERT INTO users (full_name, email, password, role) VALUES (?, ?, ?, ?)");
    foreach (['owner', 'traveler', 'traveler'] as $index => $role) {
        $account->execute(['Staging ' . $role, "$tag-$index@example.invalid", password_hash($tag, PASSWORD_DEFAULT), $role]);
        $ids[] = (int)$pdo->lastInsertId();
    }
    [$owner, $guestOne, $guestTwo] = $ids;
    $pdo->prepare("INSERT INTO accommodations (owner_id, name, location, region, status)
        VALUES (?, 'Staging Example Hotel', 'Morogoro', 'Morogoro', 'approved')")->execute([$owner]);
    $hotelId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO rooms (accommodation_id, room_type, price, capacity, total_rooms)
        VALUES (?, 'Pilot Twin', 120000, 2, 1)")->execute([$hotelId]);
    $roomId = (int)$pdo->lastInsertId();
    $today = new DateTimeImmutable('today');
    $start = $today->modify('+1 day')->format('Y-m-d');
    $end = $today->modify('+3 days')->format('Y-m-d');

    $children = [];
    foreach ([$guestOne => 'hotel_website', $guestTwo => 'marketplace'] as $guestId => $source) {
        $command = [PHP_BINARY, __FILE__, 'reserve', (string)$guestId, (string)$hotelId, (string)$roomId, $start, $end, $source];
        $worker = proc_open($command, [1 => ['pipe', 'w']], $io);
        verifyBookingCheck(is_resource($worker), 'Could not launch booking worker.');
        $children[] = [$worker, $io[1], $guestId];
    }
    $winner = null;
    $rejected = 0;
    foreach ($children as [$worker, $stdout, $guestId]) {
        $bookingId = (int)stream_get_contents($stdout);
        fclose($stdout);
        $exit = proc_close($worker);
        if ($exit === 0 && $bookingId > 0) {
            verifyBookingCheck($winner === null, 'Both travelers received the last room.');
            $winner = [$bookingId, $guestId];
        } elseif ($exit === 2) {
            $rejected++;
        }
    }
    verifyBookingCheck($winner !== null && $rejected === 1, 'Expected one booking and one availability rejection.');
    [$bookingId, $guestId] = $winner;
    $check = $pdo->prepare('SELECT b.total_price FROM bookings b JOIN accommodations a
        ON a.id = b.accommodation_id WHERE b.id = ? AND a.owner_id = ?');
    $check->execute([$bookingId, $owner]);
    verifyBookingCheck((float)$check->fetchColumn() === 240000.0, 'Hotel cannot see the booking or server price was not used.');

    $audit = $pdo->prepare("SELECT JSON_UNQUOTE(JSON_EXTRACT(meta, '$.source')) FROM activity_logs
      WHERE user_id = ? AND action = 'create_booking' AND JSON_EXTRACT(meta, '$.booking_id') = ?");
    $audit->execute([$guestId, $bookingId]);
    verifyBookingCheck($audit->fetchColumn() === ($guestId === $guestOne ? 'hotel_website' : 'marketplace'),
        'The recorded booking channel does not match the entry point.');

    verifyBookingCheck(cancelTravelerBooking($bookingId, $guestId), 'Could not cancel the reservation.');
    verifyBookingCheck(!cancelTravelerBooking($bookingId, $guestId), 'Repeated cancellation released additional stock.');
    $new = createBooking($guestTwo, $hotelId, $start, $end, 2, [['room_id' => $roomId, 'rooms' => 1]]);
    verifyBookingCheck($new > 0, 'Cancelled booking did not release the room.');
    echo "OK: last-room concurrency, hotel visibility, server price, and cancellation.\n";
} finally {
    if ($ids) {
        $markers = implode(',', array_fill(0, count($ids), '?'));
        $pdo->prepare("DELETE FROM activity_logs WHERE user_id IN ($markers)")->execute($ids);
        $pdo->prepare("DELETE FROM notifications WHERE user_id IN ($markers)")->execute($ids);
    }
    if ($hotelId) {
        $pdo->prepare('DELETE FROM bookings WHERE accommodation_id = ?')->execute([$hotelId]);
        $pdo->prepare('DELETE FROM accommodations WHERE id = ?')->execute([$hotelId]);
    }
    if ($ids) {
        $pdo->prepare("DELETE FROM users WHERE id IN ($markers)")->execute($ids);
    }
}
