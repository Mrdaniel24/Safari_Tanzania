<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/auth.php';
checkRole('admin');

$today = date('Y-m-d');
$start = $_GET['start'] ?? date('Y-m-d', strtotime('-6 days'));
$end   = $_GET['end'] ?? $today;
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) $start = date('Y-m-d', strtotime('-6 days'));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $end)) $end = $today;
if ($start > $end) [$start, $end] = [$end, $start];

$stmt = $pdo->prepare("
    SELECT DATE(b.created_at) AS day,
           COUNT(*) AS bookings_count,
           COALESCE(SUM(b.total_price), 0) AS revenue
    FROM bookings b
    WHERE DATE(b.created_at) BETWEEN ? AND ? AND b.booking_status != 'cancelled'
    GROUP BY DATE(b.created_at)
    ORDER BY day
");
$stmt->execute([$start, $end]);
$daily = $stmt->fetchAll();

$totalBookings = array_sum(array_column($daily, 'bookings_count'));
$totalRevenue  = array_sum(array_column($daily, 'revenue'));
$dayCount      = (int)((strtotime($end) - strtotime($start)) / 86400) + 1;
$avgRevenue    = $dayCount > 0 ? $totalRevenue / $dayCount : 0;

$approvedProps = (int)$pdo->query("SELECT COUNT(*) FROM accommodations WHERE status = 'approved'")->fetchColumn();

// Aggregate-only breakdown by region - no traveler or owner identity exposed
$stmt = $pdo->prepare("
    SELECT COALESCE(a.region, 'Unspecified') AS region,
           COUNT(*) AS bookings_count,
           COALESCE(SUM(b.total_price), 0) AS revenue
    FROM bookings b
    JOIN rooms r ON r.id = b.room_id
    JOIN accommodations a ON a.id = r.accommodation_id
    WHERE DATE(b.created_at) BETWEEN ? AND ? AND b.booking_status != 'cancelled'
    GROUP BY region
    ORDER BY revenue DESC
    LIMIT 10
");
$stmt->execute([$start, $end]);
$byRegion = $stmt->fetchAll();

$chartLabels   = array_map(fn($d) => date('M d', strtotime($d['day'])), $daily);
$chartBookings = array_map(fn($d) => (int)$d['bookings_count'], $daily);
$chartRevenue  = array_map(fn($d) => (float)$d['revenue'], $daily);

$activePage = 'reports';
$pageTitle  = 'Reports';
include __DIR__ . '/../includes/admin_header.php';
?>
<div class="p-6 md:p-10 max-w-7xl mx-auto w-full space-y-8">

    <div class="flex items-center justify-between flex-wrap gap-4">
        <div>
            <h2 class="text-2xl font-bold text-slate-900">Platform Reports</h2>
            <p class="text-sm text-slate-500 mt-1">Aggregate booking &amp; revenue trends. No traveler or booking-level detail is shown here, by design.</p>
        </div>
        <form method="get" class="flex items-end gap-2 flex-wrap">
            <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">From</label>
                <input type="date" name="start" value="<?= e($start) ?>" max="<?= e($today) ?>"
                       class="border border-slate-300 rounded-lg px-3 py-2 text-sm">
            </div>
            <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">To</label>
                <input type="date" name="end" value="<?= e($end) ?>" max="<?= e($today) ?>"
                       class="border border-slate-300 rounded-lg px-3 py-2 text-sm">
            </div>
            <button type="submit" class="bg-primary text-white text-sm font-bold px-4 py-2 rounded-lg">Apply</button>
            <button type="button" onclick="downloadReportPDF()"
                    class="bg-white border border-slate-300 text-slate-700 text-sm font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 hover:bg-slate-50">
                <span class="material-symbols-outlined" style="font-size:18px;">picture_as_pdf</span> PDF
            </button>
            <button type="button" onclick="downloadReportExcel()"
                    class="bg-white border border-slate-300 text-slate-700 text-sm font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 hover:bg-slate-50">
                <span class="material-symbols-outlined" style="font-size:18px;">description</span> Excel
            </button>
        </form>
    </div>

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
                <span class="material-symbols-outlined text-emerald-600 text-3xl">payments</span>
            </div>
            <p class="text-3xl font-black text-slate-900">Tsh <?= number_format($totalRevenue, 0) ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Platform Revenue</p>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between mb-3">
                <span class="material-symbols-outlined text-amber-600 text-3xl">trending_up</span>
            </div>
            <p class="text-3xl font-black text-slate-900">Tsh <?= number_format($avgRevenue, 0) ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Avg Revenue / Day</p>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between mb-3">
                <span class="material-symbols-outlined text-violet-600 text-3xl">domain</span>
            </div>
            <p class="text-3xl font-black text-slate-900"><?= $approvedProps ?></p>
            <p class="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wide">Approved Properties</p>
        </div>
    </section>

    <section class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h3 class="text-lg font-bold text-slate-900 mb-4">Bookings &amp; Revenue Trend</h3>
        <?php if (!$daily): ?>
            <p class="text-slate-400 text-sm text-center py-10">No bookings in this date range.</p>
        <?php else: ?>
            <canvas id="adminReportChart" height="90"></canvas>
        <?php endif; ?>
    </section>

    <section class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-6 py-5 border-b border-slate-100">
            <h3 class="text-lg font-bold text-slate-900">Top Regions by Revenue</h3>
        </div>
        <?php if (!$byRegion): ?>
            <div class="px-6 py-12 text-center text-slate-400">No booking activity in this period.</div>
        <?php else: ?>
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                    <thead class="bg-slate-50 text-slate-500 text-xs uppercase font-bold">
                        <tr>
                            <th class="px-6 py-3">Region</th>
                            <th class="px-6 py-3">Bookings</th>
                            <th class="px-6 py-3">Revenue</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        <?php foreach ($byRegion as $r): ?>
                        <tr class="hover:bg-slate-50">
                            <td class="px-6 py-4 font-semibold text-slate-900"><?= e($r['region']) ?></td>
                            <td class="px-6 py-4 text-slate-600"><?= (int)$r['bookings_count'] ?></td>
                            <td class="px-6 py-4 font-bold text-slate-900">Tsh <?= number_format((float)$r['revenue'], 0) ?></td>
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
new Chart(document.getElementById('adminReportChart'), {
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
                backgroundColor: '#7C3AED',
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
    doc.text('Platform Report - Safari Tanzania', 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text('Period: <?= e($start) ?> to <?= e($end) ?>', 14, 26);
    doc.text('Generated: ' + new Date().toLocaleString(), 14, 32);

    doc.setTextColor(20);
    doc.setFontSize(11);
    doc.text('Total Bookings: <?= (int)$totalBookings ?>', 14, 44);
    doc.text('Platform Revenue: Tsh <?= number_format($totalRevenue, 0) ?>', 14, 51);
    doc.text('Avg Revenue / Day: Tsh <?= number_format($avgRevenue, 0) ?>', 14, 58);
    doc.text('Approved Properties: <?= (int)$approvedProps ?>', 14, 65);

    doc.autoTable({
        startY: 74,
        head: [['Region', 'Bookings', 'Revenue (Tsh)']],
        body: <?= json_encode(array_map(fn($r) => [
            $r['region'],
            (int)$r['bookings_count'],
            number_format((float)$r['revenue'], 0),
        ], $byRegion)) ?>,
        styles: { fontSize: 9 },
        headStyles: { fillColor: [124, 58, 237] }
    });

    doc.save('admin-report-<?= e($start) ?>_to_<?= e($end) ?>.pdf');
}
</script>

<script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
<script>
function downloadReportExcel() {
    const summaryData = [
        ['Platform Report - Safari Tanzania'],
        ['Period', '<?= e($start) ?> to <?= e($end) ?>'],
        ['Generated', new Date().toLocaleString()],
        [],
        ['Total Bookings', <?= (int)$totalBookings ?>],
        ['Platform Revenue (Tsh)', <?= json_encode($totalRevenue) ?>],
        ['Avg Revenue / Day (Tsh)', <?= json_encode($avgRevenue) ?>],
        ['Approved Properties', <?= (int)$approvedProps ?>],
    ];
    const regionData = [
        ['Region', 'Bookings', 'Revenue (Tsh)'],
        ...<?= json_encode(array_map(fn($r) => [
            $r['region'],
            (int)$r['bookings_count'],
            (float)$r['revenue'],
        ], $byRegion)) ?>
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(regionData), 'By Region');
    XLSX.writeFile(wb, 'admin-report-<?= e($start) ?>_to_<?= e($end) ?>.xlsx');
}
</script>

<?php include __DIR__ . '/../includes/admin_footer.php'; ?>
