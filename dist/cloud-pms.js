'use strict';
const optionPairs=values=>values.map(v=>[v,v]);
function rateQuote(roomId,start,end){
 const room=data.rooms.find(r=>r.id===roomId);if(!room||!start||!end||start>=end)return null;
 let total=0,nights=0;const breakdown=[];
 for(let d=Date.parse(start);d<Date.parse(end)&&nights<366;d+=86400000){
  const night=new Date(d).toISOString().slice(0,10),rule=data.rates.find(r=>r.room_id===roomId&&r.start_date<=night&&r.end_date>night);
  if(rule?.closed)return {closed:night};const rate=rule?rule.rate:room.rate;total+=rate;nights++;breakdown.push([night,rate]);
 }
 return {total,nights,breakdown};
}
function renderRates(){
 const {rooms,rates}=data;
 const roomName=id=>rooms.find(r=>r.id===id)?.number||'—';
 return metrics([['Room rates',rooms.length,'Individual room prices','rooms'],['Scheduled rules',rates.length,'Date-specific overrides','calendar'],['Stop-sell rules',rates.filter(r=>r.closed).length,'Closed periods','check'],['Lowest base rate',rooms.length?money(Math.min(...rooms.map(r=>r.rate))):money(0),'Nightly rate','money']])+
 (rooms.length?disclosure('Add a seasonal rate or stop-sell period',form('rate',[field('Room',select('roomId',rooms.map(r=>[r.id,r.number+' · '+r.type]))),field('Start date',input('start','date','value="'+day()+'"')),field('End date (exclusive)',input('end','date','value="'+offset(day(),7)+'"')),field('Nightly rate (TZS)',input('rate','number','min="0" step="1"')),field('Maximum guests',input('capacity','number','min="1" max="20" value="2"')),field('Availability',select('availability',[['open','Open for sale'],['closed','Stop sell']]))],'Save rate rule'),!rates.length):panel('Set up rooms',empty('No room inventory','Add a room first to manage prices.','#rooms','Room inventory'))) +
 panel('Rate schedule',table(['Room','Start','End (exclusive)','Nightly rate','Availability','Action'],rates.map(r=>[esc(roomName(r.room_id)),esc(r.start_date),esc(r.end_date),money(r.rate),badge(r.closed?'Maintenance':'Available'),'<button data-op="rate-delete" data-id="'+esc(r.id)+'">Remove</button>'])),'Newest overlapping rule takes priority; existing reservations retain their quoted price.')+
 panel('Base room rates',table(['Room','Room type','Nightly rate'],rooms.map(r=>[esc(r.number),esc(r.type),money(r.rate)])));
}
function renderSuppliers(){
 return metrics([['Suppliers',data.suppliers.length,'Vendor directory','staff'],['Stock receipts',data.movements.filter(m=>m.quantity>0).length,'All inbound movements','receipt'],['Supplier receipts',data.movements.filter(m=>m.quantity>0&&m.supplier_id).length,'Linked to a supplier','receipt'],['Item catalogue',data.stock.length,'Inventory SKUs','rooms']])+
 (isManage()?disclosure('Register supplier',form('supplier',[field('Supplier name',input('name')),field('Phone (optional)','<input name="phone">'),field('Email (optional)','<input name="email" type="email">')],'Save supplier'),!data.suppliers.length):'')+
 panel('Supplier directory',table(['Supplier','Phone','Email','Received movements'],data.suppliers.map(s=>[esc(s.name),esc(s.phone||'—'),esc(s.email||'—'),data.movements.filter(m=>m.supplier_id===s.id&&m.quantity>0).length])),'Supplier information is linked to stock receipts');
}
function renderInventory(){
 const {stock,movements,suppliers,menu,links}=data;
 const name=id=>stock.find(i=>i.id===id)?.name||'—';
 const vendor=id=>suppliers.find(s=>s.id===id)?.name||'—';
 return metrics([['Stock items',stock.length,'Registered inventory SKUs','rooms'],['Low stock',stock.filter(i=>i.balance<=i.reorder_level).length,'At or below reorder level','check'],['Stock receipts',movements.filter(m=>m.quantity>0).length,'Inbound transactions','receipt'],['Stock issues',movements.filter(m=>m.quantity<0).length,'Outbound and POS usage','dining']])+
 (isManage()?disclosure('Add stock item',form('stock-item',[field('SKU',input('sku')),field('Item name',input('name')),field('Department',select('department',optionPairs(['Restaurant','Bar','Housekeeping','Maintenance','General']))),field('Unit',select('unit',optionPairs(['Piece','Bottle','Kg','Litre','Pack']))),field('Reorder level',input('reorder','number','min="0" step="any" value="0"'))],'Add item'),!stock.length):'')+
 panel('Inventory balances',table(['SKU / item','Department','Unit','On hand','Reorder level','Status'],stock.map(i=>['<strong>'+esc(i.name)+'</strong><small>'+esc(i.sku)+'</small>',esc(i.department),esc(i.unit),Number(i.balance).toLocaleString('en-TZ'),i.reorder_level,badge(i.balance<=i.reorder_level?'Dirty':'Available')+(i.balance<=i.reorder_level?' Low stock':'')])),'Balances calculate from committed stock movements.')+
 (stock.length?disclosure('Receive or issue stock',form('stock-move',[field('Item',select('itemId',stock.map(i=>[i.id,i.name+' · '+i.balance+' '+i.unit]))),field('Direction',select('direction',[['in','Receive / purchase'],['out','Issue / consumption']])),field('Quantity',input('quantity','number','min="0.01" step="any"')),field('Supplier (optional)',select('supplierId',[['','No supplier'],...suppliers.map(s=>[s.id,s.name])]).replace(' required','')),field('Unit cost (TZS)',input('unitCost','number','min="0" value="0"')),field('Reason',input('reason')),field('Reference (optional)','<input name="reference">')],'Record movement')):'')+
 (isManage()&&stock.length&&menu.length?disclosure('Link restaurant menu to inventory',form('stock-link',[field('Menu item',select('menuId',menu.map(m=>[m.id,m.name]))),field('Stock item',select('itemId',stock.map(i=>[i.id,i.name+' ('+i.unit+')']))),field('Units consumed per quantity sold',input('units','number','min="0.01" step="any" value="1"'))],'Save link')):'')+
 panel('POS stock links',table(['Menu item','Inventory item','Units per sale'],links.map(l=>[esc(menu.find(m=>m.id===l.menu_id)?.name||'—'),esc(name(l.item_id)),l.units])),'Linked items are deducted automatically on order creation.')+
 panel('Stock movement ledger',table(['Date','Item','Direction','Quantity','Supplier','Reason','Reference','Unit cost'],movements.map(m=>[esc(recordDay(m.created_at)),esc(name(m.item_id)),m.quantity>0?'Stock in':'Stock out',Math.abs(m.quantity),esc(vendor(m.supplier_id)),esc(m.reason),esc(m.reference||'—'),money(m.unit_cost)])));
}
function renderNightAudit(){
 const f=finance(day(),day()),cash=f.room.filter(p=>p.method==='Cash').reduce((n,p)=>n+p.amount,0)+f.pos.filter(o=>o.payment_method==='Cash').reduce((n,o)=>n+o.total,0)-f.expenses.filter(e=>e.method==='Cash').reduce((n,e)=>n+e.amount,0);
 const arrivals=data.bookings.filter(b=>b.status==='Confirmed'&&b.arrival<=day()).length,departures=data.bookings.filter(b=>due(b)).length,open=data.orders.filter(o=>o.status==='Open').length;
 const exists=data.audits.some(a=>a.business_date===day());
 return metrics([['Room receipts',money(f.roomTotal),'Today','rooms'],['POS receipts',money(f.posTotal),'Today','dining'],['Expenses',money(f.cost),'Today','receipt'],['Net cash movement',money(f.net),'Today','money']])+
 panel('Daily reconciliation',table(['Operational check','Value'],[['Arrivals still pending',arrivals],['Departures due',departures],['Open service orders',open],['Expected physical cash',money(cash)]]),'Review operational exceptions before recording your daily snapshot.')+
 (exists?panel('Business date recorded','<p>Today’s reconciliation snapshot has already been saved.</p>'):isManage()?disclosure('Record night audit',form('night-audit',[field('Counted cash (TZS)',input('counted','number','min="0"')),field('Reconciliation note',input('note'))],'Record daily snapshot'),true):'')+
 panel('Night audit archive',table(['Business date','Room receipts','POS receipts','Expenses','Expected cash','Counted cash','Variance','Note'],data.audits.map(a=>[esc(a.business_date),money(a.room_receipts),money(a.pos_receipts),money(a.expenses),money(a.expected_cash),money(a.counted_cash),money(a.counted_cash-a.expected_cash),esc(a.note)])),'Saved snapshots are retained for reconciliation history. Transactions can still be recorded after the snapshot.');
}
function updateReservationQuote(formEl){
 const target=$('#booking-quote');if(!target||!formEl)return;
 const q=rateQuote(formEl.elements.roomId.value,formEl.elements.arrival.value,formEl.elements.departure.value);
 target.textContent=q?.closed?'Stop sell: '+q.closed:q?money(q.total)+' · '+q.nights+' night(s)':'Select valid room and stay dates';
}

'use strict';
const $=id=>document.querySelector(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=v=>'TZS '+Number(v||0).toLocaleString('en-TZ');
const icons={
 dashboard:'<rect x="3" y="3" width="7" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/>',
 rooms:'<path d="M3 18v-8m18 8V8H9a3 3 0 0 0-3 3v7M3 14h18M3 18v3m18-3v3"/><path d="M6 10H3"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
 guests:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 money:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18m-14 5h3"/>',
 check:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 12 3 3 6-6"/>',
 dining:'<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M18 3v18m0-18a5 5 0 0 0-4 5v5h4"/>',
 report:'<path d="M3 3v18h18M8 15v-4m5 4V7m5 8V4"/>',
 staff:'<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-5a4 4 0 0 1 4 4v1"/>',
 receipt:'<path d="M5 3h14v19l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h6m-6 4h4"/>',
 arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>'
};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.dashboard)+'</svg>';
const panel=(title,body,subtitle='',action='')=>'<section class="panel"><div class="panel-head"><div><h2>'+title+'</h2>'+(subtitle?'<p>'+subtitle+'</p>':'')+'</div>'+action+'</div>'+body+'</section>';
const empty=(title,detail,link='',label='')=>'<div class="empty"><span class="empty-icon">'+icon('dashboard')+'</span><strong>'+title+'</strong><p>'+detail+'</p>'+(link?'<a class="secondary-button" href="'+link+'">'+label+'</a>':'')+'</div>';
const table=(heads,rows,emptyMessage='No records in this view.')=>rows.length?'<div class="table-wrap"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty('No records yet',emptyMessage);
const metrics=rows=>'<div class="metric-grid">'+rows.map(([label,value,detail='',symbol='dashboard'])=>'<article class="metric-card"><div class="metric-top"><span>'+label+'</span><span class="metric-icon">'+icon(symbol)+'</span></div><strong>'+value+'</strong><small>'+detail+'</small></article>').join('')+'</div>';
const input=(name,type='text',extra='')=>'<input name="'+name+'" type="'+type+'" '+extra+' required>';
const select=(name,rows)=>'<select name="'+name+'" required>'+rows.map(([id,label])=>'<option value="'+esc(id)+'">'+esc(label)+'</option>').join('')+'</select>';
const field=(name,body)=>'<label>'+name+body+'</label>';
const form=(action,fields,label)=>'<form class="form-grid" data-action="'+action+'">'+fields.join('')+'<button>'+label+'</button></form>';
const disclosure=(title,body,open=false)=>'<details class="form-panel" '+(open?'open':'')+'><summary>'+title+'</summary>'+body+'</details>';
const statusClass=s=>({'Checked in':'Occupied','Confirmed':'Available','Checked out':'Cleaning','Cancelled':'Maintenance','Expired':'Maintenance','Pending':'Dirty'}[s]||s);
const badge=s=>'<span class="state '+esc(statusClass(s))+'">'+esc(s)+'</span>';
const dateLabel=d=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function offset(d,n){const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);}
function recordDay(timestamp){return timestamp?new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(timestamp.replace(' ','T')+'Z')):'';}
const methods=['Cash','Mobile money','Card','Bank transfer'];
const statusColors={Available:'#52a880',Occupied:'#6091cb',Dirty:'#d6a049',Cleaning:'#9478c8',Maintenance:'#c86d64'};
const routes={
 overview:['Overview','dashboard'],rates:['Rates & availability','calendar'],inventory:['Inventory & stores','rooms'],suppliers:['Suppliers','staff'],purchases:['Purchase orders','receipt'],listing:['Online listing','rooms'],audit:['Night audit','check'],frontdesk:['Front desk','check'],bookings:['Reservations','calendar'],calendar:['Room calendar','calendar'],rooms:['Room inventory','rooms'],guests:['Guest profiles','guests'],payments:['Guest folios','receipt'],housekeeping:['Housekeeping','check'],pos:['Restaurant POS','dining'],menu:['Menu management','dining'],expenses:['Expenses','money'],reports:['Financial reports','report'],staff:['Staff access','staff']
};
const groups=[['WORKSPACE',['overview']],['FRONT OFFICE',['frontdesk','bookings','calendar','rooms','guests','payments']],['OPERATIONS',['housekeeping','pos','menu','inventory','suppliers','purchases']],['MANAGEMENT',['listing','rates','expenses','reports','audit','staff']]];
let workspace,activeId=new URLSearchParams(location.search).get('property')||'',data=null,busy=false,calendarStart=day(),roomFilter='all',bookingFilter='all',bookingSourceFilter='all',bookingQuery='',reportPeriod='month',activeFolio='';
const content=$('#content'),msg=$('#message');
const isManage=()=>['owner','manager'].includes(data?.role);
const isReception=()=>['owner','manager','receptionist'].includes(data?.role);
const isOperator=()=>['owner','manager','cashier'].includes(data?.role);
const canPay=()=>['owner','manager','cashier','receptionist'].includes(data?.role);
const canClean=()=>['owner','manager','receptionist','housekeeping'].includes(data?.role);
async function api(path,body){
 const options=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
 const response=await fetch('/api/'+path,options);
 const result=await response.json().catch(()=>({error:'Server response unavailable'}));
 if(!response.ok){const error=new Error(result.error||'Request failed');error.status=response.status;throw error;}return result;
}
function notify(text,error=false){msg.textContent=text;msg.classList.toggle('error',error);}
function allowedRoutes(){
 if(data.role==='housekeeping')return ['overview','rooms','housekeeping'];
 if(data.role==='cashier')return ['overview','payments','pos','inventory','suppliers','purchases','expenses','reports','audit'];
 return ['overview','frontdesk','bookings','calendar','rooms','guests','payments','housekeeping',...(isManage()?['pos','menu','inventory','suppliers','purchases','listing','rates','expenses','reports','audit']:[]),...(data.role==='owner'?['staff']:[])];
}
function propertyForm(){return panel('Create a hotel workspace',form('create-property',[field('Hotel name',input('name')),field('Region',input('region'))],'Create property'),'Create a real hotel only if you are authorized to manage it.')+panel('Try the connected booking flow','<p class="panel-note">Create a clearly labelled training hotel with five rooms in the same shared database. Then place a booking from the public website and see it here.</p><button class="primary-button" data-training>Create training hotel</button>');}
async function refresh(){
 workspace=await api('workspace');
 $('#platform-link').hidden=!workspace.platformAdmin;
 if(!workspace.properties.some(p=>p.id===activeId))activeId=workspace.properties[0]?.id||'';
 $('#properties').innerHTML='<option value="">Create another property</option>'+workspace.properties.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===activeId?'selected':'')+'>'+esc(p.name)+'</option>').join('');
 $('#properties').value=activeId;
 data=activeId?await api('properties/'+activeId):null;
 render();
}
function folio(b){
 const orders=data.orders.filter(o=>o.booking_id===b.id);
 const service=orders.reduce((n,o)=>n+o.total,0),servicePaid=orders.filter(o=>o.status==='Paid').reduce((n,o)=>n+o.total,0);
 return {orders,service,servicePaid,balance:b.total-b.paid+service-servicePaid,total:b.total+service,paid:b.paid+servicePaid};
}
function finance(start,end){
 const room=data.payments.filter(p=>recordDay(p.created_at)>=start&&recordDay(p.created_at)<=end);
 const pos=data.orders.filter(o=>o.status==='Paid'&&recordDay(o.paid_at)>=start&&recordDay(o.paid_at)<=end);
 const expenses=data.expenses.filter(e=>e.expense_date>=start&&e.expense_date<=end);
 const roomTotal=room.reduce((n,p)=>n+p.amount,0),posTotal=pos.reduce((n,o)=>n+o.total,0),cost=expenses.reduce((n,e)=>n+e.amount,0);
 return {room,pos,expenses,roomTotal,posTotal,cost,net:roomTotal+posTotal-cost};
}
const stamp=v=>v?new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v))+' EAT':'—';
const due=b=>b.status==='Checked in'&&(b.departure_at?Date.parse(b.departure_at)<=Date.now():b.departure<=day());
const billable=b=>!['Cancelled','Expired','Pending'].includes(b.status);
const bookingRef=b=>b.legacy_reference||b.id.slice(0,8).toUpperCase();
function bookingAction(b){
 let actions=billable(b)?'<button data-folio="'+esc(b.id)+'">Folio</button>':'';
 if(isReception()&&b.status==='Pending')actions+=' <button data-op="hold-confirm" data-id="'+esc(b.id)+'">Confirm hold</button> <button data-op="booking-cancel" data-id="'+esc(b.id)+'">Release</button>';
 if(isReception()&&b.status==='Confirmed'&&b.arrival<=day()&&b.departure>=day())actions+=' <button data-op="check-in" data-id="'+esc(b.id)+'">Sign in</button>';
 if(isReception()&&b.status==='Confirmed'&&b.paid===0)actions+=' <button data-op="booking-cancel" data-id="'+esc(b.id)+'">Cancel</button>';
 if(isReception()&&b.status==='Checked in')actions+=' <button data-op="check-out" data-id="'+esc(b.id)+'">Sign out</button>';
 return actions||'—';
}
function onlineBooking(b){return b.source==='Safari website';}
function websiteInbox(rows){
 const pending=rows.filter(b=>onlineBooking(b)&&b.status==='Pending').sort((a,b)=>String(a.hold_until).localeCompare(String(b.hold_until)));
 if(!pending.length)return '<div class="inbox-clear"><span class="inbox-check">'+icon('check')+'</span><div><strong>No pending website requests</strong><p>New bookings from Safari Tanzania will appear here automatically.</p></div></div>';
 return '<div class="website-inbox">'+pending.map(b=>'<article class="inbox-row"><div class="inbox-guest"><div class="inbox-avatar">'+esc((b.guest||'G').slice(0,2).toUpperCase())+'</div><div><strong>'+esc(b.guest)+'</strong><small>'+esc(bookingRef(b))+' · Safari website</small><small>'+esc(b.guest_phone||'')+'</small></div></div><div><span class="inbox-label">Room & stay</span><strong>Room '+esc(b.room)+'</strong><small>'+esc(b.arrival)+' – '+esc(b.departure)+'</small></div><div><span class="inbox-label">Booking value</span><strong>'+money(b.total)+'</strong><small>Not paid</small></div><div><span class="inbox-label">Confirm before</span><span class="inbox-deadline">'+esc(stamp(b.hold_until))+'</span></div><div class="inbox-actions">'+bookingAction(b)+'</div></article>').join('')+'</div>';
}
function bookingResults(){
 const query=bookingQuery.trim().toLowerCase();
 return data.bookings.filter(b=>(bookingFilter==='all'||b.status===bookingFilter)&&(bookingSourceFilter==='all'||(bookingSourceFilter==='website'?onlineBooking(b):!onlineBooking(b)))&&(!query||[b.id,b.legacy_reference,b.guest,b.guest_phone,b.room,b.source].some(v=>String(v||'').toLowerCase().includes(query)))).sort((a,b)=>(a.status==='Pending'?0:1)-(b.status==='Pending'?0:1)||String(b.created_at||b.arrival).localeCompare(String(a.created_at||a.arrival)));
}
function renderBookingResults(){
 const el=$('#reservation-results');if(el)el.innerHTML=bookingTable(bookingResults());
 const total=$('#register-count');if(total)total.textContent=bookingResults().length+' reservations';
}
function bookingTable(rows){
 return table(['Guest / Booking','Room','Arrival','Departure / expiry','Status','Balance','Action'],rows.map(b=>['<strong>'+esc(b.guest)+'</strong><small>'+esc(bookingRef(b))+' · '+esc(b.source)+'</small>'+(b.guest_phone?'<small>'+esc(b.guest_phone)+'</small>':'')+(b.legacy_reference?'<small>Imported trial · '+esc(b.legacy_payment_status||'unknown')+' (demo)</small>':''),esc(b.room),esc(b.arrival_at?stamp(b.arrival_at):b.arrival),esc(b.checked_out_at?stamp(b.checked_out_at):b.departure_at?stamp(b.departure_at):b.departure)+(b.status==='Pending'?'<small>Hold expires '+esc(stamp(b.hold_until))+'</small>':''),badge(b.status),b.status==='Pending'?'Not paid':billable(b)?money(folio(b).balance):'—',bookingAction(b)]),'No reservation records for this filter.');
}
function occupancyPanel(){
 const occupied=data.rooms.filter(r=>r.status==='Occupied').length,percent=data.rooms.length?Math.round(occupied/data.rooms.length*100):0;
 return panel('Room occupancy','<div class="occupancy"><div class="ring" style="--rate:'+percent+'%"><div><strong>'+percent+'%</strong><small>'+occupied+' / '+data.rooms.length+' rooms</small></div></div><div class="status-list">'+Object.entries(statusColors).map(([s,color])=>'<div class="status-line"><i style="--status:'+color+'"></i>'+s+'<strong>'+data.rooms.filter(r=>r.status===s).length+'</strong></div>').join('')+'</div></div>','Live physical room status','<a class="secondary-button" href="#rooms">Room plan</a>');
}
function frontDeskPanel(){
 const arrival=data.bookings.filter(b=>b.status==='Confirmed'&&b.arrival<=day()).length,departure=data.bookings.filter(b=>due(b)).length,inhouse=data.bookings.filter(b=>b.status==='Checked in').length,dirty=data.rooms.filter(r=>['Dirty','Cleaning'].includes(r.status)).length;
 return panel('Front desk today',[['Arrivals due',arrival,'Expected and outstanding check-ins','calendar'],['Departures due',departure,'Guests due to check out','check'],['In-house stays',inhouse,'Guests currently staying','rooms'],['Rooms to clean',dirty,'Housekeeping queue','check']].map(([label,value,detail,symbol])=>'<div class="activity-row"><div><span class="activity-mark">'+icon(symbol)+'</span><div>'+label+'<small>'+detail+'</small></div></div><strong>'+value+'</strong></div>').join(''),'Daily operating priorities','<a class="secondary-button" href="#frontdesk">Open front desk</a>');
}
function revenuePanel(){
 const days=Array.from({length:7},(_,i)=>offset(day(),i-6)),values=days.map(d=>{const f=finance(d,d);return f.roomTotal+f.posTotal;});
 const max=Math.max(1,...values),total=values.reduce((n,v)=>n+v,0);
 return panel('Seven-day receipts','<div class="bar-chart">'+days.map((d,i)=>'<div class="bar-group"><i title="'+money(values[i])+'" style="height:'+Math.max(2,values[i]/max*85)+'%"></i><small>'+dateLabel(d)+'</small></div>').join('')+'</div><div class="chart-legend"><span>Recorded room and POS receipts</span><strong>'+money(total)+'</strong></div>','Actual payment records','<a class="secondary-button" href="#reports">Reports</a>');
}
function roomCards(){
 const rooms=data.rooms.filter(r=>roomFilter==='all'||r.status===roomFilter);
 if(!rooms.length)return empty('No matching rooms','Add a room or change the status filter.');
 return '<div class="room-grid">'+rooms.map(r=>'<article class="room-card '+esc(r.status)+'"><div class="room-top"><strong>'+esc(r.number)+'</strong>'+badge(r.status)+'</div><span>'+esc(r.type)+'</span><small>'+money(r.rate)+' / night</small>'+(r.status!=='Occupied'&&canClean()?'<select data-room="'+esc(r.id)+'" aria-label="Room '+esc(r.number)+' status">'+Object.keys(statusColors).filter(s=>s!=='Occupied').map(s=>'<option '+(s===r.status?'selected':'')+'>'+s+'</option>').join('')+'</select>':'')+'</article>').join('')+'</div>';
}
function calendarPanel(){
 const days=Array.from({length:14},(_,i)=>offset(calendarStart,i));
 const rows=data.rooms.map(room=>['<strong>'+esc(room.number)+'</strong><small>'+esc(room.type)+'</small>',...days.map(d=>{const b=data.bookings.find(b=>b.room_id===room.id&&['Confirmed','Checked in','Pending'].includes(b.status)&&(b.arrival_at&&b.departure_at?Date.parse(b.arrival_at)<Date.parse(offset(d,1)+'T00:00:00+03:00')&&Date.parse(b.departure_at)>Date.parse(d+'T00:00:00+03:00'):b.arrival<=d&&b.departure>d));return b?'<button class="cell-booked '+(b.status==='Checked in'?'inhouse':'')+'" data-folio="'+esc(b.id)+'">'+esc(b.guest)+'</button>':room.status==='Maintenance'?badge('Maintenance'):'<span class="cell-open">—</span>';})]);
 return panel('Room calendar','<div class="calendar-nav filters"><button class="secondary-button" data-calendar="-14">Previous 14 days</button><input type="date" id="calendar-start" value="'+esc(calendarStart)+'" aria-label="Calendar start"><button class="secondary-button" data-calendar="14">Next 14 days</button><button class="secondary-button" data-calendar="today">Today</button></div><div class="calendar-wrap">'+table(['Room',...days.map(dateLabel)],rows,'Add room inventory to display the calendar.')+'</div>','Reservations by physical room · 14-day availability');
}
function render(){
 if(!workspace)return;
 $('#trial-banner').hidden=!data?.property.training;
 const plan=$('#subscription-banner');
 if(data&&!data.property.training){const ends=[data.property.trial_ends_at,data.property.subscription_ends_at].filter(Boolean).sort().at(-1);plan.hidden=false;plan.textContent='Marketplace approval: '+data.property.approval+' · Access '+(ends&&new Date(ends)>new Date()?'valid through '+stamp(ends):'expired — renew subscription for new reservations');}else plan.hidden=true;
 $('#subtitle').textContent=data?data.property.name+' · '+data.property.region+(data.property.training?' · Training property':''):'Choose or create your first property.';
 $('#property-name').textContent=data?.property.name||'Hotel workspace';$('#property-region').textContent=data?.property.region||'Shared database';$('#account-role').textContent=data?.role||'Owner';
 $('#account-name').textContent=workspace.user.email.split('@')[0];$('#user-avatar').textContent=workspace.user.email.slice(0,2).toUpperCase();
 $('#date-label').textContent=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Dar_es_Salaam'}).format(new Date());
 $('#quick-book').hidden=!isReception();
 if(!data){$('#navigation').innerHTML='';$('#heading').textContent='Your hotels';$('#breadcrumb').textContent='Your hotels';content.innerHTML=propertyForm();return;}
 const allowed=allowedRoutes(),requested=location.hash.slice(1),route=allowed.includes(requested)?requested:'overview';
 $('#navigation').innerHTML=groups.map(([label,items])=>{const list=items.filter(r=>allowed.includes(r));return list.length?'<span class="nav-label">'+label+'</span>'+list.map(r=>'<a href="#'+r+'" '+(r===route?'aria-current="page"':'')+'><span class="nav-icon">'+icon(routes[r][1])+'</span>'+routes[r][0]+'</a>').join(''):'';}).join('');
 $('#heading').textContent=route==='overview'?'Hotel overview':routes[route][0];$('#breadcrumb').textContent=routes[route][0];
 const {rooms,guests,bookings,payments,staff,invites,orders,menu,expenses,tasks}=data;
 const roomOptions=rooms.filter(r=>r.status!=='Maintenance').map(r=>[r.id,r.number+' · '+r.type+' · '+money(r.rate)]);
 if(route==='overview'){
 const available=rooms.filter(r=>r.status==='Available').length,arrivals=bookings.filter(b=>b.status==='Confirmed'&&b.arrival<=day()).length,todays=finance(day(),day());
 content.innerHTML=metrics([['Total rooms',rooms.length,available+' ready to sell','rooms'],['Occupancy',rooms.length?Math.round(rooms.filter(r=>r.status==='Occupied').length/rooms.length*100)+'%':'0%','Currently occupied','dashboard'],['Arrivals due',arrivals,'Expected and outstanding','calendar'],[canPay()?'Receipts today':'Cleaning queue',canPay()?money(todays.roomTotal+todays.posTotal):rooms.filter(r=>r.status==='Dirty'||r.status==='Cleaning').length,canPay()?'Room and service payments':'Rooms requiring attention',canPay()?'money':'check']])
 +'<div class="two-columns">'+occupancyPanel()+(isReception()?frontDeskPanel():panel('Room tasks',roomCards(),'Current room inventory'))+'</div>'
 +(isOperator()?revenuePanel():'')+(isReception()?panel('Recent reservations',bookingTable(bookings.slice(0,6)),'Most recent arrival dates','<a class="secondary-button" href="#bookings">View all</a>'):'');
 }
 if(route==='frontdesk'){
 const arrivals=bookings.filter(b=>b.status==='Confirmed'&&b.arrival<=day()),departures=bookings.filter(b=>due(b)),inhouse=bookings.filter(b=>b.status==='Checked in');
 content.innerHTML=metrics([['Pending holds',bookings.filter(b=>b.status==='Pending').length,'Website requests awaiting confirmation','calendar'],['Arrivals due',arrivals.length,'Today and outstanding','calendar'],['Departures due',departures.length,'Ready for checkout','check'],['In house',inhouse.length,'Active stays','rooms'],['Ready rooms',rooms.filter(r=>r.status==='Available').length,'Clean and available','rooms']])+panel('Online booking requests',websiteInbox(bookings),'Confirm or release unpaid reservations before their hold expires.')+panel('Arrival queue',bookingTable(arrivals),'Check-in is available when the assigned room is clean')+panel('Departure queue',bookingTable(departures),'Sign out releases remaining nights; unresolved charges stay in the folio.')+panel('In-house guests',bookingTable(inhouse));
 }
 if(route==='rooms')content.innerHTML=metrics(Object.keys(statusColors).slice(0,4).map(s=>[s,rooms.filter(r=>r.status===s).length,'Physical rooms','rooms']))+(isManage()?disclosure('Add physical room',form('rooms',[field('Room number',input('number')),field('Room type',input('type')),field('Nightly rate (TZS)',input('rate','number','min="0" step="1"')),field('Maximum guests',input('capacity','number','min="1" max="20" value="2"'))],'Add room'),!rooms.length):'')+panel('Room plan','<div class="filters"><label>Room status <select id="room-filter">'+[['all','All statuses'],...Object.keys(statusColors).map(s=>[s,s])].map(([v,l])=>'<option value="'+v+'" '+(roomFilter===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label></div>'+roomCards(),'Room numbers, rate and housekeeping status');
 if(route==='guests')content.innerHTML=metrics([['Registered guests',guests.length,'In guest directory','guests'],['Repeat guests',guests.filter(g=>bookings.filter(b=>b.guest_id===g.id).length>1).length,'Multiple reservations','guests'],['In-house guests',bookings.filter(b=>b.status==='Checked in').length,'Current stays','rooms'],['Reservations',bookings.length,'All records','calendar']])+disclosure('Register guest',form('guests',[field('Guest name',input('name')),field('Phone (optional)','<input name="phone">'),field('Email (optional)','<input name="email" type="email">')],'Save guest'),!guests.length)+panel('Guest directory',table(['Name','Phone','Email','Reservations'],guests.map(g=>['<strong>'+esc(g.name)+'</strong>',esc(g.phone||'—'),esc(g.email||'—'),bookings.filter(b=>b.guest_id===g.id).length])),'Guest contact and booking history');
 if(route==='bookings'){
 const selected=bookingResults();
 const creation=guests.length&&roomOptions.length?form('bookings',[field('Guest',select('guestId',guests.map(g=>[g.id,g.name]))),field('Room',select('roomId',roomOptions)),field('Arrival',input('arrival','date','value="'+day()+'"')),field('Departure',input('departure','date','value="'+offset(day(),1)+'"')),field('Arrival time (EAT)',input('time','time','value="14:00"')),field('Source',select('source',['Reception','Walk-in','Phone','Hotel website'].map(s=>[s,s])))],'Confirm reservation'):empty('Prepare your reservation','Register at least one guest and add a room before creating a booking.',''+(!guests.length?'#guests':'#rooms'),!guests.length?'Register guest':'Add room');
 const website=bookings.filter(onlineBooking);
 content.innerHTML=metrics([['Website requests',website.filter(b=>b.status==='Pending').length,'Awaiting confirmation','calendar'],['Confirmed',bookings.filter(b=>b.status==='Confirmed').length,'Expected arrivals','calendar'],['Checked in',bookings.filter(b=>b.status==='Checked in').length,'Active stays','rooms'],['Outstanding balance',money(bookings.filter(b=>billable(b)).reduce((n,b)=>n+folio(b).balance,0)),'Room and service charges','receipt']])
 +panel('Website booking inbox',websiteInbox(bookings),'New online reservations · updates automatically', '<a class="secondary-button" target="_blank" href="/?hotel='+encodeURIComponent(activeId)+'">Guest booking page</a>')
 +disclosure('Create reception reservation',creation+(guests.length&&roomOptions.length?'<div class="booking-quote">Estimated stay total <strong id="booking-quote"></strong></div>':''),!bookings.length)
 +panel('All reservations','<div class="filters register-filters"><label>Search<input id="booking-query" type="search" placeholder="Guest, reference, room…" value="'+esc(bookingQuery)+'"></label><label>Source<select id="booking-source-filter">'+[['all','All sources'],['website','Safari website'],['reception','Other channels']].map(([v,l])=>'<option value="'+v+'" '+(bookingSourceFilter===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label>Status<select id="booking-filter">'+[['all','All reservations'],...['Pending','Confirmed','Checked in','Checked out','Expired','Cancelled'].map(s=>[s,s])].map(([v,l])=>'<option value="'+v+'" '+(bookingFilter===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><span id="register-count">'+selected.length+' reservations</span></div><div id="reservation-results">'+bookingTable(selected)+'</div>','Search the shared register by name, reference, channel or status.');

 updateReservationQuote(content.querySelector('form[data-action="bookings"]'));
 }
 if(route==='calendar')content.innerHTML=calendarPanel();
 if(route==='rates')content.innerHTML=renderRates();
 if(route==='inventory')content.innerHTML=renderInventory();
 if(route==='suppliers')content.innerHTML=renderSuppliers();
 if(route==='purchases')content.innerHTML=renderPurchases();
 if(route==='listing')content.innerHTML=renderOnlineListing();
 if(route==='audit')content.innerHTML=renderNightAudit();
 if(route==='payments'){
 const owing=bookings.filter(b=>billable(b)&&folio(b).balance>0);
 const selected=bookings.find(b=>b.id===activeFolio);
 const shown=selected?[selected]:bookings.filter(b=>billable(b));
 content.innerHTML=metrics([['Total charges',money(bookings.filter(b=>billable(b)).reduce((n,b)=>n+folio(b).total,0)),'Rooms and room service','receipt'],['Collected',money(bookings.reduce((n,b)=>n+folio(b).paid,0)),'Folio payments','money'],['Outstanding',money(owing.reduce((n,b)=>n+folio(b).balance,0)),'Unsettled folios','receipt'],['Open folios',owing.length,'Guest balances','guests']])+
 panel('Guest folios',(selected?'<div class="filters"><button data-folio="" class="secondary-button">All folios</button><button class="secondary-button" data-print>Print folio</button></div>':'')+(shown.length?'<div class="folio-grid">'+shown.map(b=>{const f=folio(b);return '<article class="folio-card"><h3>'+esc(b.guest)+'</h3><p>Room '+esc(b.room)+' · '+esc(bookingRef(b))+'</p>'+badge(b.status)+[['Room charges',b.total],['Room service',f.service],['Payments received',f.paid],['Balance due',f.balance]].map(([l,v])=>'<div class="activity-row"><span>'+l+'</span><strong>'+money(v)+'</strong></div>').join('')+'<button class="secondary-button" data-folio="'+esc(b.id)+'">View folio</button></article>';}).join('')+'</div>':empty('No guest folios','Create a reservation to begin recording charges and payments.','#bookings','Reservations')),'Accommodation and service balances')+
 (selected?panel('Folio charges',table(['Charge','Amount','Status','Action'],[['Accommodation',money(selected.total),selected.paid===selected.total?badge('Paid'):badge('Open'),'—'],...folio(selected).orders.map(o=>[esc(o.item_name)+' × '+o.quantity,money(o.total),badge(o.status),o.status==='Open'?'<button data-settle="'+esc(o.id)+'">Settle order</button>':'—'])])):'')+
 disclosure('Record room payment',bookings.some(b=>billable(b)&&b.total>b.paid&&(!selected||b.id===selected.id))?form('payments',[field('Reservation',select('bookingId',bookings.filter(b=>billable(b)&&b.total>b.paid&&(!selected||b.id===selected.id)).map(b=>[b.id,b.guest+' · '+money(b.total-b.paid)+' due']))),field('Amount (TZS)',input('amount','number','min="1"')),field('Payment method',select('method',methods.map(s=>[s,s]))),field('Reference',input('reference'))],'Record payment'):empty('No outstanding room charges','Room service is settled from the folio charge list.'),Boolean(selected&&selected.total>selected.paid))+
 '<div id="settle-panel"></div>'+panel('Room payment ledger',table(['Date','Guest','Method','Reference','Amount'],payments.filter(p=>!selected||p.booking_id===selected.id).map(p=>[esc(recordDay(p.created_at)),esc(bookings.find(b=>b.id===p.booking_id)?.guest||p.booking_id),esc(p.method),esc(p.reference),money(p.amount)])));
 }
 if(route==='housekeeping'){
 const queue=rooms.filter(r=>['Dirty','Cleaning','Maintenance'].includes(r.status));
 content.innerHTML=metrics(['Dirty','Cleaning','Maintenance','Available'].map(s=>[s,rooms.filter(r=>r.status===s).length,'Rooms','check']))+panel('Housekeeping task board',queue.length?'<div class="folio-grid">'+queue.map(r=>{const task=tasks.find(t=>t.room_id===r.id);return '<article class="task-card"><div class="room-top"><strong>'+esc(r.number)+'</strong>'+badge(r.status)+'</div><p>'+esc(r.type)+'</p>'+form('task',['<input type="hidden" name="roomId" value="'+esc(r.id)+'">',field('Assigned staff','<input name="assignedTo" value="'+esc(task?.assigned_to||'')+'">'),field('Task notes','<input name="note" value="'+esc(task?.note||'')+'">')],'Save task')+'<select data-room="'+esc(r.id)+'" aria-label="Room '+esc(r.number)+' status">'+Object.keys(statusColors).filter(s=>s!=='Occupied').map(s=>'<option '+(s===r.status?'selected':'')+'>'+s+'</option>').join('')+'</select></article>';}).join('')+'</div>':empty('All rooms are ready','Dirty, cleaning and maintenance rooms will appear here after checkout or status changes.','#rooms','Room plan'),'Assign room cleaning and repair work');
 }
 if(route==='pos'){
 const open=orders.filter(o=>o.status==='Open');
 content.innerHTML=metrics([['Open orders',open.length,'Awaiting settlement','dining'],['Paid orders',orders.filter(o=>o.status==='Paid').length,'Completed orders','check'],['POS receipts',money(orders.filter(o=>o.status==='Paid').reduce((n,o)=>n+o.total,0)),'All recorded sales','money'],['Room service',orders.filter(o=>o.booking_id).length,'Linked to guest folios','rooms']])+panel('Restaurant and bar menu',menu.length?'<div class="menu-grid">'+menu.filter(m=>m.active).map(m=>'<button class="menu-card" data-menu="'+esc(m.id)+'"><small>'+esc(m.category)+'</small><strong>'+esc(m.name)+'</strong><span>'+money(m.price)+'</span></button>').join('')+'</div>':empty('Menu catalogue is empty','Add menu items and prices to start creating orders.','#menu','Manage menu'))+panel('New order',menu.length?form('order',[field('Menu item',select('menuId',menu.filter(m=>m.active).map(m=>[m.id,m.name+' · '+money(m.price)]))),field('Quantity',input('quantity','number','min="1" max="100" value="1"')),field('Outlet',select('outlet',['Restaurant','Bar','Room service'].map(s=>[s,s]))),field('Room service guest',select('bookingId',[['','Counter order'],...bookings.filter(b=>b.status==='Checked in').map(b=>[b.id,b.guest+' · Room '+b.room])]).replace(' required',''))],'Create order'):empty('Add menu items first','The restaurant register will appear when items have been configured.'))+'<div id="settle-panel"></div>'+panel('Order register',table(['Order','Outlet','Room / guest','Total','Status','Action'],orders.map(o=>[esc(o.item_name)+' × '+o.quantity,esc(o.outlet),esc(bookings.find(b=>b.id===o.booking_id)?.guest||'Counter'),money(o.total),badge(o.status),o.status==='Open'?'<button data-settle="'+esc(o.id)+'">Record payment</button>':'—'])));
 }
 if(route==='menu')content.innerHTML=disclosure('Add menu item',form('menu',[field('Item name',input('name')),field('Category',select('category',['Breakfast','Main course','Beverage','Bar','Dessert','Other'].map(s=>[s,s]))),field('Price (TZS)',input('price','number','min="1"'))],'Add item'),!menu.length)+panel('Menu catalogue',table(['Item','Category','Unit price','Status'],menu.map(m=>[esc(m.name),esc(m.category),money(m.price),badge(m.active?'Available':'Maintenance')])),'Items are available in restaurant POS');
 if(route==='expenses'){
 const current=finance(day().slice(0,7)+'-01',day());
 content.innerHTML=metrics([['Today',money(finance(day(),day()).cost),'Recorded expenses','money'],['This month',money(current.cost),'Month to date','report'],['All entries',expenses.length,'Expense ledger','receipt'],['Expense categories',new Set(expenses.map(e=>e.category)).size,'Active categories','dashboard']])+disclosure('Record business expense',form('expenses',[field('Date',input('date','date','value="'+day()+'"')),field('Category',select('category',['Supplies','Utilities','Payroll','Maintenance','Food & beverage','Other'].map(s=>[s,s]))),field('Description',input('description')),field('Amount (TZS)',input('amount','number','min="1"')),field('Method',select('method',methods.map(s=>[s,s]))),field('Reference (optional)','<input name="reference">')],'Save expense'),!expenses.length)+panel('Expense ledger',table(['Date','Category','Description','Method','Reference','Amount'],expenses.map(e=>[esc(e.expense_date),esc(e.category),esc(e.description),esc(e.method),esc(e.reference||'—'),money(e.amount)])));
 }
 if(route==='reports'){
 const end=day(),start=reportPeriod==='day'?end:reportPeriod==='week'?offset(end,-6):end.slice(0,7)+'-01',f=finance(start,end);
 const entries=[...f.room.map(p=>[recordDay(p.created_at),'Room payment',bookings.find(b=>b.id===p.booking_id)?.guest||'',p.method,p.reference,p.amount]),...f.pos.map(o=>[recordDay(o.paid_at),'POS receipt',o.item_name,o.payment_method,o.payment_reference,o.total]),...f.expenses.map(e=>[e.expense_date,'Expense',e.description,e.method,e.reference,-e.amount])].sort((a,b)=>b[0].localeCompare(a[0]));
 content.innerHTML=panel('Reporting period','<div class="filters"><select id="report-period">'+[['day','Today'],['week','Last 7 days'],['month','This month']].map(([v,l])=>'<option value="'+v+'" '+(reportPeriod===v?'selected':'')+'>'+l+'</option>').join('')+'</select><span>'+start+' to '+end+'</span><button class="secondary-button" data-export>Export CSV</button></div>')+metrics([['Room receipts',money(f.roomTotal),'Recorded accommodation payments','rooms'],['POS receipts',money(f.posTotal),'Restaurant and room service','dining'],['Expenses',money(f.cost),'Recorded operating costs','receipt'],['Net cash movement',money(f.net),'Income less expenses','report']])+panel('Cash movement ledger',table(['Date','Type','Description','Method','Reference','Amount'],entries.map(e=>[...e.slice(0,5).map(esc),money(e[5])])),'Uses transaction dates, not booking arrival dates');
 }
 if(route==='staff')content.innerHTML=metrics([['Active members',staff.length,'Assigned to property','staff'],['Invitations',invites.length,'Pending first login','guests'],['Roles',5,'Server-enforced permissions','check'],['Current role',esc(data.role),'Your access','dashboard']])+disclosure('Invite staff member',form('invite',[field('Staff account email',input('email','email')),field('Role',select('role',['manager','receptionist','housekeeping','cashier'].map(r=>[r,r])))],'Save invitation'))+panel('Active property members',table(['Email','Role'],staff.map(s=>[esc(s.email),esc(s.role)])))+panel('Pending invitations',table(['Email','Role'],invites.map(i=>[esc(i.email),esc(i.role)])),'Staff must be allowed to open the site and sign in with the invited email. No message is sent.')+panel('Role permissions',table(['Role','Access'],[['Owner','All property departments and staff access'],['Manager','All operations and financial reports'],['Receptionist','Front desk, guests, reservations, folios'],['Housekeeping','Room status and task board'],['Cashier','Payments, POS, expenses and reports']]));
}
async function mutate(action,values){
 if(busy)return;busy=true;notify('Saving…');
 try{const result=await api(action==='create-property'?'properties':action==='create-training'?'training-property':'properties/'+activeId+'/'+action,values);if(action==='create-property'||action==='create-training'){activeId=result.id;location.hash='bookings';}await refresh();notify('Saved to the shared database.');}
 catch(error){notify(error.message,true);}finally{busy=false;}
}
function exportLedger(){
 const end=day(),start=reportPeriod==='day'?end:reportPeriod==='week'?offset(end,-6):end.slice(0,7)+'-01',f=finance(start,end);
 const rows=[['Date','Type','Description','Method','Reference','Amount TZS'],...f.room.map(p=>[recordDay(p.created_at),'Room payment',data.bookings.find(b=>b.id===p.booking_id)?.guest||'',p.method,p.reference,p.amount]),...f.pos.map(o=>[recordDay(o.paid_at),'POS receipt',o.item_name,o.payment_method,o.payment_reference,o.total]),...f.expenses.map(e=>[e.expense_date,'Expense',e.description,e.method,e.reference,-e.amount])];
 const quote=v=>{let s=String(v??'');if(typeof v==='string'&&/^[=+@\t\r-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='safari-finance-'+start+'-'+end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
content.addEventListener('submit',e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));for(const n of ['rate','amount','price','quantity','reorder','unitCost','units','counted','capacity','minutes'])if(n in d)d[n]=Number(d[n]);mutate(f.dataset.action,d);});
content.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if('training' in b.dataset){mutate('create-training',{});return;}
 if(b.dataset.op){if(b.dataset.op==='check-out'&&!confirm('Has the guest physically departed? Remaining nights will be released and the room will need cleaning. Any outstanding balance stays in the folio.'))return;mutate(b.dataset.op,{id:b.dataset.id});}
 if('folio' in b.dataset){activeFolio=b.dataset.folio;location.hash='payments';render();}
 if('calendar' in b.dataset){calendarStart=b.dataset.calendar==='today'?day():offset(calendarStart,Number(b.dataset.calendar));render();}
 if('menu' in b.dataset){const f=content.querySelector('form[data-action="order"]');if(f){f.elements.menuId.value=b.dataset.menu;f.elements.quantity.focus();}}
 if('settle' in b.dataset){const o=data.orders.find(o=>o.id===b.dataset.settle);if(!o)return;const p=$('#settle-panel');if(p){p.innerHTML=panel('Settle '+esc(o.item_name)+' · '+money(o.total),form('order-pay',['<input type="hidden" name="id" value="'+esc(o.id)+'">',field('Payment method',select('method',methods.map(s=>[s,s]))),field('Reference',input('reference'))],'Record payment'));p.scrollIntoView({block:'nearest'});}}
 if('export' in b.dataset)exportLedger();if('print' in b.dataset)window.print();
});
content.addEventListener('change',e=>{const target=e.target;if(target.form?.dataset.action==='bookings')updateReservationQuote(target.form);if(target.dataset.room)mutate('room-status',{id:target.dataset.room,status:target.value});if(target.id==='room-filter'){roomFilter=target.value;render();}if(target.id==='booking-filter'){bookingFilter=target.value;renderBookingResults();}if(target.id==='booking-source-filter'){bookingSourceFilter=target.value;renderBookingResults();}if(target.id==='calendar-start'&&target.value){calendarStart=target.value;render();}if(target.id==='report-period'){reportPeriod=target.value;render();}});
content.addEventListener('input',e=>{if(e.target.id==='booking-query'){bookingQuery=e.target.value;renderBookingResults();}});
$('#properties').addEventListener('change',async e=>{activeId=e.target.value;activeFolio='';roomFilter='all';bookingFilter='all';bookingSourceFilter='all';bookingQuery='';if(!activeId){data=null;render();return;}try{data=await api('properties/'+activeId);render();}catch(error){notify(error.message,true);}});
$('#mobile-menu').addEventListener('click',()=>document.body.classList.toggle('menu-open'));
$('#navigation').addEventListener('click',()=>document.body.classList.remove('menu-open'));
$('#refresh').addEventListener('click',()=>refresh().then(()=>notify('Property refreshed.')).catch(e=>notify(e.message,true)));
window.addEventListener('hashchange',render);
refresh().catch(error=>{$('#subtitle').textContent=error.message;content.innerHTML=error.status===401?panel('Sign in to the hotel workspace','<div class="cloud-login"><p>Use your Safari Tanzania account to access your shared hotel database.</p><a target="_top" class="primary-button" href="/login.html?return_to=/workspace.html">Sign in to Safari Tanzania</a></div>'):panel('Unable to load workspace','<p>'+esc(error.message)+'</p>');});

function renderPurchases(){
 const {purchases,receipts,suppliers,stock}=data;
 const supplierName=id=>suppliers.find(s=>s.id===id)?.name||'—';
 const itemName=id=>stock.find(i=>i.id===id)?.name||'—';
 const orderLabel=id=>'PO-'+id.slice(0,8).toUpperCase();
 const outstanding=purchases.filter(p=>p.status==='Approved');
 const setup=stock.length&&suppliers.length;
 const create=setup?form('purchase-create',[
   field('Supplier',select('supplierId',suppliers.map(s=>[s.id,s.name]))),
   field('Item',select('itemId',stock.map(i=>[i.id,i.name+' · '+i.unit]))),
   field('Quantity',input('quantity','number','min="0.001" step="0.001"')),
   field('Unit cost (TZS)',input('unitCost','number','min="0" step="1"')),
   field('Note (optional)','<input name="note" maxlength="250">')
 ],'Create draft'):empty('Complete purchasing setup','Register a supplier and inventory item before creating an order.',stock.length?'#suppliers':'#inventory',stock.length?'Suppliers':'Inventory');
 const orders=purchases.map(p=>{
   const ref=orderLabel(p.id),status=p.status==='Approved'&&p.received>0?'Partially received':p.status;
   const actions=isManage()&&p.status==='Draft'?'<button data-op="purchase-approve" data-id="'+esc(p.id)+'">Approve</button> <button data-op="purchase-cancel" data-id="'+esc(p.id)+'">Cancel draft</button>':'—';
   return [esc(ref),esc(supplierName(p.supplier_id)),esc(itemName(p.item_id)),p.quantity,p.received,money(p.quantity*p.unit_cost),esc(status),actions];
 });
 const receiving=form('purchase-receive',[
   field('Approved order',select('orderId',outstanding.map(p=>[p.id,orderLabel(p.id)+' · '+itemName(p.item_id)+' · '+Number((p.quantity-p.received).toFixed(3))+' remaining']))),
   field('Received quantity',input('quantity','number','min="0.001" step="0.001"')),
   field('Delivery reference',input('reference','text','maxlength="80"'))
 ],'Receive into stock');
 return metrics([
   ['Drafts',purchases.filter(p=>p.status==='Draft').length,'Awaiting approval','receipt'],
   ['Outstanding orders',outstanding.length,'Approved or partly received','rooms'],
   ['Completed orders',purchases.filter(p=>p.status==='Received').length,'Fully received','check'],
   ['Outstanding value',money(outstanding.reduce((sum,p)=>sum+(p.quantity-p.received)*p.unit_cost,0)),'Approved stock still due','money']
 ])+(isManage()?disclosure('New purchase order',create,!purchases.length):'')+
 panel('Purchase order register',table(['Order','Supplier','Item','Ordered','Received','Order total','Status','Action'],orders),'Each order covers one inventory item. Only approved orders accept deliveries.')+
 (outstanding.length?disclosure('Receive supplier delivery',receiving,true):'')+
 panel('Delivery history',table(['Date','Order','Quantity','Reference'],receipts.map(r=>[esc(recordDay(r.created_at)),esc(orderLabel(r.order_id)),r.quantity,esc(r.reference)])),'Each receipt posts one stock movement at the approved unit cost.');
}

function renderOnlineListing(){
 const listing=data.listing||{};
 const setting=(name,label)=>field(label,'<input name="'+name+'" maxlength="80" value="'+esc(listing[name]??'')+'">');
 return panel('Online listing',form('listing',[
    setting('district','District'),setting('neighbourhood','Neighbourhood'),setting('landmark','Landmark'),
    setting('latitude','Latitude'),setting('longitude','Longitude'),
    field('Visibility','<select name="visibility"><option value="hide">Hidden</option><option value="publish" '+(listing.published?'selected':'')+'>Published</option></select>')
 ],'Save listing'),'Publish this property to the connected booking website.',
 '<a target="_blank" class="secondary-button" href="/?hotel='+encodeURIComponent(activeId)+'">Open booking page</a>')+
 panel('Unpaid reservation hold',form('hold-policy',[field('Hold minutes',input('minutes','number','min="15" max="1440" value="'+esc(data.property.hold_minutes||120)+'"'))],'Save duration'),'Unconfirmed requests expire automatically and release the room.');
}

setInterval(async()=>{if(!activeId||busy||document.hidden||content.querySelector('form:focus-within'))return;try{const fresh=await api('properties/'+activeId);if(fresh.property.id===activeId&&JSON.stringify(fresh)!==JSON.stringify(data)){data=fresh;render();}}catch{}},12000);
