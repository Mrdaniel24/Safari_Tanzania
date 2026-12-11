<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/auth.php';
checkRole('admin');

$summary = $pdo->query("
 SELECT COUNT(*) AS accounts,
        SUM(ha.account_status='trial') AS trial_accounts,
        SUM(ha.account_status='active') AS active_accounts,
        SUM(ha.account_status='past_due') AS past_due_accounts,
        SUM(ha.account_status='suspended') AS suspended_accounts
 FROM hotel_accounts ha
")->fetch(PDO::FETCH_ASSOC) ?: [];

$rows = $pdo->query("
 SELECT ha.id,ha.account_code,ha.account_status,ha.created_at,
        u.full_name AS owner_name,u.email,
        hs.plan_name,hs.subscription_status,hs.trial_started_at,hs.trial_ends_at,
        hs.subscription_amount,hs.currency,COUNT(DISTINCT a.id) AS properties
 FROM hotel_accounts ha
 JOIN users u ON u.id=ha.owner_user_id
 LEFT JOIN hotel_subscriptions hs ON hs.hotel_account_id=ha.id
 LEFT JOIN accommodations a ON a.owner_id=u.id
 GROUP BY ha.id,ha.account_code,ha.account_status,ha.created_at,u.full_name,u.email,
          hs.plan_name,hs.subscription_status,hs.trial_started_at,hs.trial_ends_at,
          hs.subscription_amount,hs.currency
 ORDER BY ha.created_at DESC
")->fetchAll(PDO::FETCH_ASSOC);

$activePage='hotel-subscriptions';
$pageTitle='Hotel Accounts & Trials';
include __DIR__ . '/../includes/admin_header.php';
?>
<div class="max-w-7xl mx-auto p-6 md:p-10 space-y-7">
 <div>
  <p class="text-xs uppercase tracking-widest font-bold text-emerald-700">Platform operations</p>
  <h1 class="text-3xl font-bold text-slate-900 mt-1">Hotel accounts & PMS trials</h1>
  <p class="text-slate-500 mt-2">Monitor hotel tenants, mandatory marketplace access and the 15-day PMS trial.</p>
 </div>
 <section class="grid grid-cols-2 lg:grid-cols-5 gap-4">
  <?php foreach ([['All accounts',$summary['accounts']??0],['Trial', $summary['trial_accounts']??0],['Active',$summary['active_accounts']??0],['Past due',$summary['past_due_accounts']??0],['Suspended',$summary['suspended_accounts']??0]] as [$label,$value]): ?>
   <div class="bg-white border border-slate-200 rounded-2xl p-5"><p class="text-sm text-slate-500"><?= htmlspecialchars($label,ENT_QUOTES,'UTF-8') ?></p><p class="text-3xl font-bold text-slate-900 mt-2"><?= (int)$value ?></p></div>
  <?php endforeach; ?>
 </section>
 <section class="bg-white border border-slate-200 rounded-2xl overflow-hidden">
  <div class="p-5 border-b border-slate-100"><h2 class="font-bold text-slate-900">Registered hotel owners</h2></div>
  <div class="overflow-x-auto">
   <table class="w-full text-sm text-left">
    <thead class="bg-slate-50 text-slate-500 uppercase text-xs"><tr><th class="p-4">Account</th><th class="p-4">Owner</th><th class="p-4">Properties</th><th class="p-4">Access</th><th class="p-4">Trial ends</th><th class="p-4">Status</th></tr></thead>
    <tbody class="divide-y divide-slate-100">
    <?php foreach($rows as $row): ?>
     <tr>
      <td class="p-4 font-semibold"><?= htmlspecialchars($row['account_code'],ENT_QUOTES,'UTF-8') ?></td>
      <td class="p-4"><div class="font-medium"><?= htmlspecialchars($row['owner_name'],ENT_QUOTES,'UTF-8') ?></div><div class="text-xs text-slate-500"><?= htmlspecialchars($row['email'],ENT_QUOTES,'UTF-8') ?></div></td>
      <td class="p-4"><?= (int)$row['properties'] ?></td>
      <td class="p-4">PMS + Marketplace</td>
      <td class="p-4"><?= htmlspecialchars($row['trial_ends_at']??'—',ENT_QUOTES,'UTF-8') ?></td>
      <td class="p-4"><span class="rounded-full px-2.5 py-1 text-xs font-semibold bg-slate-100 text-slate-700"><?= htmlspecialchars($row['subscription_status']??$row['account_status'],ENT_QUOTES,'UTF-8') ?></span></td>
     </tr>
    <?php endforeach; ?>
    <?php if(!$rows): ?><tr><td colspan="6" class="p-8 text-center text-slate-500">No hotel accounts yet. New owner registrations will appear after the migration is applied.</td></tr><?php endif; ?>
    </tbody>
   </table>
  </div>
 </section>
 <p class="text-xs text-slate-500">This page is monitoring-only. Subscription prices, collections, suspension rules and live payment integration are not activated.</p>
</div>
<?php include __DIR__ . '/../includes/admin_footer.php'; ?>
