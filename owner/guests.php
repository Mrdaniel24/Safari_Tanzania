<?php
require_once __DIR__.'/../config/db.php';require_once __DIR__.'/../config/auth.php';checkRole('owner');
$owner=(int)$_SESSION['user_id'];
$props=$pdo->prepare('SELECT id,name FROM accommodations WHERE owner_id=? ORDER BY name');$props->execute([$owner]);$properties=$props->fetchAll();
$errors=[];
if($_SERVER['REQUEST_METHOD']==='POST'){
 csrf_verify($_POST['_csrf']??null);$action=$_POST['action']??'';
 if($action==='register_guest'){
  $pid=(int)($_POST['accommodation_id']??0);$name=trim($_POST['full_name']??'');$phone=trim($_POST['phone']??'');$email=trim($_POST['email']??'');$nationality=trim($_POST['nationality']??'');$idtype=$_POST['id_type']??'';$idnum=trim($_POST['id_number']??'');
  $chk=$pdo->prepare('SELECT id FROM accommodations WHERE id=? AND owner_id=?');$chk->execute([$pid,$owner]);
  if(!$chk->fetchColumn()||$name===''||($email!==''&&!filter_var($email,FILTER_VALIDATE_EMAIL))){flash_set('error','Provide a valid property, guest name and email.');redirect('owner/guests.php');}
  $ins=$pdo->prepare('INSERT INTO hotel_guests(accommodation_id,full_name,email,phone,nationality,id_type,id_number,created_by) VALUES(?,?,?,?,?,?,?,?)');
  $ins->execute([$pid,$name,$email?:null,$phone?:null,$nationality?:null,in_array($idtype,['national_id','passport','driving_licence','other'],true)?$idtype:null,$idnum?:null,$owner]);
  flash_set('success','Guest profile registered.');redirect('owner/guests.php?property_id='.$pid);
 }
 if($action==='walkin'){
  $pid=(int)($_POST['accommodation_id']??0);$guestId=(int)($_POST['guest_id']??0);$roomId=(int)($_POST['room_id']??0);$unitId=(int)($_POST['unit_id']??0);$checkin=$_POST['check_in']??'';$checkout=$_POST['check_out']??'';$guests=max(1,(int)($_POST['guests']??1));
  $q=$pdo->prepare('SELECT id FROM accommodations WHERE id=? AND owner_id=?');$q->execute([$pid,$owner]);
  $qg=$pdo->prepare('SELECT id FROM hotel_guests WHERE id=? AND accommodation_id=?');$qg->execute([$guestId,$pid]);
  $qr=$pdo->prepare('SELECT id,price,capacity FROM rooms WHERE id=? AND accommodation_id=?');$qr->execute([$roomId,$pid]);$room=$qr->fetch();
  $qu=$pdo->prepare("SELECT id FROM hotel_room_units WHERE id=? AND room_id=? AND unit_status='available'");$qu->execute([$unitId,$roomId]);
  if(!$q->fetchColumn()||!$qg->fetchColumn()||!$room||!$qu->fetchColumn()||!$checkin||!$checkout||$checkout<=$checkin||$guests>(int)$room['capacity']){
   flash_set('error','Check guest, room, available unit, guest count and dates.');redirect('owner/guests.php?property_id='.$pid);
  }
  $over=$pdo->prepare("SELECT COUNT(*) FROM bookings WHERE assigned_unit_id=? AND booking_status='confirmed' AND check_in < ? AND check_out > ?");
  $over->execute([$unitId,$checkout,$checkin]);
  if((int)$over->fetchColumn()>0){flash_set('error','That room unit already has a reservation for the selected dates.');redirect('owner/guests.php?property_id='.$pid);}
  $nights=(new DateTime($checkin))->diff(new DateTime($checkout))->days;$total=$nights*(float)$room['price'];
  $pdo->beginTransaction();
  try{
   $propertyLock=$pdo->prepare('SELECT id FROM accommodations WHERE id=? FOR UPDATE');$propertyLock->execute([$pid]);$propertyLock->fetchColumn();
   $inventoryCheck=$pdo->prepare("SELECT r.total_rooms,COALESCE(MAX(ri.booked_rooms),0) booked FROM rooms r LEFT JOIN room_inventory ri ON ri.room_id=r.id AND ri.inventory_date>=? AND ri.inventory_date<? WHERE r.id=? GROUP BY r.id FOR UPDATE");
   $inventoryCheck->execute([$checkin,$checkout,$roomId]);$inventory=$inventoryCheck->fetch();
   if(!$inventory || (int)$inventory['booked'] >= (int)$inventory['total_rooms']) throw new DomainException('No remaining inventory for this room category on the selected dates.');
   $ins=$pdo->prepare("INSERT INTO bookings(traveler_id,accommodation_id,room_id,guest_profile_id,assigned_unit_id,check_in,check_out,nights,guests,total_price,booking_status,payment_status,booking_channel) VALUES(NULL,?,?,?,?,?,?,?,?,?,'confirmed','pending','walk_in')");
   $ins->execute([$pid,$roomId,$guestId,$unitId,$checkin,$checkout,$nights,$guests,$total]);
   $bid=(int)$pdo->lastInsertId();
   $pdo->prepare('INSERT INTO booking_items(booking_id,room_id,rooms_booked,price_per_room,subtotal) VALUES(?,?,1,?,?)')->execute([$bid,$roomId,$room['price'],$total]);
   $invStmt=$pdo->prepare("INSERT INTO room_inventory(room_id,inventory_date,booked_rooms) VALUES(?,?,1) ON DUPLICATE KEY UPDATE booked_rooms=booked_rooms+1");
   $period=new DatePeriod(new DateTime($checkin),new DateInterval('P1D'),new DateTime($checkout));
   foreach($period as $night)$invStmt->execute([$roomId,$night->format('Y-m-d')]);
   $pdo->commit();flash_set('success','Walk-in reservation created. Record payment below before guest check-in.');redirect('owner/guests.php?property_id='.$pid.'&booking_id='.$bid);
  }catch(DomainException $e){if($pdo->inTransaction())$pdo->rollBack();flash_set('error',$e->getMessage());redirect('owner/guests.php?property_id='.$pid);}
  catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
 }
 if($action==='record_payment'){
  $bid=(int)($_POST['booking_id']??0);$method=$_POST['payment_method']??'cash';$ref=trim($_POST['reference']??'');
  if(!in_array($method,['card','mobile_money','bank_transfer'],true))$method='card';
  $q=$pdo->prepare("SELECT b.id,b.total_price FROM bookings b JOIN accommodations a ON a.id=b.accommodation_id WHERE b.id=? AND a.owner_id=? AND b.booking_channel='walk_in' AND b.payment_status='pending'");$q->execute([$bid,$owner]);$b=$q->fetch();
  if(!$b){flash_set('error','Walk-in booking not found or already paid.');redirect('owner/guests.php');}
  $pdo->beginTransaction();
  try{$pdo->prepare("INSERT INTO payments(booking_id,amount,payment_method,transaction_reference,payment_status) VALUES(?,?,?,?, 'success')")->execute([$bid,$b['total_price'],$method,$ref?:null]);$pdo->prepare("UPDATE bookings SET payment_status='paid' WHERE id=?")->execute([$bid]);$pdo->commit();flash_set('success','Payment recorded as received.');}
  catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
  redirect('owner/guests.php?booking_id='.$bid);
 }
}
$propertyId=(int)($_GET['property_id']??($properties[0]['id']??0));
$guestsStmt=$pdo->prepare('SELECT * FROM hotel_guests WHERE accommodation_id=? ORDER BY created_at DESC LIMIT 100');$guestsStmt->execute([$propertyId]);$guestRows=$propertyId?$guestsStmt->fetchAll():[];
$roomStmt=$pdo->prepare('SELECT id,room_type,price,capacity FROM rooms WHERE accommodation_id=? ORDER BY room_type');$roomStmt->execute([$propertyId]);$roomRows=$propertyId?$roomStmt->fetchAll():[];
$unitStmt=$pdo->prepare("SELECT u.id,u.room_number,r.id room_id,r.room_type FROM hotel_room_units u JOIN rooms r ON r.id=u.room_id WHERE r.accommodation_id=? AND u.unit_status='available' ORDER BY r.room_type,u.room_number");$unitStmt->execute([$propertyId]);$unitRows=$propertyId?$unitStmt->fetchAll():[];
$recent=$pdo->prepare("SELECT b.*,g.full_name guest_name,r.room_type,u.room_number FROM bookings b LEFT JOIN hotel_guests g ON g.id=b.guest_profile_id JOIN rooms r ON r.id=b.room_id LEFT JOIN hotel_room_units u ON u.id=b.assigned_unit_id WHERE b.accommodation_id=? AND b.booking_channel='walk_in' ORDER BY b.created_at DESC LIMIT 15");$recent->execute([$propertyId]);$walkins=$propertyId?$recent->fetchAll():[];
$activePage='guests';$pageTitle='Guest Registration & Walk-ins';include __DIR__.'/../includes/header.php';
?>
<div class="max-w-7xl mx-auto p-6 md:p-10 space-y-6">
 <div><p class="text-xs uppercase tracking-widest font-bold text-blue-700">Reception</p><h1 class="text-3xl font-bold text-slate-900 mt-1">Guest profiles & walk-in reservations</h1><p class="text-slate-500 mt-2">Register guests, create front-desk reservations and record payments.</p></div>
 <div class="bg-white border rounded-2xl p-5"><label class="text-sm font-semibold">Property<select class="block mt-2 w-full md:w-96 rounded-lg border-slate-300" onchange="location.href='?property_id='+this.value"><?php foreach($properties as $p):?><option value="<?=$p['id']?>" <?=$propertyId===(int)$p['id']?'selected':''?>><?=e($p['name'])?></option><?php endforeach;?></select></label></div>
 <div class="grid lg:grid-cols-2 gap-5">
  <form method="post" class="bg-white border rounded-2xl p-5 space-y-3"><h2 class="font-bold text-lg">Register guest</h2><input type="hidden" name="_csrf" value="<?=e(csrf_token())?>"><input type="hidden" name="action" value="register_guest"><input type="hidden" name="accommodation_id" value="<?=$propertyId?>">
   <label class="block text-sm">Full name<input required name="full_name" class="mt-1 w-full rounded-lg border-slate-300"></label><div class="grid grid-cols-2 gap-3"><label class="block text-sm">Phone<input name="phone" class="mt-1 w-full rounded-lg border-slate-300"></label><label class="block text-sm">Email<input type="email" name="email" class="mt-1 w-full rounded-lg border-slate-300"></label></div>
   <div class="grid grid-cols-2 gap-3"><label class="block text-sm">Nationality<input name="nationality" class="mt-1 w-full rounded-lg border-slate-300"></label><label class="block text-sm">ID type<select name="id_type" class="mt-1 w-full rounded-lg border-slate-300"><option value="">Not provided</option><option value="national_id">National ID</option><option value="passport">Passport</option><option value="driving_licence">Driving licence</option><option value="other">Other</option></select></label></div><label class="block text-sm">ID / Passport number<input name="id_number" class="mt-1 w-full rounded-lg border-slate-300"></label><button class="bg-blue-600 text-white rounded-xl px-5 py-3 font-bold">Save guest profile</button>
  </form>
  <form method="post" class="bg-white border rounded-2xl p-5 space-y-3"><h2 class="font-bold text-lg">Create walk-in reservation</h2><input type="hidden" name="_csrf" value="<?=e(csrf_token())?>"><input type="hidden" name="action" value="walkin"><input type="hidden" name="accommodation_id" value="<?=$propertyId?>">
   <label class="block text-sm">Registered guest<select name="guest_id" required class="mt-1 w-full rounded-lg border-slate-300"><option value="">Choose guest</option><?php foreach($guestRows as $g):?><option value="<?=$g['id']?>"><?=e($g['full_name'].' · '.($g['phone']??'No phone'))?></option><?php endforeach;?></select></label>
   <label class="block text-sm">Room category<select name="room_id" id="walkin-room" required class="mt-1 w-full rounded-lg border-slate-300"><?php foreach($roomRows as $r):?><option value="<?=$r['id']?>"><?=e($r['room_type'].' · TZS '.number_format($r['price']).' / night')?></option><?php endforeach;?></select></label>
   <label class="block text-sm">Available physical room<select name="unit_id" id="walkin-unit" required class="mt-1 w-full rounded-lg border-slate-300"><?php foreach($unitRows as $u):?><option data-room="<?=$u['room_id']?>" value="<?=$u['id']?>"><?=e($u['room_type'].' · Room '.$u['room_number'])?></option><?php endforeach;?></select></label>
   <div class="grid grid-cols-2 gap-3"><label class="block text-sm">Check-in<input required type="date" name="check_in" min="<?=date('Y-m-d')?>" value="<?=date('Y-m-d')?>" class="mt-1 w-full rounded-lg border-slate-300"></label><label class="block text-sm">Check-out<input required type="date" name="check_out" value="<?=date('Y-m-d',strtotime('+1 day'))?>" class="mt-1 w-full rounded-lg border-slate-300"></label></div>
   <label class="block text-sm">Guests<input type="number" name="guests" min="1" value="1" class="mt-1 w-full rounded-lg border-slate-300"></label><button class="bg-slate-900 text-white rounded-xl px-5 py-3 font-bold">Create reservation</button>
   <p class="text-xs text-slate-500">Reservation is created with payment pending. Record verified payment below before check-in.</p>
  </form>
 </div>
 <section class="bg-white border rounded-2xl overflow-hidden"><div class="p-5 border-b"><h2 class="font-bold text-lg">Recent walk-in reservations</h2></div><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-slate-50 text-slate-500"><tr><th class="p-4 text-left">Guest / Room</th><th class="p-4 text-left">Dates</th><th class="p-4 text-left">Amount</th><th class="p-4 text-left">Payment</th><th class="p-4 text-left">Action</th></tr></thead><tbody class="divide-y"><?php foreach($walkins as $b):?><tr><td class="p-4"><b><?=e($b['guest_name']??'Guest')?></b><div class="text-xs text-slate-500"><?=e($b['room_type'].' · '.($b['room_number']??'Unit not assigned'))?></div></td><td class="p-4"><?=e($b['check_in'].' → '.$b['check_out'])?></td><td class="p-4">TZS <?=number_format((float)$b['total_price'])?></td><td class="p-4"><?=e($b['payment_status'])?></td><td class="p-4"><?php if($b['payment_status']==='pending'):?><form method="post" class="flex gap-2 items-center"><input type="hidden" name="_csrf" value="<?=e(csrf_token())?>"><input type="hidden" name="action" value="record_payment"><input type="hidden" name="booking_id" value="<?=$b['id']?>"><select name="payment_method" class="rounded-lg border-slate-300 text-xs"><option value="cash">Cash</option><option value="card">Card</option><option value="mobile_money">Mobile money</option><option value="bank_transfer">Bank transfer</option></select><input name="reference" placeholder="Reference" class="w-28 rounded-lg border-slate-300 text-xs"><button class="bg-emerald-600 text-white rounded-lg px-3 py-2 text-xs font-bold">Record paid</button></form><?php else:?><span class="text-emerald-700 font-semibold">Paid</span><?php endif;?></td></tr><?php endforeach;?><?php if(!$walkins):?><tr><td colspan="5" class="p-8 text-center text-slate-500">No walk-in reservations yet.</td></tr><?php endif;?></tbody></table></div></section>
 <section class="bg-white border rounded-2xl overflow-hidden"><div class="p-5 border-b"><h2 class="font-bold text-lg">Guest directory</h2><p class="text-sm text-slate-500 mt-1"><?=count($guestRows)?> recent guest profile(s) for this property</p></div><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-slate-50"><tr><th class="p-4 text-left">Guest</th><th class="p-4 text-left">Contact</th><th class="p-4 text-left">Nationality</th><th class="p-4 text-left">Identification</th><th class="p-4 text-left">Registered</th></tr></thead><tbody class="divide-y"><?php foreach($guestRows as $g):?><tr><td class="p-4 font-semibold"><?=e($g['full_name'])?></td><td class="p-4"><?=e($g['phone']??'—')?><div class="text-xs text-slate-500"><?=e($g['email']??'')?></div></td><td class="p-4"><?=e($g['nationality']??'—')?></td><td class="p-4"><?=e($g['id_type']??'—')?> <?=e($g['id_number']??'')?></td><td class="p-4"><?=e($g['created_at'])?></td></tr><?php endforeach;?><?php if(!$guestRows):?><tr><td colspan="5" class="p-8 text-center text-slate-500">No guest profiles registered yet.</td></tr><?php endif;?></tbody></table></div></section>
</div>
<script>
const rooms=[...document.querySelectorAll('#walkin-room option')],units=[...document.querySelectorAll('#walkin-unit option')],roomSel=document.getElementById('walkin-room'),unitSel=document.getElementById('walkin-unit');
function filterUnits(){const id=roomSel.value;units.forEach(o=>o.hidden=o.dataset.room!==id);const first=units.find(o=>o.dataset.room===id);if(first)unitSel.value=first.value;}
roomSel?.addEventListener('change',filterUnits);filterUnits();
</script>
<?php include __DIR__.'/../includes/footer.php';?>