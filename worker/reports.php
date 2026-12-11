<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/auth.php';
checkRole('worker');
require_worker_permission('reports');

$workerId = (int)$_SESSION['user_id'];
$accIds   = worker_accommodation_ids($workerId);

$today = date('Y-m-d');
$start = $_GET['start'] ?? date('Y-m-d', strtotime('-6 days'));
$end   = $_GET['end'] ?? $today;
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) $start = date('Y-m-d', strtotime('-6 days'));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $end)) $end = $today;
if ($start > $end) [$start, $end] = [$end, $start];

$daily  = [];
$detail = [];
$totalBookings = 0;
$totalRooms    = 0;
$totalRevenue  = 0.0;

if ($accIds) {
    $placeholders = implode(',', array_fill(0, count($accIds), '?'));

    $stmt = $pdo->prepare("
        SELECT DATE(b.created_at) AS day,
               COUNT(*) AS bookings_count,
               COUNT(DISTINCT b.room_id) AS rooms_booked,
               COALESCE(SUM(b.total_price), 0) AS revenue
        FROM bookings b
        JOIN rooms r ON r.id = b.room_id
        WHERE r.accommodation_id IN ($placeholders)
          AND DATE(b.created_at) BETWEEN ? AND ? AND b.booking_status != 'cancelled'
        GROUP BY DATE(b.created_at)
        ORDER BY day
    ");
    $stmt->execute([...$accIds, $start, $end]);
    $daily = $stmt->fetchAll();

    $totalBookings = array_sum(array_column($daily, 'bookings_count'));
    $totalRooms    = array_sum(array_column($daily, 'rooms_booked'));
    $totalRevenue  = array_sum(array_column($daily, 'revenue'));

    $stmt = $pdo->prepare("
        SELECT b.*, u.full_name AS traveler_name, u.email AS traveler_email,
               r.room_type, a.name AS acc_name
        FROM bookings b
        JOIN rooms r ON r.id = b.room_id
        JOIN accommodations a ON a.id = r.accommodation_id
        JOIN users u ON u.id = b.traveler_id
        WHERE r.accommodation_id IN ($placeholders) AND DATE(b.created_at) BETWEEN ? AND ?
        ORDER BY b.created_at DESC
    ");
    $stmt->execute([...$accIds, $start, $end]);
    $detail = $stmt->fetchAll();
}

$dayCount   = (int)((strtotime($end) - strtotime($start)) / 86400) + 1;
$avgRevenue = $dayCount > 0 ? $totalRevenue / $dayCount : 0;

$chartLabels   = array_map(fn($d) => date('M d', strtotime($d['day'])), $daily);
$chartBookings = array_map(fn($d) => (int)$d['bookings_count'], $daily);
$chartRevenue  = array_map(fn($d) => (float)$d['revenue'], $daily);

$activePage = 'reports';
$pageTitle  = 'Reports';
include __DIR__ . '/../includes/worker_header.php';
?>
<div class="p-6 md:p-10 max-w-7xl mx-auto w-full space-y-6">

    <div class="flex items-center justify-between flex-wrap gap-4">
        <div>
            <h2 class="text-2xl font-bold text-zinc-900">Reports</h2>
            <p class="text-sm text-zinc-500 mt-1">Bookings and revenue for your assigned properties</p>
        </div>
        <form method="get" class="flex items-end gap-2 flex-wrap">
            <div>
                <label class="block text-xs font-bold text-zinc-500 uppercase mb-1">From</label>
                <input type="date" name="start" value="<?= e($start) ?>" max="<?= e($today) ?>"
                       class="border border-zinc-300 rounded-lg px-3 py-2 text-sm">
            </div>
            <div>
                <label class="block text-xs font-bold text-zinc-500 uppercase mb-1">To</label>
                <input type="date" name="end" value="<?= e($end) ?>" max="<?= e($today) ?>"
                       class="border border-zinc-300 rounded-lg px-3 py-2 text-sm">
            </div>
            <button type="submit" class="bg-primary text-white text-sm font-bold px-4 py-2 rounded-lg">Apply</button>
            <button type="button" onclick="downloadReportPDF()"
                    class="bg-white border border-zinc-300 text-zinc-700 text-sm font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 hover:bg-zinc-50">
                <span class="material-symbols-outlined" style="font-size:18px;">picture_as_pdf</span> PDF
            </button>
            <button type="button" onclick="downloadReportExcel()"
                    class="bg-white border border-zinc-300 text-zinc-700 text-sm font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 hover:bg-zinc-50">
                <span class="material-symbols-outlined" style="font-size:18px;">description</span> Excel
            </button>
        </form>
    </div>

    <?php if (!$accIds): ?>
        <div class="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-6 flex items-start gap-3">
            <span class="material-symbols-outlined mt-0.5" style="font-size:22px;">warning</span>
            <div>
                <p class="font-bold">No properties assigned yet</p>
                <p class="text-sm mt-1">Your owner has not yet assigned any properties to your account. Once assigned, reports will appear here.</p>
            </div>
        </div>
    <?php endif; ?>

    <section class="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between mb-3">
                <span class="material-symbols-outlined text-sky-600 text-3xl">calendar_month</span>
            </div>
            <p class="text-3xl font-black text-slate-900"><?= $totalBookings ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Total Bookings</p>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between mb-3">
                <span class="material-symbols-outlined text-violet-600 text-3xl">meeting_room</span>
            </div>
            <p class="text-3xl font-black text-slate-900"><?= $totalRooms ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Rooms Booked</p>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between mb-3">
                <span class="material-symbols-outlined text-emerald-600 text-3xl">payments</span>
            </div>
            <p class="text-3xl font-black text-slate-900">Tsh <?= number_format($totalRevenue, 0) ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Total Revenue</p>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between mb-3">
                <span class="material-symbols-outlined text-amber-600 text-3xl">trending_up</span>
            </div>
            <p class="text-3xl font-black text-slate-900">Tsh <?= number_format($avgRevenue, 0) ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Avg Revenue / Day</p>
        </div>
    </section>

    <section class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h3 class="text-lg font-bold text-slate-900 mb-4">Bookings &amp; Revenue Trend</h3>
        <?php if (!$daily): ?>
            <p class="text-slate-400 text-sm text-center py-10">No bookings in this date range.</p>
        <?php else: ?>
            <canvas id="workerReportChart" height="90"></canvas>
        <?php endif; ?>
    </section>

    <section class="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden">
        <div class="px-6 py-5 border-b border-zinc-100">
            <h3 class="text-lg font-bold text-slate-900">Booking Details</h3>
            <p class="text-sm text-zinc-500 mt-1"><?= count($detail) ?> booking<?= count($detail) !== 1 ? 's' : '' ?> in range</p>
        </div>
        <?php if (!$detail): ?>
            <div class="px-6 py-16 text-center text-zinc-400">
                <span class="material-symbols-outlined" style="font-size:48px;">event_busy</span>
                <p class="mt-2">No bookings found for this period.</p>
            </div>
        <?php else: ?>
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                    <thead class="bg-zinc-50 text-zinc-500 text-xs uppercase font-bold">
                        <tr>
                            <th class="px-6 py-3">Traveler</th>
                            <th class="px-6 py-3">Property / Room</th>
                            <th class="px-6 py-3">Check-in</th>
                            <th class="px-6 py-3">Check-out</th>
                            <th class="px-6 py-3">Amount</th>
                            <th class="px-6 py-3">Status</th>
                            <th class="px-6 py-3">Booked On</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-zinc-100">
                        <?php foreach ($detail as $b): ?>
                        <tr class="hover:bg-zinc-50">
                            <td class="px-6 py-4">
                                <p class="font-semibold text-zinc-900"><?= e($b['traveler_name']) ?></p>
                                <p class="text-xs text-zinc-400"><?= e($b['traveler_email']) ?></p>
                            </td>
                            <td class="px-6 py-4">
                                <p class="font-medium text-zinc-900"><?= e($b['acc_name']) ?></p>
                                <p class="text-xs text-zinc-500"><?= e($b['room_type']) ?></p>
                            </td>
                            <td class="px-6 py-4 text-zinc-600"><?= e($b['check_in']) ?></td>
                            <td class="px-6 py-4 text-zinc-600"><?= e($b['check_out']) ?></td>
                            <td class="px-6 py-4 font-bold text-zinc-900">Tsh <?= number_format((float)$b['total_price'], 0) ?></td>
                            <td class="px-6 py-4">
                                <?php $bc = match($b['booking_status']) {
                                    'confirmed' => 'bg-emerald-100 text-emerald-800',
                                    'cancelled' => 'bg-red-100 text-red-700',
                                    'completed' => 'bg-blue-100 text-blue-800',
                                    default     => 'bg-zinc-100 text-zinc-600',
                                }; ?>
                                <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold <?= $bc ?>"><?= e($b['booking_status']) ?></span>
                            </td>
                            <td class="px-6 py-4 text-zinc-500 text-xs"><?= date('M d, Y H:i', strtotime($b['created_at'])) ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        <?php endif; ?>
    </section>
</div>

<?php if ($daily): ?>
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
<script>
new Chart(document.getElementById('workerReportChart'), {
    type: 'bar',
    data: {
        labels: <?= json_encode($chartLabels) ?>,
        datasets: [
            {
                type: 'line',
                label: 'Revenue (Tsh)',
                data: <?= json_encode($chartRevenue) ?>,
                borderColor: '#D97706',
                backgroundColor: '#D97706',
                yAxisID: 'y1',
                tension: 0.3
            },
            {
                type: 'bar',
                label: 'Bookings',
                data: <?= json_encode($chartBookings) ?>,
                backgroundColor: '#0F7BD9',
                yAxisID: 'y'
            }
        ]
    },
    options: {
        responsive: true,
        scales: {
            y:  { beginAtZero: true, position: 'left', title: { display: true, text: 'Bookings' } },
            y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'Revenue (Tsh)' } }
        }
    }
});
</script>
<?php endif; ?>

<script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js"></script>
<script>
function downloadReportPDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(16);
    doc.text('Worker Report - Safari Tanzania', 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text('Period: <?= e($start) ?> to <?= e($end) ?>', 14, 26);
    doc.text('Generated: ' + new Date().toLocaleString(), 14, 32);

    doc.setTextColor(20);
    doc.setFontSize(11);
    doc.text('Total Bookings: <?= (int)$totalBookings ?>', 14, 44);
    doc.text('Rooms Booked: <?= (int)$totalRooms ?>', 14, 51);
    doc.text('Total Revenue: Tsh <?= number_format($totalRevenue, 0) ?>', 14, 58);
    doc.text('Avg Revenue / Day: Tsh <?= number_format($avgRevenue, 0) ?>', 14, 65);

    doc.autoTable({
        startY: 74,
        head: [['Traveler', 'Property / Room', 'Check-in', 'Check-out', 'Amount (Tsh)', 'Status']],
        body: <?= json_encode(array_map(fn($b) => [
            $b['traveler_name'],
            $b['acc_name'] . ' - ' . $b['room_type'],
            $b['check_in'],
            $b['check_out'],
            number_format((float)$b['total_price'], 0),
            $b['booking_status'],
        ], $detail)) ?>,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [15, 123, 217] }
    });

    doc.save('worker-report-<?= e($start) ?>_to_<?= e($end) ?>.pdf');
}
</script>

<script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
<script>
function downloadReportExcel() {
    const summaryData = [
        ['Worker Report - Safari Tanzania'],
        ['Period', '<?= e($start) ?> to <?= e($end) ?>'],
        ['Generated', new Date().toLocaleString()],
        [],
        ['Total Bookings', <?= (int)$totalBookings ?>],
        ['Rooms Booked', <?= (int)$totalRooms ?>],
        ['Total Revenue (Tsh)', <?= json_encode($totalRevenue) ?>],
        ['Avg Revenue / Day (Tsh)', <?= json_encode($avgRevenue) ?>],
    ];
    const bookingsData = [
        ['Traveler', 'Email', 'Property', 'Room', 'Check-in', 'Check-out', 'Amount (Tsh)', 'Status'],
        ...<?= json_encode(array_map(fn($b) => [
            $b['traveler_name'],
            $b['traveler_email'],
            $b['acc_name'],
            $b['room_type'],
            $b['check_in'],
            $b['check_out'],
            (float)$b['total_price'],
            $b['booking_status'],
        ], $detail)) ?>
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bookingsData), 'Bookings');
    XLSX.writeFile(wb, 'worker-report-<?= e($start) ?>_to_<?= e($end) ?>.xlsx');
}
</script>

<?php include __DIR__ . '/../includes/worker_footer.php'; ?>
