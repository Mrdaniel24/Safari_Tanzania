// Operational modules, retaining existing demo property records.
function ensureOperations(state) {
    state.rateRules ||= [];
    state.inventory ||= [];
    state.stockMovements ||= [];
    state.auditClosures ||= [];
    state.menu ||= menuItems.map(([name,category,price],index)=>({id:'sample-'+index,name,category,price,stockId:'',active:true}));
    return state;
}
function rateFields(state) {
    const types=hotel().roomCatalog.map(t=>[t.id,t.name+' · '+money(t.price)]);
    const ruleRows=state.rateRules.map(r=>[esc(roomType(r.type)?.name||r.type),esc(r.start),esc(r.end),money(r.price),r.closed?'Closed':'Open',button('rate-delete',r.id,'Remove rule')]);
    return metrics([['Room types',types.length,'Published room categories','▥'],['Rate plans',state.rateRules.length,'Date-based pricing','¤'],['Closed periods',state.rateRules.filter(r=>r.closed).length,'Stop-sell dates','▦'],['Base rate',money(Math.min(...hotel().roomCatalog.map(t=>t.price))),'Lowest nightly rate','¤']])+
        panel('Rate & availability rules','<p class="panel-subtitle">Rules apply to reception and public website bookings in this browser. Check-out date is excluded; a new rule overrides older overlapping rules.</p>'+
          form('rate',[field('Room type',select('type',types)),field('Start date',input('start','date','value="'+today()+'"')),field('End date',input('end','date','value="'+offsetDate(today(),7)+'"')),field('Nightly rate (TZS)',input('price','number','min="0"')),field('Availability',select('availability',[['open','Open for sale'],['closed','Stop sell']]))],'Save rate rule'))+
        panel('Active rate rules',table(['Room type','Start','End (exclusive)','Nightly rate','Availability','Action'],ruleRows))+
        panel('Room type capacity',table(['Room type','Base rate','Catalog stock','Sellable physical stock'],hotel().roomCatalog.map(t=>[esc(t.name),money(t.price),t.stock,hotelRateStore.capacity(property.value,t)])));
}
function saveRateRule(data,state){
    const amount=Number(data.price);
    if(!roomType(data.type)||data.start>=data.end||!Number.isSafeInteger(amount)||amount<0)throw Error('Choose a valid room type, period and nightly rate.');
    state.rateRules.push({id:crypto.randomUUID(),type:data.type,start:data.start,end:data.end,price:amount,closed:data.availability==='closed'});
}
function stockBalance(state,id){
    return state.stockMovements.filter(m=>m.itemId===id).reduce((n,m)=>n+Number(m.quantity),0);
}
function addStockMovement(state,data){
    const item=state.inventory.find(i=>i.id===data.itemId);
    const quantity=Number(data.quantity);
    if(!item||!Number.isFinite(quantity)||quantity<=0)throw Error('Enter a valid quantity.');
    const signed=data.direction==='in'?quantity:-quantity;
    if(stockBalance(state,item.id)+signed<0)throw Error('Insufficient stock for this issue.');
    state.stockMovements.push({id:crypto.randomUUID(),itemId:item.id,date:data.date||today(),quantity:signed,reason:data.reason,reference:data.reference||'',unitCost:Number(data.unitCost||0)});
}
function renderStock(state){
    const rows=state.inventory.map(i=>{const balance=stockBalance(state,i.id);return [esc(i.code),esc(i.name),esc(i.category),esc(i.unit),balance,balance<=i.minimum?stateBadge('Low stock'):stateBadge('Available')];});
    return metrics([['Stock items',state.inventory.length,'Catalogued supplies','▥'],['Low stock',state.inventory.filter(i=>stockBalance(state,i.id)<=i.minimum).length,'At or below reorder level','!'],['Receipts',state.stockMovements.filter(m=>m.quantity>0).length,'Stock-in transactions','↳'],['Issues',state.stockMovements.filter(m=>m.quantity<0).length,'Stock-out transactions','↗']])+
      panel('Inventory catalogue',form('stock-item',[field('SKU',input('code')),field('Item name',input('name')),field('Department',select('category',['Restaurant','Bar','Housekeeping','Maintenance','General'].map(v=>[v,v]))),field('Unit',select('unit',['Piece','Bottle','Kg','Litre','Pack'].map(v=>[v,v]))),field('Reorder level',input('minimum','number','min="0" value="0" step="any"'))],'Add inventory item')+table(['SKU','Item','Department','Unit','Balance','Status'],rows))+
      panel('Receive or issue stock',state.inventory.length?form('stock-movement',[field('Item',select('itemId',state.inventory.map(i=>[i.id,i.name+' · '+stockBalance(state,i.id)+' '+i.unit]))),field('Movement',select('direction',[['in','Receive stock'],['out','Issue / consumption']])),field('Quantity',input('quantity','number','min="0.01" step="any"')),field('Date',input('date','date','value="'+today()+'"')),field('Reason / supplier',input('reason')),field('Unit cost (TZS, optional)','<input name="unitCost" type="number" min="0" step="any">'),field('Reference (optional)','<input name="reference">')],'Record movement'):'<p class="note">Add an inventory item before receiving stock.</p>')+
      panel('Stock movement history',table(['Date','Item','Movement','Quantity','Reason','Reference','Unit cost'],state.stockMovements.slice().reverse().map(m=>[esc(m.date),esc(state.inventory.find(i=>i.id===m.itemId)?.name),m.quantity>0?'Stock in':'Stock out',Math.abs(m.quantity),esc(m.reason),esc(m.reference||'—'),money(m.unitCost)])));
}
function addStockItem(data,state){
    if(!data.code.trim()||!data.name.trim()||state.inventory.some(i=>i.code.toLowerCase()===data.code.trim().toLowerCase()))throw Error('Use a unique SKU and item name.');
    state.inventory.push({id:crypto.randomUUID(),code:data.code.trim(),name:data.name.trim(),category:data.category,unit:data.unit,minimum:Number(data.minimum)});
}
function renderMenu(state){
    return panel('Restaurant menu catalogue','<p class="panel-subtitle">Set prices and optionally link an item to stock. A linked item consumes one inventory unit per quantity sold.</p>'+
      form('menu-item',[field('Menu item',input('name')),field('Category',input('category')),field('Price TZS',input('price','number','min="1"')),field('Stock item (optional)',select('stockId',[['none','No inventory link'],...state.inventory.map(i=>[i.id,i.name+' ('+i.unit+')'])]))],'Add menu item')+
      table(['Item','Category','Price','Linked stock','Availability','Action'],state.menu.map(m=>[esc(m.name),esc(m.category),money(m.price),esc(state.inventory.find(i=>i.id===m.stockId)?.name||'—'),m.active?stateBadge('Available'):stateBadge('Hidden'),button('menu-toggle',m.id,m.active?'Hide':'Show')])));
}
function auditSnapshot(state,list,date){
    const entries=financialEntries(list,state).filter(e=>e.date===date);
    const rooms=entries.filter(e=>e.kind==='Room payment').reduce((n,e)=>n+e.amount,0);
    const pos=entries.filter(e=>e.kind==='POS payment').reduce((n,e)=>n+e.amount,0);
    const expenses=-entries.filter(e=>e.kind==='Expense').reduce((n,e)=>n+e.amount,0);
    const expectedCash=entries.filter(e=>String(e.method).toLowerCase()==='cash').reduce((n,e)=>n+e.amount,0);
    const inhouse=list.filter(b=>b.status==='checked-in');
    const overdue=list.filter(b=>b.status==='checked-in'&&b.end<=date);
    const missed=list.filter(b=>b.status==='confirmed'&&b.start<=date);
    const openOrders=state.orders.filter(o=>o.status==='Open').length;
    const balance=list.filter(b=>b.status!=='cancelled').reduce((n,b)=>n+folioTotals(b,state).balance,0);
    return {date,rooms,pos,expenses,expectedCash,occupancy:state.rooms.filter(r=>r.status==='Occupied').length,totalRooms:state.rooms.length,inhouse:inhouse.length,overdue:overdue.length,missed:missed.length,openOrders,balance};
}
function renderAudit(state,list){
    const a=auditSnapshot(state,list,today());const closed=state.auditClosures.find(r=>r.date===a.date);
    return metrics([['Room receipts',money(a.rooms),'Today','¤'],['POS receipts',money(a.pos),'Today','◇'],['Expenses',money(a.expenses),'Today','▧'],['Net cash',money(a.rooms+a.pos-a.expenses),'Today','✓']])+
      panel('End-of-day reconciliation','<p class="panel-subtitle">Review unresolved arrivals, departures, open orders and folio balances before recording the day-end snapshot.</p>'+table(['Check','Count / amount'],[['In-house reservations',a.inhouse],['Arrivals not checked in',a.missed],['Overdue departures',a.overdue],['Open orders',a.openOrders],['Outstanding folio balance',money(a.balance)],['Expected physical cash',money(a.expectedCash)]])+ (closed?'<p class="note">A snapshot for today has already been recorded.</p>':form('audit-close',[field('Cash counted (TZS)',input('counted','number','min="0"')),field('Reconciliation note',input('note'))],'Record night audit')))+
      panel('Night audit archive',table(['Business date','Room receipts','POS','Expenses','Net recorded','Expected cash','Cash counted','Variance','Note'],state.auditClosures.slice().reverse().map(r=>[esc(r.date),money(r.rooms),money(r.pos),money(r.expenses),money(r.rooms+r.pos-r.expenses),money(r.expectedCash??(r.counted-r.variance)),money(r.counted),money(r.variance),esc(r.note)])));
}
function closeAudit(state,data,list){
    const a=auditSnapshot(state,list,today());
    if(state.auditClosures.some(r=>r.date===a.date))throw Error('Night audit already recorded for today.');
    const counted=Number(data.counted);
    if(!Number.isSafeInteger(counted)||counted<0)throw Error('Enter valid counted cash.');
    state.auditClosures.push({...a,counted,variance:counted-a.expectedCash,note:data.note});
}
function renderFrontDesk(state,list){
    const arrivals=list.filter(b=>b.status==='confirmed'&&b.start<=today());
    const holds=list.filter(b=>b.status==='pending');
    const departures=list.filter(b=>departureDue(b));
    const inhouse=list.filter(b=>b.status==='checked-in');
    const rows=items=>table(['Guest','Room','Arrival','Departure','Balance','Action'],items.map(b=>[esc(b.guest),esc(assignedRoomNumber(state,b)||b.room),esc(b.checkedInAt?stayTimestamp(b.checkedInAt):b.start+' '+(b.arrivalTime||'00:00')),esc(b.expectedCheckoutAt?stayTimestamp(b.expectedCheckoutAt):b.end+' '+(b.arrivalTime||'00:00')),money(folioTotals(b,state).balance),receptionActions(state,b)]));
    return metrics([['Expected arrivals',arrivals.length,'Today and outstanding','↳'],['Departures due',departures.length,'Check-out queue','↗'],['In house',inhouse.length,'Current guests','▥'],['Rooms ready',state.rooms.filter(r=>r.status==='Available').length,'Available clean rooms','✓']])+
      '<div class="overview-grid">'+panel('Arrival queue',rows(arrivals))+panel('Departure queue',rows(departures))+'</div>'+panel('In-house guest register',rows(inhouse))+panel('Unpaid booking holds',table(['Guest','Room','Hold expires (EAT)','Action'],holds.map(b=>[esc(b.guest)+'<small class="board-type">'+esc(b.id.slice(0,8).toUpperCase())+(b.guestPhone?' · '+esc(b.guestPhone):'')+'</small>',esc(assignedRoomNumber(state,b)),esc(stayTimestamp(b.expiresAt)),receptionActions(state,b)])))+
      panel('Reception actions','<div class="filter-row"><a class="primary-action" href="#reception">New reservation / check-in</a><a class="secondary-btn" href="#calendar">Reservation calendar</a><a class="secondary-btn" href="#housekeeping">Housekeeping board</a></div>');
}

function renderHotelBilling(){
    const id=property.value, plan=platformBilling.read().plans[id], summary=platformBilling.summary(id);
    const badge=(label,style)=>'<span class="state '+style+'">'+esc(label)+'</span>';
    return metrics([['Gross online bookings',money(summary.gross),'Calculated booking splits','¤'],['Safari fixed fees',money(summary.fee),'Captured when online booking was paid','▧'],['Net awaiting payout',money(summary.pending),'Hotel receivables','¤'],['Hotel payout recorded',money(summary.settled),'Demo settlement ledger','✓']])+
        panel('Your platform pricing',plan?table(['Plan','Fixed fee per online booking','Monthly subscription','Updated'],[[esc(plan.mode),money(plan.mode==='subscription'?0:plan.commission),money(plan.mode==='commission'?0:plan.monthly),esc(plan.updated)]]):'<p class="note">Platform admin has not configured pricing for this property yet.</p>')+
        panel('Booking settlements',table(['Booking','Channel','Gross payment','Safari fee','Hotel net','Payout status'],summary.rows.map(({booking:b,split:s,payout:p})=>[esc(b.id.slice(0,8).toUpperCase()),esc(b.source),money(b.total),s?money(s.fee):'—',s?money(s.net):'—',p?badge('Recorded','Available'):s?badge('Pending','Open'):badge('Needs review','unpaid')])))+
        panel('Subscription bills',table(['Month','Invoiced','Paid','Balance','Status'],summary.invoices.map(i=>[esc(i.month),money(i.amount),money(i.paid),money(i.amount-i.paid),i.paid===i.amount?badge('Paid','Available'):badge(i.paid?'Part paid':'Unpaid','Open')])))+
        panel('Recorded payout references',table(['Booking','Date','Reference','Hotel net'],summary.rows.filter(r=>r.payout).map(({booking:b,payout:p})=>[esc(b.id.slice(0,8).toUpperCase()),esc(p.date),esc(p.reference),money(p.amount)])))+
        panel('Subscription payment history',table(['Month','Date','Method','Reference','Amount'],summary.invoices.flatMap(i=>i.payments.map(p=>[esc(i.month),esc(p.date),esc(p.method),esc(p.reference),money(p.amount)]))));
}
