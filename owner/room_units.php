<?php
require_once __DIR__.'/../config/db.php';require_once __DIR__.'/../config/auth.php';checkRole('owner');
$owner=(int)$_SESSION['user_id'];
if($_SERVER['REQUEST_METHOD']==='POST'){
 csrf_verify($_POST['_csrf']??null);$action=$_POST['action']??'';
 $roomId=(int)($_POST['room_id']??0);
 $q=$pdo->prepare('SELECT r.*,a.name property_name FROM rooms r JOIN accommodations a ON a.id=r.accommodation_id WHERE r.id=? AND a.owner_id=?');$q->execute([$roomId,$owner]);$room=$q->fetch();
 if(!$room){flash_set('error','Room type not found.');redirect('owner/room_units.php');}
 if($action==='generate'){
  $prefix=trim($_POST['prefix']??'');$start=max(1,(int)($_POST['start']??101));$count=max(1,min(200,(int)($_POST['count']??$room['total_rooms'])));
  $ins=$pdo->prepare('INSERT IGNORE INTO hotel_room_units(room_id,room_number,floor_label) VALUES(?,?,?)');
  $floor=trim($_POST['floor_label']??'')?:null;$made=0;
  for($i=0;$i<$count;$i++){$number=$prefix.($start+$i);$ins->execute([$roomId,$number,$floor]);$made+=$ins->rowCount();}
  flash_set('success',$made.' physical room(s) generated. Existing room numbers were preserved.');
 }
 if($action==='status'){
  $unitId=(int)($_POST['unit_id']??0);$status=$_POST['unit_status']??'';
  if(!in_array($status,['available','occupied','dirty','cleaning','maintenance'],true)){flash_set('error','Invalid room status.');redirect('owner/room_units.php?room_id='.$roomId);}
  $u=$pdo->prepare('UPDATE hotel_room_units SET unit_status=? WHERE id=? AND room_id=?');$u->execute([$status,$unitId,$roomId]);
  flash_set($u->rowCount()?'success':'error',$u->rowCount()?'Room status updated.':'No room status change was made.');
 }
 redirect('owner/room_units.php?room_id='.$roomId);
}
$rooms=$pdo->prepare('SELECT r.id,r.room_type,r.total_rooms,a.name FROM rooms r JOIN accommodations a ON a.id=r.accommodation_id WHERE a.owner_id=? ORDER BY a.name,r.room_type');$rooms->execute([$owner]);$roomTypes=$rooms->fetchAll();
$roomId=(int)($_GET['room_id']??($roomTypes[0]['id']??0));$selected=null;$units=[];
if($roomId){$q=$pdo->prepare('SELECT r.*,a.name property_name FROM rooms r JOIN accommodations a ON a.id=r.accommodation_id WHERE r.id=? AND a.owner_id=?');$q->execute([$roomId,$owner]);$selected=$q->fetch();if($selected){$q=$pdo->prepare('SELECT * FROM hotel_room_units WHERE room_id=? ORDER BY room_number');$q->execute([$roomId]);$units=$q->fetchAll();}}
$activePage='room-units';$pageTitle='Physical Room Inventory';include __DIR__.'/../includes/header.php';
?>
<div class="max-w-7xl mx-auto p-6 md:p-10 space-y-6">
 <div><p class="text-xs uppercase tracking-widest font-bold text-blue-700">Inventory control</p><h1 class="text-3xl font-bold text-slate-900 mt-1">Physical room numbers</h1><p class="text-slate-500 mt-2">Create room numbers such as 101, 102 and 103 under each room category.</p></div>
 <div class="bg-white border rounded-2xl p-5"><label class="block text-sm font-semibold">Choose room category<select class="mt-2 w-full md:w-96 rounded-lg border-slate-300" onchange="location.href='?room_id='+this.value"><?php foreach($roomTypes as $r):?><option value="<?=$r['id']?>" <?=$roomId===(int)$r['id']?'selected':''?>><?=e($r['name'].' — '.$r['room_type'])?></option><?php endforeach;?></select></label></div>
 <?php if($selected):?>
 <div class="grid lg:grid-cols-3 gap-5">
  <form method="post" class="bg-white border rounded-2xl p-5 space-y-3"><h2 class="font-bold text-lg">Generate room numbers</h2><input type="hidden" name="_csrf" value="<?=e(csrf_token())?>"><input type="hidden" name="action" value="generate"><input type="hidden" name="room_id" value="<?=$roomId?>">
   <label class="block text-sm">Prefix (optional)<input name="prefix" class="mt-1 w-full rounded-lg border-slate-300" placeholder="A-"></label>
   <div class="grid grid-cols-2 gap-3"><label class="block text-sm">Start number<input type="number" name="start" value="101" min="1" class="mt-1 w-full rounded-lg border-slate-300"></label><label class="block text-sm">How many<input type="number" name="count" value="<?=max(1,(int)$selected['total_rooms'])?>" min="1" max="200" class="mt-1 w-full rounded-lg border-slate-300"></label></div>
   <label class="block text-sm">Floor / block<input name="floor_label" class="mt-1 w-full rounded-lg border-slate-300" placeholder="Ground floor"></label><button class="w-full bg-blue-600 text-white rounded-xl py-3 font-bold">Generate units</button>
   <p class="text-xs text-slate-500">Only creates missing numbers. It will not overwrite existing room records.</p>
  </form>
  <div class="lg:col-span-2 bg-white border rounded-2xl p-5"><h2 class="font-bold text-lg"><?=e($selected['property_name'])?> · <?=e($selected['room_type'])?></h2><p class="text-sm text-slate-500 mt-1"><?=count($units)?> physical units created</p>
   <div class="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4"><?php foreach($units as $u):?><div class="border rounded-xl p-3"><div class="flex justify-between items-center"><strong>Room <?=e($u['room_number'])?></strong><span class="text-xs text-slate-500"><?=e($u['floor_label']??'')?></span></div><form method="post" class="flex gap-2 mt-3"><input type="hidden" name="_csrf" value="<?=e(csrf_token())?>"><input type="hidden" name="action" value="status"><input type="hidden" name="room_id" value="<?=$roomId?>"><input type="hidden" name="unit_id" value="<?=$u['id']?>"><select name="unit_status" class="min-w-0 flex-1 rounded-lg border-slate-300 text-xs"><?php foreach(['available','occupied','dirty','cleaning','maintenance'] as $s):?><option value="<?=$s?>" <?=$u['unit_status']===$s?'selected':''?>><?=ucfirst($s)?></option><?php endforeach;?></select><button class="bg-slate-900 text-white rounded-lg px-3 text-xs font-bold">Save</button></form></div><?php endforeach;?></div>
   <?php if(!$units):?><p class="text-sm text-slate-500 mt-6">No individual room numbers yet. Generate them to start tracking room status.</p><?php endif;?>
  </div>
 </div>
 <?php else:?><div class="bg-amber-50 border border-amber-200 rounded-xl p-5 text-amber-800">Add a property and room category before creating physical room numbers.</div><?php endif;?>
</div><?php include __DIR__.'/../includes/footer.php';?>