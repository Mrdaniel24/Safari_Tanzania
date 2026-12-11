<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/auth.php';
checkRole('worker');
$workerId=(int)$_SESSION['user_id'];
$assignedIds=worker_accommodation_ids($workerId);

if($_SERVER['REQUEST_METHOD']==='POST'){
 csrf_verify($_POST['_csrf']??null);
 $taskId=(int)($_POST['task_id']??0);
 $next=$_POST['task_status']??'';
 if(!in_array($next,['pending','in_progress','completed'],true)){flash_set('error','Invalid task status.');redirect('worker/tasks.php');}
 $stmt=$pdo->prepare("
  UPDATE housekeeping_tasks ht
  JOIN accommodation_workers aw ON aw.accommodation_id=ht.accommodation_id AND aw.worker_id=?
  JOIN hotel_staff_assignments hsa ON hsa.accommodation_id=ht.accommodation_id AND hsa.worker_id=aw.worker_id
  JOIN hotel_staff_roles hsr ON hsr.id=hsa.role_id AND JSON_UNQUOTE(JSON_EXTRACT(hsr.permissions,'$.housekeeping'))='true'
  SET ht.task_status=?,ht.completed_at=IF(?='completed',NOW(),NULL)
  WHERE ht.id=? AND ht.assigned_worker_id=? AND ht.task_status<>'cancelled'
 ");
 $stmt->execute([$workerId,$next,$next,$taskId,$workerId]);
 flash_set($stmt->rowCount()?'success':'error',$stmt->rowCount()?'Task updated.':'Task not found or not assigned to you.');
 redirect('worker/tasks.php');
}
$stmt=$pdo->prepare("
 SELECT ht.*,a.name AS property_name,r.room_type
 FROM housekeeping_tasks ht
 JOIN accommodations a ON a.id=ht.accommodation_id
 JOIN accommodation_workers aw ON aw.accommodation_id=a.id AND aw.worker_id=?
 JOIN hotel_staff_assignments hsa ON hsa.accommodation_id=a.id AND hsa.worker_id=aw.worker_id
 JOIN hotel_staff_roles hsr ON hsr.id=hsa.role_id AND JSON_UNQUOTE(JSON_EXTRACT(hsr.permissions,'$.housekeeping'))='true'
 LEFT JOIN rooms r ON r.id=ht.room_id
 WHERE ht.assigned_worker_id=? AND ht.task_status<>'cancelled'
 ORDER BY FIELD(ht.task_status,'in_progress','pending','completed'),ht.due_at ASC,ht.created_at DESC
");
$stmt->execute([$workerId,$workerId]);$tasks=$stmt->fetchAll();
$activePage='tasks';$pageTitle='My Housekeeping Tasks';
include __DIR__ . '/../includes/worker_header.php';
?>
<div class="max-w-5xl mx-auto p-6 md:p-10 space-y-6">
 <div><p class="text-xs uppercase tracking-widest font-bold text-blue-700">Staff workspace</p><h1 class="text-3xl font-bold text-slate-900 mt-1">My assigned tasks</h1><p class="text-slate-500 mt-2">Update the status as you work. You can only access tasks assigned to your account.</p></div>
 <section class="grid grid-cols-3 gap-3">
 <?php foreach(['pending'=>'Pending','in_progress'=>'In progress','completed'=>'Completed'] as $key=>$label):$n=count(array_filter($tasks,fn($t)=>$t['task_status']===$key)); ?>
 <div class="bg-white border border-slate-200 rounded-2xl p-4"><p class="text-sm text-slate-500"><?= e($label) ?></p><p class="text-2xl font-bold text-slate-900 mt-1"><?= $n ?></p></div>
 <?php endforeach; ?>
 </section>
 <section class="space-y-3">
 <?php foreach($tasks as $t): ?>
 <article class="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
  <div class="min-w-0 flex-1"><div class="flex flex-wrap gap-2 items-center"><h2 class="font-bold text-slate-900"><?= e(ucwords(str_replace('_',' ',$t['task_type']))) ?></h2><span class="text-xs rounded-full bg-slate-100 px-2 py-1"><?= e($t['priority']) ?> priority</span></div><p class="text-sm text-slate-600 mt-1"><?= e($t['property_name']) ?> · <?= e($t['room_type']??'General task') ?></p><p class="text-sm text-slate-700 mt-3"><?= e($t['description']) ?></p><p class="text-xs text-slate-500 mt-2">Due: <?= e($t['due_at']??'Not set') ?></p></div>
  <form method="post" class="flex items-center gap-2"><input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>"><input type="hidden" name="task_id" value="<?= (int)$t['id'] ?>"><select name="task_status" class="rounded-lg border-slate-300 text-sm"><?php foreach(['pending','in_progress','completed'] as $v): ?><option value="<?= e($v) ?>" <?= $t['task_status']===$v?'selected':'' ?>><?= e(ucwords(str_replace('_',' ',$v))) ?></option><?php endforeach; ?></select><button class="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-bold">Update</button></form>
 </article>
 <?php endforeach; ?>
 <?php if(!$tasks): ?><div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500">No housekeeping tasks have been assigned to you.</div><?php endif; ?>
 </section>
</div>
<?php include __DIR__ . '/../includes/worker_footer.php'; ?>
