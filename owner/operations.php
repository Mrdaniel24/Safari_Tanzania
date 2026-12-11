<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/auth.php';
checkRole('owner');

$ownerId = (int)$_SESSION['user_id'];
$today = date('Y-m-d');

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_verify($_POST['_csrf'] ?? null);
    $action = $_POST['action'] ?? '';

    if ($action === 'stay_status') {
        $bookingId = (int)($_POST['booking_id'] ?? 0);
        $next = $_POST['stay_status'] ?? '';
        $allowed = ['checked_in','checked_out','no_show'];
        if (!in_array($next, $allowed, true)) {
            flash_set('error', 'Invalid stay status.');
            redirect('owner/operations.php');
        }
        $stmt = $pdo->prepare("
            SELECT b.id,b.stay_status,b.payment_status,b.booking_status
            FROM bookings b
            JOIN rooms r ON r.id=b.room_id
            JOIN accommodations a ON a.id=r.accommodation_id
            WHERE b.id=? AND a.owner_id=? LIMIT 1
        ");
        $stmt->execute([$bookingId,$ownerId]);
        $booking = $stmt->fetch();
        if (!$booking || $booking['booking_status'] !== 'confirmed') {
            flash_set('error', 'Confirmed booking not found for your hotel.');
            redirect('owner/operations.php');
        }
        if ($next === 'checked_in' && $booking['payment_status'] !== 'paid') {
            flash_set('error', 'Check-in is blocked until payment is verified as paid.');
            redirect('owner/operations.php');
        }
        if ($next === 'checked_in' && $booking['stay_status'] !== 'not_arrived') {
            flash_set('error', 'This booking is not awaiting check-in.');
            redirect('owner/operations.php');
        }
        if ($next === 'checked_out' && $booking['stay_status'] !== 'checked_in') {
            flash_set('error', 'Only an in-house guest can be checked out.');
            redirect('owner/operations.php');
        }
        if ($next === 'no_show' && $booking['stay_status'] !== 'not_arrived') {
            flash_set('error', 'No-show can only be recorded before check-in.');
            redirect('owner/operations.php');
        }
        if ($next === 'checked_in') {
            $upd = $pdo->prepare("UPDATE bookings SET stay_status='checked_in',actual_check_in_at=NOW(),checked_in_by=? WHERE id=?");
        } elseif ($next === 'checked_out') {
            $upd = $pdo->prepare("UPDATE bookings SET stay_status='checked_out',actual_check_out_at=NOW(),checked_out_by=? WHERE id=?");
        } else {
            $upd = $pdo->prepare("UPDATE bookings SET stay_status='no_show' WHERE id=?");
            $upd->execute([$bookingId]);
            flash_set('success', 'No-show recorded.');
            redirect('owner/operations.php');
        }
        $upd->execute([$ownerId,$bookingId]);
        if ($next === 'checked_in') {
            $pdo->prepare("UPDATE hotel_room_units SET unit_status='occupied' WHERE id=(SELECT assigned_unit_id FROM bookings WHERE id=?)")->execute([$bookingId]);
        } elseif ($next === 'checked_out') {
            $pdo->prepare("UPDATE hotel_room_units SET unit_status='dirty' WHERE id=(SELECT assigned_unit_id FROM bookings WHERE id=?)")->execute([$bookingId]);
        }
        flash_set('success', $next === 'checked_in' ? 'Guest checked in; assigned room marked occupied.' : 'Guest checked out; assigned room marked dirty for housekeeping.');
        redirect('owner/operations.php');
    }

    if ($action === 'create_task') {
        $propertyId = (int)($_POST['accommodation_id'] ?? 0);
        $roomId = (int)($_POST['room_id'] ?? 0);
        $workerId = (int)($_POST['worker_id'] ?? 0);
        $type = $_POST['task_type'] ?? 'cleaning';
        $priority = $_POST['priority'] ?? 'normal';
        $description = trim($_POST['description'] ?? '');
        $dueAt = trim($_POST['due_at'] ?? '');
        $validTypes = ['cleaning','inspection','maintenance','linen_change','other'];
        $validPriorities = ['low','normal','high','urgent'];
        $propertyCheck = $pdo->prepare("SELECT id FROM accommodations WHERE id=? AND owner_id=?");
        $propertyCheck->execute([$propertyId,$ownerId]);
        $valid = $propertyCheck->fetchColumn();
        if (!$valid || !in_array($type,$validTypes,true) || !in_array($priority,$validPriorities,true) || $description==='') {
            flash_set('error','Check the property, task type, priority and description.');
            redirect('owner/operations.php');
        }
        if ($roomId) {
            $roomCheck=$pdo->prepare("SELECT id FROM rooms WHERE id=? AND accommodation_id=?");
            $roomCheck->execute([$roomId,$propertyId]);
            if (!$roomCheck->fetchColumn()) { flash_set('error','Selected room does not belong to this property.'); redirect('owner/operations.php'); }
        }
        if ($workerId) {
            $workerCheck=$pdo->prepare("SELECT u.id FROM users u JOIN accommodation_workers aw ON aw.worker_id=u.id WHERE u.id=? AND u.owner_id=? AND u.role='worker' AND u.status='active' AND aw.accommodation_id=?");
            $workerCheck->execute([$workerId,$ownerId,$propertyId]);
            if (!$workerCheck->fetchColumn()) { flash_set('error','Selected staff member is not assigned to this property.'); redirect('owner/operations.php'); }
        }
        $due = $dueAt !== '' ? str_replace('T',' ',$dueAt).':00' : null;
        $insert=$pdo->prepare("INSERT INTO housekeeping_tasks (accommodation_id,room_id,assigned_worker_id,task_type,priority,description,due_at,created_by) VALUES (?,?,?,?,?,?,?,?)");
        $insert->execute([$propertyId,$roomId ?: null,$workerId ?: null,$type,$priority,$description,$due,$ownerId]);
        flash_set('success','Housekeeping task created.');
        redirect('owner/operations.php');
    }

    if ($action === 'task_status') {
        $taskId=(int)($_POST['task_id'] ?? 0);
        $next=$_POST['task_status'] ?? '';
        if (!in_array($next,['pending','in_progress','completed','cancelled'],true)) {
            flash_set('error','Invalid task status.'); redirect('owner/operations.php');
        }
        $upd=$pdo->prepare("
          UPDATE housekeeping_tasks ht
          JOIN accommodations a ON a.id=ht.accommodation_id
          SET ht.task_status=?, ht.completed_at=IF(?='completed',NOW(),NULL)
          WHERE ht.id=? AND a.owner_id=?
        ");
        $upd->execute([$next,$next,$taskId,$ownerId]);
        flash_set($upd->rowCount() ? 'success' : 'error',$upd->rowCount() ? 'Task updated.' : 'Task not found or unchanged.');
        redirect('owner/operations.php');
    }
}

$propertiesStmt=$pdo->prepare("SELECT id,name FROM accommodations WHERE owner_id=? ORDER BY name");
$propertiesStmt->execute([$ownerId]);
$properties=$propertiesStmt->fetchAll();

$bookingsStmt=$pdo->prepare("
 SELECT b.id,b.check_in,b.check_out,b.guests,b.total_price,b.payment_status,b.stay_status,
        COALESCE(u.full_name,g.full_name,'Guest') AS guest_name,COALESCE(u.phone,g.phone) AS guest_phone,
        r.room_type,a.name AS property_name,hu.room_number
 FROM bookings b JOIN rooms r ON r.id=b.room_id
 JOIN accommodations a ON a.id=r.accommodation_id
 LEFT JOIN users u ON u.id=b.traveler_id
 LEFT JOIN hotel_guests g ON g.id=b.guest_profile_id
 LEFT JOIN hotel_room_units hu ON hu.id=b.assigned_unit_id
 WHERE a.owner_id=? AND b.booking_status='confirmed'
   AND b.check_out >= DATE_SUB(CURDATE(),INTERVAL 1 DAY)
 ORDER BY b.check_in ASC,b.created_at DESC LIMIT 150
");
$bookingsStmt->execute([$ownerId]);
$stays=$bookingsStmt->fetchAll();

$tasksStmt=$pdo->prepare("
 SELECT ht.*,a.name AS property_name,r.room_type,u.full_name AS worker_name
 FROM housekeeping_tasks ht
 JOIN accommodations a ON a.id=ht.accommodation_id
 LEFT JOIN rooms r ON r.id=ht.room_id
 LEFT JOIN users u ON u.id=ht.assigned_worker_id
 WHERE a.owner_id=? ORDER BY FIELD(ht.task_status,'pending','in_progress','completed','cancelled'),ht.created_at DESC LIMIT 100
");
$tasksStmt->execute([$ownerId]);
$tasks=$tasksStmt->fetchAll();

$roomsByProperty=[];$workersByProperty=[];
foreach($properties as $property){
 $rs=$pdo->prepare("SELECT id,room_type FROM rooms WHERE accommodation_id=? ORDER BY room_type");
 $rs->execute([$property['id']]);$roomsByProperty[$property['id']]=$rs->fetchAll();
 $ws=$pdo->prepare("SELECT u.id,u.full_name FROM users u JOIN accommodation_workers aw ON aw.worker_id=u.id WHERE u.owner_id=? AND u.role='worker' AND u.status='active' AND aw.accommodation_id=? ORDER BY u.full_name");
 $ws->execute([$ownerId,$property['id']]);$workersByProperty[$property['id']]=$ws->fetchAll();
}

$activePage='operations';$pageTitle='Front Desk & Housekeeping';
include __DIR__ . '/../includes/header.php';
?>
<div class="max-w-7xl mx-auto p-6 md:p-10 space-y-7">
 <div><p class="text-xs uppercase tracking-widest font-bold text-blue-700">Hotel operations</p><h1 class="text-3xl font-bold text-slate-900 mt-1">Front desk & housekeeping</h1><p class="text-slate-500 mt-2">Manage guest arrivals, departures and room service tasks across your properties.</p></div>

 <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
 <?php
 $counts=['Arrivals today'=>0,'In-house'=>0,'Departures today'=>0,'Open tasks'=>0];
 foreach($stays as $s){if($s['check_in']===$today && $s['stay_status']==='not_arrived')$counts['Arrivals today']++;if($s['stay_status']==='checked_in')$counts['In-house']++;if($s['check_out']===$today && $s['stay_status']==='checked_in')$counts['Departures today']++;}
 foreach($tasks as $t){if(in_array($t['task_status'],['pending','in_progress'],true))$counts['Open tasks']++;}
 foreach($counts as $label=>$value): ?>
 <div class="bg-white border border-slate-200 rounded-2xl p-5"><p class="text-sm text-slate-500"><?= e($label) ?></p><p class="text-3xl font-bold text-slate-900 mt-2"><?= (int)$value ?></p></div>
 <?php endforeach; ?>
 </section>

 <section class="bg-white border border-slate-200 rounded-2xl overflow-hidden">
  <div class="p-5 border-b border-slate-100"><h2 class="text-lg font-bold text-slate-900">Guest stays</h2><p class="text-sm text-slate-500 mt-1">Check-in is available only after payment is verified.</p></div>
  <div class="overflow-x-auto"><table class="w-full text-sm text-left">
   <thead class="bg-slate-50 text-slate-500 uppercase text-xs"><tr><th class="p-4">Guest</th><th class="p-4">Property / room</th><th class="p-4">Dates</th><th class="p-4">Payment</th><th class="p-4">Stay status</th><th class="p-4">Action</th></tr></thead>
   <tbody class="divide-y divide-slate-100">
   <?php foreach($stays as $s): ?>
    <tr><td class="p-4"><div class="font-semibold"><?= e($s['guest_name']) ?></div><div class="text-xs text-slate-500"><?= e($s['guest_phone']??'') ?></div></td>
    <td class="p-4"><div><?= e($s['property_name']) ?></div><div class="text-xs text-slate-500"><?= e($s['room_type']) ?><?= !empty($s['room_number']) ? ' · Room '.e($s['room_number']) : '' ?></div></td>
    <td class="p-4"><?= e($s['check_in']) ?> → <?= e($s['check_out']) ?><div class="text-xs text-slate-500"><?= (int)$s['guests'] ?> guest(s)</div></td>
    <td class="p-4"><span class="rounded-full px-2 py-1 text-xs font-semibold <?= $s['payment_status']==='paid'?'bg-emerald-100 text-emerald-800':'bg-amber-100 text-amber-800' ?>"><?= e($s['payment_status']) ?></span></td>
    <td class="p-4"><?= e(str_replace('_',' ',$s['stay_status'])) ?></td>
    <td class="p-4">
    <?php if($s['stay_status']==='not_arrived' && $s['payment_status']==='paid'): ?>
     <form method="post" class="inline"><input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>"><input type="hidden" name="action" value="stay_status"><input type="hidden" name="booking_id" value="<?= (int)$s['id'] ?>"><input type="hidden" name="stay_status" value="checked_in"><button class="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">Check in</button></form>
     <form method="post" class="inline"><input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>"><input type="hidden" name="action" value="stay_status"><input type="hidden" name="booking_id" value="<?= (int)$s['id'] ?>"><input type="hidden" name="stay_status" value="no_show"><button class="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">No-show</button></form>
    <?php elseif($s['stay_status']==='checked_in'): ?>
     <form method="post"><input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>"><input type="hidden" name="action" value="stay_status"><input type="hidden" name="booking_id" value="<?= (int)$s['id'] ?>"><input type="hidden" name="stay_status" value="checked_out"><button class="px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold">Check out</button></form>
    <?php else: ?><span class="text-xs text-slate-400">No action</span><?php endif; ?>
    </td></tr>
   <?php endforeach; ?>
   <?php if(!$stays): ?><tr><td colspan="6" class="p-10 text-center text-slate-500">No upcoming or current guest stays.</td></tr><?php endif; ?>
   </tbody>
  </table></div>
 </section>

 <section class="grid lg:grid-cols-5 gap-5">
  <div class="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5">
   <h2 class="text-lg font-bold text-slate-900">Create housekeeping task</h2>
   <?php if(!$properties): ?><p class="text-sm text-amber-700 mt-3">Add a property before creating tasks.</p><?php else: ?>
   <form method="post" class="space-y-3 mt-4">
    <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>"><input type="hidden" name="action" value="create_task">
    <label class="block text-sm font-semibold">Property<select name="accommodation_id" id="task-property" required class="mt-1 w-full rounded-lg border-slate-300"><?php foreach($properties as $p): ?><option value="<?= (int)$p['id'] ?>"><?= e($p['name']) ?></option><?php endforeach; ?></select></label>
    <label class="block text-sm font-semibold">Room<select name="room_id" id="task-room" class="mt-1 w-full rounded-lg border-slate-300"><option value="0">General / no specific room</option></select></label>
    <label class="block text-sm font-semibold">Assign staff<select name="worker_id" id="task-worker" class="mt-1 w-full rounded-lg border-slate-300"><option value="0">Unassigned</option></select></label>
    <div class="grid grid-cols-2 gap-3">
     <label class="block text-sm font-semibold">Task type<select name="task_type" class="mt-1 w-full rounded-lg border-slate-300"><?php foreach(['cleaning','inspection','maintenance','linen_change','other'] as $v): ?><option value="<?= e($v) ?>"><?= e(ucwords(str_replace('_',' ',$v))) ?></option><?php endforeach; ?></select></label>
     <label class="block text-sm font-semibold">Priority<select name="priority" class="mt-1 w-full rounded-lg border-slate-300"><?php foreach(['low','normal','high','urgent'] as $v): ?><option value="<?= e($v) ?>"><?= e(ucfirst($v)) ?></option><?php endforeach; ?></select></label>
    </div>
    <label class="block text-sm font-semibold">Due date/time<input type="datetime-local" name="due_at" class="mt-1 w-full rounded-lg border-slate-300"></label>
    <label class="block text-sm font-semibold">Description<textarea name="description" required rows="3" class="mt-1 w-full rounded-lg border-slate-300" placeholder="Describe the task..."></textarea></label>
    <button class="w-full rounded-xl bg-blue-600 text-white py-3 font-bold">Create task</button>
   </form>
   <?php endif; ?>
  </div>
  <div class="lg:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden">
   <div class="p-5 border-b border-slate-100"><h2 class="text-lg font-bold text-slate-900">Housekeeping task board</h2></div>
   <div class="divide-y divide-slate-100">
   <?php foreach($tasks as $t): ?>
    <div class="p-4 flex flex-wrap gap-3 items-center justify-between">
     <div><div class="font-semibold text-slate-900"><?= e(ucwords(str_replace('_',' ',$t['task_type']))) ?> · <?= e($t['property_name']) ?></div><div class="text-sm text-slate-500"><?= e($t['room_type']??'General task') ?> · <?= e($t['worker_name']??'Unassigned') ?></div><div class="text-xs text-slate-500 mt-1"><?= e($t['description']) ?></div></div>
     <form method="post" class="flex items-center gap-2"><input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>"><input type="hidden" name="action" value="task_status"><input type="hidden" name="task_id" value="<?= (int)$t['id'] ?>"><select name="task_status" class="rounded-lg border-slate-300 text-xs"><?php foreach(['pending','in_progress','completed','cancelled'] as $v): ?><option value="<?= e($v) ?>" <?= $t['task_status']===$v?'selected':'' ?>><?= e(ucwords(str_replace('_',' ',$v))) ?></option><?php endforeach; ?></select><button class="rounded-lg bg-slate-900 text-white px-3 py-2 text-xs font-bold">Save</button></form>
    </div>
   <?php endforeach; ?>
   <?php if(!$tasks): ?><div class="p-8 text-center text-slate-500">No housekeeping tasks created yet.</div><?php endif; ?>
   </div>
  </div>
 </section>
</div>
<script>
const roomOptions=<?= json_encode($roomsByProperty,JSON_HEX_TAG|JSON_HEX_APOS|JSON_HEX_AMP|JSON_HEX_QUOT) ?>;
const workerOptions=<?= json_encode($workersByProperty,JSON_HEX_TAG|JSON_HEX_APOS|JSON_HEX_AMP|JSON_HEX_QUOT) ?>;
const propertySelect=document.getElementById('task-property');
const roomSelect=document.getElementById('task-room');
const workerSelect=document.getElementById('task-worker');
function refreshTaskOptions(){
 const id=propertySelect.value;
 roomSelect.innerHTML='<option value="0">General / no specific room</option>';
 (roomOptions[id]||[]).forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.room_type;roomSelect.appendChild(o);});
 workerSelect.innerHTML='<option value="0">Unassigned</option>';
 (workerOptions[id]||[]).forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.full_name;workerSelect.appendChild(o);});
}
propertySelect?.addEventListener('change',refreshTaskOptions);refreshTaskOptions();
</script>
<?php include __DIR__ . '/../includes/footer.php'; ?>
