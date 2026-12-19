'use strict';
const esc = escapeAdminText;
const key = 'safari-hotel-pms-v1';
const hotels = getManagedStays();
const property = document.querySelector('#property');
const role = document.querySelector('#role');
const content = document.querySelector('#content');
const message = document.querySelector('#message');
const sections = { overview:'Overview', business:'Platform billing', frontdesk:'Front desk', rates:'Rates & availability', inventory:'Inventory & stores', menu:'Menu management', audit:'Night audit', rooms:'Room inventory', reception:'Reception & reservations', calendar:'Reservation calendar', folios:'Guest folios & billing', housekeeping:'Housekeeping', guests:'Guest directory', pos:'Restaurant & room service', expenses:'Expenses', reports:'Financial reports', staff:'Staff & permissions' };
const permissions = { Owner:Object.keys(sections), Manager:Object.keys(sections).filter(x=>x!=='staff'), Receptionist:['overview','frontdesk','rooms','reception','calendar','folios','guests'], Housekeeping:['housekeeping','rooms'], Cashier:['folios','pos','expenses','reports','inventory'] };
const navGroups = [
 ['WORKSPACE', [['overview','▤']]],
 ['FRONT OFFICE', [['frontdesk','▣'],['reception','▣'],['calendar','▦'],['folios','▧'],['rooms','▥'],['guests','◎']]],
 ['OPERATIONS', [['housekeeping','✓'],['pos','◇'],['menu','▤'],['inventory','▥'],['expenses','▧']]],
 ['MANAGEMENT', [['rates','¤'],['business','¤'],['reports','▥'],['audit','✓'],['staff','♙']]],
];
const statusColors={Available:'#3b9a6b',Occupied:'#507cb7',Dirty:'#d19a42',Cleaning:'#9272bf',Maintenance:'#c06662'};
const dateLabel = date => new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
function offsetDate(date,offset){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);}
const stateBadge = status => '<span class="state '+esc(status)+'">'+esc(status)+'</span>';
const statuses = ['Available','Occupied','Dirty','Cleaning','Maintenance'];
const tz = 'Africa/Dar_es_Salaam';
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const money = n => 'TZS '+Number(n||0).toLocaleString('en-TZ');
const options = (items, selected) => items.map(([v,l])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(l)+'</option>').join('');
const select = (name, items, selected) => '<select name="'+name+'" required>'+options(items,selected)+'</select>';
const field = (title, html) => '<label>'+title+html+'</label>';
const input = (name, type='text', extra='') => '<input name="'+name+'" type="'+type+'" required '+extra+'>';
const button = (action,id,label) => '<button data-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';
const table = (headers,rows) => rows.length ? '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : '<div class="note"><span class="empty-icon">▤</span>No records yet. New records will appear here.</div>';
const panel = (title,body) => '<section class="admin-panel"><h2>'+title+'</h2>'+body+'</section>';
const form = (kind,fields,label) => '<form class="admin-fields" data-kind="'+kind+'">'+fields.join('')+'<button>'+label+'</button></form>';
const metrics = pairs => '<div class="admin-metrics">'+pairs.map(([label,value,detail='',symbol='▤'])=>'<div class="metric"><div class="metric-top"><span class="metric-label">'+label+'</span><span class="metric-symbol">'+symbol+'</span></div><strong>'+value+'</strong><small>'+detail+'</small></div>').join('')+'</div>';
let roomFilter='all', roomSearch='', bookingFilter='all', selectedFolio='', calendarStart=today(), folioFilter='all';
function occupancyPanel(state){
 const total=state.rooms.length, occupied=state.rooms.filter(r=>r.status==='Occupied').length;
 const rate=total?Math.round(occupied/total*100):0;
 return panel('Room occupancy','<p class="panel-subtitle">Live housekeeping and room availability</p><div class="occupancy-wrap"><div class="ring" style="--occupied:'+rate+'%"><div class="ring-inner"><strong>'+rate+'%</strong><small>'+occupied+' of '+total+' occupied</small></div></div><div class="status-list">'+statuses.map(status=>'<div class="status-line"><i class="status-dot" style="--status:'+statusColors[status]+'"></i>'+status+'<strong>'+state.rooms.filter(r=>r.status===status).length+'</strong></div>').join('')+'</div></div>');
}
function calendar(list){
 return panel('Reservation calendar','<p class="panel-subtitle">Upcoming seven days · arrivals, departures and booked stays</p><div class="calendar-scroll"><div class="calendar-grid">'+Array.from({length:7},(_,i)=>{const d=offsetDate(today(),i);const active=list.filter(b=>b.status!=='cancelled'&&b.start<=d&&b.end>d);return '<div class="calendar-day '+(i===0?'today':'')+'"><strong>'+dateLabel(d)+'</strong><span><b>'+active.length+'</b> booked</span><span>'+list.filter(b=>b.status!=='cancelled'&&b.start===d).length+' arrivals</span><span>'+list.filter(b=>b.status!=='cancelled'&&b.end===d).length+' departures</span></div>';}).join('')+'</div></div>');
}
const menuItems=[['English breakfast','Breakfast',18000],['Chicken and rice','Main course',22000],['Grilled fish','Main course',28000],['Beef burger','Main course',20000],['Fresh juice','Beverage',6000],['Coffee','Beverage',5000]];
function cashSummary(list,state,start,end){
 const within=d=>d>=start&&d<=end;
 return {rooms:list.filter(b=>b.status!=='cancelled').flatMap(roomPayments).filter(p=>within(p.date)).reduce((n,p)=>n+p.amount,0),pos:state.orders.filter(o=>o.status==='Paid'&&within(o.paidDate)).reduce((n,o)=>n+o.total,0),expenses:state.expenses.filter(e=>within(e.date)).reduce((n,e)=>n+e.amount,0)};
}
property.innerHTML = options(hotels.map(h=>[h.id,h.name]), 'dar');
role.innerHTML = options(Object.keys(permissions).map(r=>[r,r]), 'Owner');
let period = 'month';
function hotel(){return hotels.find(h=>h.id===property.value);}
function load(){
  const all = JSON.parse(localStorage.getItem(key)||'{}');
  if(!all[property.value]){
    all[property.value]={rooms:seedHotelRooms(hotel()),guests:[],allocations:{},orders:[],expenses:[],staff:[]};
    localStorage.setItem(key,JSON.stringify(all));
  }
  return ensureOperations(all[property.value]);
}
function save(state){const all=JSON.parse(localStorage.getItem(key)||'{}');all[property.value]=state;localStorage.setItem(key,JSON.stringify(all));}
function bookings(){return reservationStore.list().filter(b=>b.stayId===property.value);}
function roomType(id){return hotel().roomCatalog.find(t=>t.id===id);}
function route(){const r=location.hash.slice(1);return permissions[role.value].includes(r)?r:permissions[role.value][0];}
function activeBooking(state,room){if(!room)return undefined;return bookings().find(b=>b.status==='checked-in'&&assignedRoomNumber(state,b)===room.number);}
function refreshStatuses(state){for(const room of state.rooms){if(activeBooking(state,room))room.status='Occupied';else if(room.status==='Occupied')room.status='Dirty';}save(state);}
function bookingTiming(b) {
    const planned=esc(b.start)+' '+esc(b.arrivalTime||'00:00')+' – '+esc(b.end)+' '+esc(b.arrivalTime||'00:00');
    if(b.status==='pending')return planned+'<small class="board-type">Hold expires: '+esc(stayTimestamp(b.expiresAt))+' EAT</small>';
    if(b.checkedInAt)return planned+'<small class="board-type">Signed in: '+esc(stayTimestamp(b.checkedInAt))+'</small><small class="board-type">'+(b.checkedOutAt?'Signed out: '+esc(stayTimestamp(b.checkedOutAt)):'Due out: '+esc(stayTimestamp(b.expectedCheckoutAt)))+' EAT</small>';
    return planned+(b.checkedOutAt?'<small class="board-type">Signed out: '+esc(stayTimestamp(b.checkedOutAt))+' EAT</small>':'');
}
function receptionActions(state,b) {
    if(!permissions[role.value].includes('reception'))return '';
    const assigned=assignedRoomNumber(state,b);
    const available=state.rooms.filter(r=>r.status==='Available'&&isRoomAssignable(state,b,r));
    let action='';
    if(b.status==='pending')action=button('confirm-hold',b.id,'Confirm booking')+' '+button('cancel',b.id,'Release hold');
    if(b.status==='confirmed'){
        if(available.length&&b.start<=today()&&b.end>=today())action='<select aria-label="Room for sign-in" id="allocation-'+esc(b.id)+'">'+options(available.map(r=>[r.number,'Room '+r.number]),assigned)+'</select> '+button('checkin',b.id,'Sign in');
        action+=' '+button('cancel',b.id,'Cancel');
    }
    if(b.status==='checked-in')action=button('checkout',b.id,'Sign out')+' '+button('checkout-ready',b.id,'Sign out & ready');
    if(!['cancelled','expired','pending'].includes(b.status))action+=' '+button('folio',b.id,'Folio');
    return '<div class="reception-actions">'+action+'</div>';
}
async function handleStayAction(action,id,number) {
    const finish=()=>{
        const state=load();const b=bookings().find(r=>r.id===id);
        if(!b||!permissions[role.value].includes('reception'))throw Error('Reservation not available.');
        if(action==='confirm-hold'){
            if(b.status!=='pending'||!reservationStore.update(id,'confirmed'))throw Error('Hold has expired or was already processed. Create a new reservation.');
        }else if(action==='checkin'){
            const timing=checkInReservation(hotel(),state,b,number);
            const room=state.rooms.find(r=>r.number===number);
            state.allocations[id]=number;room.status='Occupied';save(state);
            return 'Signed in. Expected checkout: '+stayTimestamp(timing.expectedCheckoutAt)+' EAT.';
        }else if(action==='checkout'||action==='checkout-ready'){
            if(b.status!=='checked-in')throw Error('Guest is not checked in.');
            const room=state.rooms.find(r=>r.number===assignedRoomNumber(state,b));
            if(!room)throw Error('Room not found.');
            if(!reservationStore.update(id,'checked-out'))throw Error('Sign-out failed.');
            room.status=action==='checkout-ready'?'Available':'Dirty';save(state);
            const balance=folioTotals(b,state).balance;
            return 'Signed out. '+(room.status==='Available'?'Room ready for booking.':'Room released; confirm cleaning before reselling today.')+(balance>0?' Outstanding folio: '+money(balance)+'.':'');
        }else if(action==='cancel'){
            if(paidRoom(b)>0)throw Error('Paid reservations require a refund review before cancellation.');
            if(!reservationStore.update(id,'cancelled'))throw Error('Reservation could not be cancelled.');
        }
        return 'Reservation updated.';
    };
    return navigator.locks?navigator.locks.request(reservationStore.key,finish):finish();
}
function render(){
 const state=load();refreshStatuses(state);const list=bookings();const current=route();
 document.querySelector('#pms-nav').innerHTML=navGroups.map(([group,items])=>{const links=items.filter(([r])=>permissions[role.value].includes(r));return links.length?'<span class="nav-label">'+group+'</span>'+links.map(([r,icon])=>'<a href="#'+r+'" '+(r===current?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+icon+'</span>'+sections[r]+'</a>').join(''):'';}).join('');
 document.querySelector('#title').textContent=current==='overview'?'Hotel overview':sections[current];
 document.querySelector('#breadcrumb').textContent=sections[current];
 document.querySelector('#hotel-name').textContent=hotel().name+' · '+hotel().region;
 document.querySelector('#sidebar-hotel').textContent=hotel().name;
 document.querySelector('#sidebar-region').textContent=hotel().region;
 document.querySelector('#date-label').textContent=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:tz}).format(new Date());
 document.querySelector('#quick-book').hidden=!permissions[role.value].includes('reception');
 const roomOptions=hotel().roomCatalog.map(t=>[t.id,t.name+' · '+money(t.price)]);
 const bookingRows=list.map(b=>[esc(b.guest)+'<small class="board-type">'+esc(b.id.slice(0,8).toUpperCase())+(b.guestPhone?' · '+esc(b.guestPhone):'')+'</small>',esc(b.room),esc(assignedRoomNumber(state,b)||'Unassigned'),bookingTiming(b),money(b.total)+'<small class="board-type">'+(['pending','expired','cancelled'].includes(b.status)?'Unpaid / hold':money(folioTotals(b,state).balance)+' due')+'</small>',stateBadge(b.status),receptionActions(state,b)]);
 if(current==='overview'){
  const arrivals=list.filter(b=>b.status==='confirmed'&&b.start===today()).length;
  const departures=list.filter(b=>departureDue(b)).length;
  const cash=cashSummary(list,state,today(),today());
  content.innerHTML=metrics([['Total rooms',state.rooms.length,'Across all room types','▥'],['Ready to sell',state.rooms.filter(r=>r.status==='Available').length,'Available rooms','✓'],['Arrivals today',arrivals,'Pending check-in','↳'],['Revenue today',money(cash.rooms+cash.pos),'Recorded payments','¤']])
    +'<div class="overview-grid">'+occupancyPanel(state)+panel('Front office today','<p class="panel-subtitle">Track daily guest movements</p><div class="activity-list">'+[['Expected arrivals',arrivals,'Confirmed bookings today'],['Expected departures',departures,'Check-outs due'],['In-house reservations',list.filter(b=>b.status==='checked-in').length,'Guests currently staying'],['Rooms to clean',state.rooms.filter(r=>r.status==='Dirty'||r.status==='Cleaning').length,'Housekeeping workload']].map(([label,value,detail])=>'<div class="activity-line"><div>'+label+'<small>'+detail+'</small></div><strong>'+value+'</strong></div>').join('')+'</div>')+'</div>'
    +calendar(list)+panel('Recent reservations',table(['Guest','Room type','Room','Stay','Total','Status','Action'],bookingRows.slice(-5).reverse()));
 }
 if(current==='frontdesk')content.innerHTML=renderFrontDesk(state,list);
 if(current==='rates')content.innerHTML=rateFields(state);
 if(current==='business')content.innerHTML=renderHotelBilling();
 if(current==='inventory')content.innerHTML=renderStock(state);
 if(current==='menu')content.innerHTML=renderMenu(state);
 if(current==='audit')content.innerHTML=renderAudit(state,list);
 if(current==='calendar') content.innerHTML=reservationBoard(state,list,calendarStart);
 if(current==='folios') content.innerHTML=renderFolios(state,list);
 if(current==='housekeeping') content.innerHTML=renderHousekeeping(state);
 if(current==='rooms'){
  const filtered=state.rooms.filter(r=>(roomFilter==='all'||r.status===roomFilter)&&(!roomSearch||r.number.toLowerCase().includes(roomSearch.toLowerCase())||roomType(r.type)?.name.toLowerCase().includes(roomSearch.toLowerCase())));
  const floors=[...new Set(filtered.map(r=>Math.floor(Number(r.number)/100)||1))].sort((a,b)=>a-b);
  content.innerHTML=metrics(statuses.slice(0,4).map(status=>[status,state.rooms.filter(r=>r.status===status).length,'Rooms','▥']))
   +panel('Room plan','<div class="filter-row"><label>Filter status <select id="room-filter">'+options([['all','All statuses'],...statuses.map(s=>[s,s])],roomFilter)+'</select></label><label>Find room <input id="room-search" placeholder="Room number or type" value="'+esc(roomSearch)+'"></label></div>'+floors.map(floor=>'<h3 class="floor-title">Floor '+floor+'</h3><div class="room-grid">'+filtered.filter(r=>(Math.floor(Number(r.number)/100)||1)===floor).map(r=>{const guest=activeBooking(state,r);return '<article class="room-card" style="--status:'+statusColors[r.status]+'"><div class="room-top"><strong class="room-number">'+esc(r.number)+'</strong>'+stateBadge(r.status)+'</div><span class="room-type">'+esc(roomType(r.type)?.name)+'</span><small>'+money(roomType(r.type)?.price)+' / night</small>'+(guest?'<small>Guest: '+esc(guest.guest)+'</small>':'<small>Ready for room assignment</small>')+(r.status!=='Occupied'?'<select aria-label="Room '+esc(r.number)+' status" data-room="'+esc(r.number)+'">'+options(statuses.filter(s=>s!=='Occupied').map(s=>[s,s]),r.status)+'</select>':'')+'</article>';}).join('')+'</div>').join('')+(!filtered.length?'<p class="note">No matching rooms.</p>':''))
   +(['Owner','Manager'].includes(role.value)?panel('Add physical room',form('room',[field('Room number',input('number','text','maxlength="16"')),field('Room type',select('type',roomOptions))],'Add room')):'');
 }
 if(current==='reception'){
  const selectedRows=bookingRows.filter((row,i)=>bookingFilter==='all'||list[i].status===bookingFilter);
  content.innerHTML=metrics([['Pending holds',list.filter(b=>b.status==='pending').length,'Awaiting hotel confirmation','▣'],['Confirmed',list.filter(b=>b.status==='confirmed').length,'Upcoming reservations','▣'],['Arrivals today',list.filter(b=>b.status==='confirmed'&&b.start===today()).length,'Expected check-ins','↳'],['In house',list.filter(b=>b.status==='checked-in').length,'Active stays','▥'],['Departures due',list.filter(b=>departureDue(b)).length,'Check-outs','↗']])+calendar(list)+panel('New reception reservation',form('booking',[field('Guest name',input('guest')),field('Booking source',select('source',[['reception','Reception'],['walk_in','Walk-in'],['phone','Phone'],['email','Email'],['hotel_website','Hotel website']])),field('Room type',select('type',roomOptions)),field('Check-in',input('start','date','value="'+today()+'"')),field('Check-out',input('end','date','value="'+offsetDate(today(),1)+'"')),field('Arrival time (EAT)',input('arrivalTime','time','value="'+new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())+'"')),field('Guests',input('guests','number','min="1" value="1"'))],'Confirm reservation'))+(['Owner','Manager'].includes(role.value)?panel('Unpaid booking policy',form('booking-policy',[field('Hold time (minutes)',input('holdMinutes','number','min="15" max="1440" value="'+reservationStore.holdMinutes(property.value)+'"'))],'Save hold policy')+'<p class="note">Unconfirmed website bookings release automatically when the hold ends. Confirmed bookings stay reserved.</p>'):'')+panel('Reservation register','<div class="filter-row"><label>Status <select id="booking-filter">'+options([['all','All reservations'],['pending','Held / awaiting confirmation'],['confirmed','Confirmed'],['expired','Expired'],['checked-in','Checked in'],['checked-out','Checked out'],['cancelled','Cancelled']],bookingFilter)+'</select></label></div>'+table(['Guest','Type','Room','Stay','Total','Status','Action'],selectedRows));
 }
 if(current==='guests'){
  const registered=state.guests.map(g=>({...g,visits:list.filter(b=>b.guest.toLowerCase()===g.name.toLowerCase())}));
  const unregistered=[...new Set(list.map(b=>b.guest))].filter(name=>!registered.some(g=>g.name.toLowerCase()===name.toLowerCase())).map(name=>({name,visits:list.filter(b=>b.guest===name)}));
  const profiles=[...registered,...unregistered];
  content.innerHTML=metrics([['Guest profiles',profiles.length,'Registered and booking guests','◎'],['Registered guests',registered.length,'With contact details','♙'],['Repeat guests',profiles.filter(g=>g.visits.length>1).length,'More than one reservation','↻'],['In-house guests',list.filter(b=>b.status==='checked-in').length,'Current reservations','▥']])
   +panel('Register guest',form('guest',[field('Full name',input('name')),field('Phone',input('phone','tel')),field('Email','<input name="email" type="email">'),field('Nationality',input('nationality'))],'Save guest'))
   +panel('Guest directory',profiles.length?'<div class="guest-list">'+profiles.map(g=>'<details class="guest-profile"><summary><span class="guest-avatar">'+esc(g.name.slice(0,2).toUpperCase())+'</span><span><strong>'+esc(g.name)+'</strong><small>'+esc(g.email||g.phone||'Booking guest')+'</small></span><span class="guest-visits">'+g.visits.length+' reservations</span></summary><div class="guest-details"><p><strong>Phone:</strong> '+esc(g.phone||'—')+' · <strong>Nationality:</strong> '+esc(g.nationality||'—')+'</p>'+table(['Stay','Room','Status','Room total','Payment'],g.visits.map(b=>[esc(b.start)+' – '+esc(b.end),esc(assignedRoomNumber(state,b)||b.room),stateBadge(b.status),money(b.total),stateBadge(b.paymentStatus)]))+'</div></details>').join('')+'</div>':'<p class="note">No guest profiles yet.</p>');
 }
 if(current==='pos')content.innerHTML=metrics([['Open orders',state.orders.filter(o=>o.status==='Open').length,'Awaiting payment','◇'],['Paid orders',state.orders.filter(o=>o.status==='Paid').length,'Settled orders','✓'],['POS revenue',money(state.orders.filter(o=>o.status==='Paid').reduce((n,o)=>n+o.total,0)),'Recorded sales','¤'],['Room service',state.orders.filter(o=>o.service==='Room service').length,'All room-service orders','▥']])+panel('Restaurant menu','<p class="panel-subtitle">Select a sample menu item to start an order.</p><div class="menu-grid">'+state.menu.filter(m=>m.active).map(m=>'<button class="menu-card" data-action="menu" data-id="'+esc(m.id)+'"><span>'+esc(m.category)+'</span><strong>'+esc(m.name)+'</strong><span>'+money(m.price)+(m.stockId?' · Stock '+stockBalance(state,m.stockId):'')+'</span></button>').join('')+'</div><button class="secondary-btn" data-action="custom-order" data-id="">Custom item</button>')+panel('New restaurant / room service order',form('order',['<input type="hidden" name="menuId">',field('Item',input('item')),field('Quantity',input('qty','number','min="1" value="1"')),field('Unit price (TZS)',input('price','number','min="1"')),field('Service',select('service',[['Restaurant','Restaurant'],['Room service','Room service']])),field('Room (when room service)',select('room',[['none','Restaurant counter'],...state.rooms.filter(r=>r.status==='Occupied').map(r=>[r.number,'Room '+r.number])]))],'Create order'))+panel('Orders',table(['Item','Service','Room','Total','Status','Action'],state.orders.map(o=>[esc(o.item)+' × '+o.qty,esc(o.service),esc(o.room),money(o.total),stateBadge(o.status),o.status==='Open'?button('pay',o.id,'Record payment'):''])));
 if(current==='expenses')content.innerHTML=metrics([['Today',money(state.expenses.filter(e=>e.date===today()).reduce((n,e)=>n+e.amount,0)),'Recorded expenses','¤'],['This month',money(state.expenses.filter(e=>e.date.startsWith(today().slice(0,7))).reduce((n,e)=>n+e.amount,0)),'Month to date','▤'],['Expense entries',state.expenses.length,'All transactions','▧'],['Categories',new Set(state.expenses.map(e=>e.category)).size,'Active categories','◇']])+panel('Record hotel expense',form('expense',[field('Date',input('date','date','value="'+today()+'"')),field('Category',select('category',['Supplies','Utilities','Payroll','Maintenance','Other'].map(s=>[s,s]))),field('Description',input('description')),field('Amount (TZS)',input('amount','number','min="1"')),field('Payment method',select('method',['Cash','Mobile money','Bank transfer','Card'].map(m=>[m,m]))),field('Reference (optional)','<input name="reference" maxlength="80">')],'Save expense'))+panel('Expense ledger',table(['Date','Category','Description','Method','Reference','Amount'],state.expenses.map(e=>[esc(e.date),esc(e.category),esc(e.description),esc(e.method||'Cash'),esc(e.reference||'—'),money(e.amount)])));
 if(current==='reports'){const now=today();const first=new Date(now+'T00:00:00Z');if(period==='week')first.setUTCDate(first.getUTCDate()-6);if(period==='month')first.setUTCDate(1);const start=first.toISOString().slice(0,10);const within=d=>d>=start&&d<=now;const roomIncome=list.filter(b=>b.status!=='cancelled').flatMap(roomPayments).filter(p=>within(p.date)).reduce((n,p)=>n+p.amount,0);const pos=state.orders.filter(o=>o.status==='Paid'&&within(o.paidDate)).reduce((n,o)=>n+o.total,0);const out=state.expenses.filter(e=>within(e.date)).reduce((n,e)=>n+e.amount,0);content.innerHTML=panel('Reporting period','<select id="period">'+options([['day','Today'],['week','Last 7 days'],['month','This month']],period)+'</select><p>'+start+' to '+now+'</p><button class="secondary-btn" data-action="export-ledger" data-id="">Export CSV</button>')+metrics([['Room payments',money(roomIncome)],['POS payments',money(pos)],['Expenses',money(out)],['Net recorded cash',money(roomIncome+pos-out)]])+panel('Cash flow summary','<p class="panel-subtitle">Income and expenses for the selected period</p>'+[['Room payments',roomIncome],['Restaurant',pos],['Expenses',out]].map(([label,value])=>'<div class="chart-row"><span>'+label+'</span><div class="chart-track"><i class="chart-fill '+(label==='Expenses'?'expense':'')+'" style="width:'+value/Math.max(1,roomIncome,pos,out)*100+'%"></i></div><strong>'+money(value)+'</strong></div>').join(''))+panel('Payments and expense ledger',table(['Date','Description','Type','Method','Reference','Amount'],financialEntries(list,state).filter(e=>within(e.date)).map(e=>[esc(e.date),esc(e.description),esc(e.kind),esc(e.method),esc(e.reference||'—'),money(e.amount)])));}
 if(current==='staff')content.innerHTML=panel('Staff assignments',form('staff',[field('Staff name',input('name')),field('Role',select('role',Object.keys(permissions).filter(r=>r!=='Owner').map(r=>[r,r])))],'Add staff'))+panel('Team',table(['Staff','Role','Modules'],state.staff.map(s=>[esc(s.name),esc(s.role),permissions[s.role].map(r=>sections[r]).join(', ')])))+panel('Role permissions (demo)',table(['Role','Accessible modules'],Object.entries(permissions).map(([r,p])=>[r,p.map(k=>sections[k]).join(', ')])));
}
function notify(text){message.textContent=text;}
async function addReservation(data) {
    const stay = hotel();
    const finish = () => {
        const type = stay.roomCatalog.find(t=>t.id===data.type);
        if(!type || data.start>=data.end || data.start<today() || Number(data.guests)>type.capacity) throw Error('Check dates and room capacity.');
        const unit = hotelRateStore.roomAvailability(stay,type,data.start,data.end,{arrivalTime:data.arrivalTime}).find(r=>r.status==='Available');
        if(!unit) throw Error('No room available for these dates.');
        const quote=hotelRateStore.quote(stay.id,type,data.start,data.end);
        const row={id:crypto.randomUUID(),guest:data.guest,stayId:stay.id,roomId:type.id,roomNumber:unit.number,stay:stay.name,room:type.name,source:data.source||'reception',guests:Number(data.guests),start:data.start,end:data.end,arrivalTime:data.arrivalTime,createdAt:new Date().toISOString(),total:quote.total,status:'confirmed',paymentStatus:'unpaid'};
        localStorage.setItem(reservationStore.key,JSON.stringify([...reservationStore.list(),row]));
    };
    return navigator.locks ? navigator.locks.request(reservationStore.key,finish) : finish();
}
content.addEventListener('submit',async e=>{e.preventDefault();const f=e.target;const data=Object.fromEntries(new FormData(f));const state=load();try{switch(f.dataset.kind){case 'booking-policy':{const n=Number(data.holdMinutes);if(!['Owner','Manager'].includes(role.value)||!Number.isInteger(n)||n<15||n>1440)throw Error('Choose a hold from 15 to 1440 minutes.');state.holdMinutes=n;break;}case 'rate':saveRateRule(data,state);break;case 'stock-item':addStockItem(data,state);break;case 'stock-movement':addStockMovement(state,data);break;case 'menu-item':{const amount=Number(data.price);if(!data.name.trim()||!Number.isSafeInteger(amount)||amount<=0)throw Error('Enter a valid menu item and price.');state.menu.push({id:crypto.randomUUID(),name:data.name.trim(),category:data.category,price:amount,stockId:data.stockId==='none'?'':data.stockId,active:true});break;}case 'audit-close':closeAudit(state,data,bookings());break;case 'folio-payment':recordRoomPayment(data.booking,Number(data.amount),data.method,data.reference);break;case 'allocate':{const booking=listBooking(data.booking);const room=state.rooms.find(r=>r.number===data.room);if(!room||booking.status!=='confirmed'||!isRoomAssignable(state,booking,room))throw Error('Room cannot be assigned for this reservation.');state.allocations[booking.id]=room.number;break;}case 'housekeeping-note':{const room=state.rooms.find(r=>r.number===data.room);if(!room)throw Error('Room not found.');room.note=data.note;room.assignedTo=data.assignedTo;break;}case 'room':if(!data.number.trim())throw Error('Enter a room number.');if(state.rooms.some(r=>r.number===data.number.trim()))throw Error('Room number already exists.');state.rooms.push({number:data.number.trim(),type:data.type,status:'Available'});break;case 'booking':await addReservation(data);render();notify('Saved successfully.');return;case 'guest':state.guests.push(data);break;case 'order':{const menu=state.menu.find(m=>m.id===data.menuId);const qty=Number(data.qty);if(!Number.isSafeInteger(qty)||qty<=0)throw Error('Enter a valid quantity.');if(data.service==='Room service'&&!activeBooking(state,state.rooms.find(r=>r.number===data.room)))throw Error('Choose an occupied room.');if(data.menuId&&(!menu||!menu.active))throw Error('Menu item unavailable.');if(menu){data.item=menu.name;data.price=menu.price;}if(menu?.stockId){addStockMovement(state,{itemId:menu.stockId,direction:'out',quantity:qty,date:today(),reason:'POS '+menu.name,reference:'Restaurant order'});}state.orders.push({...data,room:data.service==='Room service'?data.room:'Counter',bookingId:data.service==='Room service'?activeBooking(state,state.rooms.find(r=>r.number===data.room))?.id:null,id:crypto.randomUUID(),qty:Number(data.qty),total:Number(data.qty)*Number(data.price),status:'Open'});break;}case 'expense':state.expenses.push({...data,amount:Number(data.amount)});break;case 'staff':state.staff.push(data);break;}save(state);render();notify('Saved successfully.');}catch(error){notify(error.message);}});
content.addEventListener('change',e=>{const el=e.target;if(el.id==='calendar-start'&&el.value){calendarStart=el.value;render();return;}if(el.id==='folio-filter'){folioFilter=el.value;render();return;}if(el.id==='room-filter'){roomFilter=el.value;render();return;}if(el.id==='room-search'){roomSearch=el.value;render();return;}if(el.id==='booking-filter'){bookingFilter=el.value;render();return;}if(el.id==='period'){period=el.value;render();return;}if(el.dataset.room){const state=load();const room=state.rooms.find(r=>r.number===el.dataset.room);if(room&&!activeBooking(state,room)&&statuses.includes(el.value)){room.status=el.value;save(state);render();}}});
content.addEventListener('click',async e=>{const btn=e.target.closest('[data-action]');if(!btn)return;const state=load();const id=btn.dataset.id;if(btn.dataset.action==='export-ledger'){exportFinancialLedger(state);return;}if(btn.dataset.action==='folio'){selectedFolio=id;location.hash='folios';render();return;}if(btn.dataset.action==='print-folio'){window.print();return;}if(btn.dataset.action==='folio-back'){selectedFolio='';render();return;}if(btn.dataset.action.startsWith('calendar-')){calendarStart=btn.dataset.action==='calendar-today'?today():offsetDate(calendarStart,btn.dataset.action==='calendar-back'?-14:14);render();return;}if(btn.dataset.action==='custom-order'){const f=content.querySelector('form[data-kind="order"]');f.elements.menuId.value='';f.elements.item.readOnly=false;f.elements.price.readOnly=false;f.elements.item.value='';f.elements.price.value='';f.elements.item.focus();return;}if(btn.dataset.action==='menu'){const item=state.menu.find(m=>m.id===id);if(!item)return;const f=content.querySelector('form[data-kind="order"]');f.elements.menuId.value=item.id;f.elements.item.value=item.name;f.elements.price.value=item.price;f.elements.item.readOnly=true;f.elements.price.readOnly=true;f.elements.qty.focus();return;}const b=bookings().find(row=>row.id===id);try{if(['checkin','checkout','checkout-ready','confirm-hold','cancel'].includes(btn.dataset.action)){
    const action=btn.dataset.action;
    if(action==='checkout-ready'&&!confirm('Confirm that the guest has departed and the room has been inspected and cleaned. Mark it ready for the next guest?'))return;
    if(action==='checkout'&&!confirm('Confirm guest has physically left the room. Release unused nights; housekeeping will mark it ready.'))return;
    const number=document.getElementById('allocation-'+id)?.value;
    const result=await handleStayAction(action,id,number);render();notify(result);return;
}switch(btn.dataset.action){case 'rate-delete':state.rateRules=state.rateRules.filter(r=>r.id!==id);break;case 'menu-toggle':{const item=state.menu.find(m=>m.id===id);if(item)item.active=!item.active;break;}case 'pay':{const order=state.orders.find(o=>o.id===id);if(order&&order.status==='Open'){order.status='Paid';order.paidDate=today();}break;}}save(state);render();notify('Updated successfully.');}catch(error){notify(error.message);}});
document.querySelector('#mobile-menu').addEventListener('click',()=>document.body.classList.toggle('menu-open'));document.querySelector('#pms-nav').addEventListener('click',()=>document.body.classList.remove('menu-open'));property.addEventListener('change',()=>{roomFilter='all';roomSearch='';bookingFilter='all';selectedFolio='';calendarStart=today();render();});role.addEventListener('change',render);window.addEventListener('hashchange',render);window.addEventListener('storage',render);render();

let lastExpired=expiredBookingSignature();setInterval(()=>{const current=expiredBookingSignature();if(current!==lastExpired){lastExpired=current;render();}},5000);
