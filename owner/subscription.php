<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/auth.php';
checkRole('owner');

$ownerId = (int)$_SESSION['user_id'];
$stmt = $pdo->prepare("
    SELECT ha.id AS hotel_account_id, ha.account_code, ha.account_status,
           ha.marketplace_enabled, ha.pms_enabled,
           hs.plan_name, hs.currency, hs.subscription_amount, hs.trial_started_at,
           hs.trial_ends_at, hs.subscription_status, hs.next_billing_at
    FROM hotel_accounts ha
    LEFT JOIN hotel_subscriptions hs ON hs.hotel_account_id = ha.id
    WHERE ha.owner_user_id = ?
    LIMIT 1
");
$stmt->execute([$ownerId]);
$account = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$account) {
    http_response_code(404);
    exit('Hotel account not found. Please contact Safari Tanzania support.');
}
$now = new DateTimeImmutable('now');
$trialEnd = new DateTimeImmutable($account['trial_ends_at']);
$daysLeft = max(0, (int)$now->diff($trialEnd)->format('%r%a'));
$trialActive = $account['subscription_status'] === 'trialing' && $now < $trialEnd;
$pageTitle = 'My Hotel Subscription';
$activePage = 'subscription';
include __DIR__ . '/../includes/owner_header.php';
?>
<div class="max-w-6xl mx-auto p-6 md:p-10 space-y-7">
  <div>
    <p class="text-sm text-emerald-700 font-semibold tracking-wide uppercase">Hotel account</p>
    <h1 class="text-3xl font-bold text-slate-900 mt-1">Subscription & access</h1>
    <p class="text-slate-500 mt-2">Your hotel management workspace and Safari Tanzania marketplace listing are managed together.</p>
  </div>

  <section class="grid md:grid-cols-3 gap-4">
    <div class="bg-white border border-slate-200 rounded-2xl p-5">
      <p class="text-sm text-slate-500">Hotel account</p>
      <p class="text-xl font-bold text-slate-900 mt-2"><?= htmlspecialchars($account['account_code'], ENT_QUOTES, 'UTF-8') ?></p>
      <p class="text-xs text-slate-500 mt-2">Account status: <?= htmlspecialchars($account['account_status'], ENT_QUOTES, 'UTF-8') ?></p>
    </div>
    <div class="bg-white border border-slate-200 rounded-2xl p-5">
      <p class="text-sm text-slate-500">PMS trial</p>
      <p class="text-xl font-bold text-slate-900 mt-2"><?= $trialActive ? '15-day trial active' : htmlspecialchars($account['subscription_status'], ENT_QUOTES, 'UTF-8') ?></p>
      <p class="text-xs text-slate-500 mt-2"><?= $trialActive ? $daysLeft . ' day(s) remaining' : 'Trial ended or subscription status changed' ?></p>
    </div>
    <div class="bg-white border border-slate-200 rounded-2xl p-5">
      <p class="text-sm text-slate-500">Current plan</p>
      <p class="text-xl font-bold text-slate-900 mt-2"><?= htmlspecialchars($account['plan_name'] ?? 'Awaiting plan setup', ENT_QUOTES, 'UTF-8') ?></p>
      <p class="text-xs text-slate-500 mt-2">Price: <?= htmlspecialchars($account['currency'] ?? 'TZS', ENT_QUOTES, 'UTF-8') ?> <?= number_format((float)($account['subscription_amount'] ?? 0), 2) ?> · subject to activation</p>
    </div>
  </section>

  <section class="bg-white border border-slate-200 rounded-2xl p-6">
    <h2 class="text-lg font-bold text-slate-900">Included access</h2>
    <div class="grid md:grid-cols-2 gap-4 mt-5">
      <div class="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
        <p class="font-semibold text-emerald-900">Hotel Management System</p>
        <p class="text-sm text-emerald-800 mt-1">Rooms, rates, availability, reservations, staff and hotel operations.</p>
        <p class="text-xs font-bold mt-3"><?= $account['pms_enabled'] ? 'ENABLED' : 'DISABLED' ?></p>
      </div>
      <div class="rounded-xl bg-blue-50 border border-blue-100 p-4">
        <p class="font-semibold text-blue-900">Safari Tanzania Marketplace</p>
        <p class="text-sm text-blue-800 mt-1">Your approved property can be discovered and booked by travelers on Safari Tanzania.</p>
        <p class="text-xs font-bold mt-3"><?= $account['marketplace_enabled'] ? 'ENABLED' : 'DISABLED' ?></p>
      </div>
    </div>
    <div class="mt-5 border-t border-slate-100 pt-4 text-sm text-slate-600">
      Trial started: <?= htmlspecialchars($account['trial_started_at'] ?? '—', ENT_QUOTES, 'UTF-8') ?><br>
      Trial ends: <?= htmlspecialchars($account['trial_ends_at'] ?? '—', ENT_QUOTES, 'UTF-8') ?>
    </div>
  </section>
  <p class="text-xs text-slate-500">Subscription pricing and live payment collection have not been activated. Your hotel bookings remain subject to property approval and verified payment rules.</p>
</div>
<?php include __DIR__ . '/../includes/owner_footer.php'; ?>
