// Shared browser-demo financial and room-allocation helpers.
function roomPayments(booking) {
    if (Array.isArray(booking.paymentEntries)) return booking.paymentEntries;
    if (booking.paymentStatus !== 'paid') return [];
    return [{ amount: Number(booking.total), method: booking.paymentMethod || 'Online', date: booking.paymentDate || booking.start, reference: 'Existing demo payment' }];
}
function paidRoom(booking) {
    return roomPayments(booking).reduce((sum, entry) => sum + Number(entry.amount), 0);
}
function roomBalance(booking) {
    return Math.max(0, Number(booking.total) - paidRoom(booking));
}
function orderBalance(order) {
    return order.status === 'Paid' ? 0 : Number(order.total);
}
function folioTotals(booking, state) {
    const orders = state.orders.filter(order => order.bookingId === booking.id);
    const service = orders.reduce((sum, order) => sum + Number(order.total), 0);
    const paidService = orders.reduce((sum, order) => sum + (order.status === 'Paid' ? Number(order.total) : 0), 0);
    return { orders, service, paidService, roomPaid: paidRoom(booking), balance: roomBalance(booking) + service - paidService };
}
function saveBookingUpdate(id, update) {
    const rows = reservationStore.list();
    const booking = rows.find(row => row.id === id && row.stayId === property.value);
    if (!booking) throw Error('Reservation not found.');
    update(booking);
    localStorage.setItem(reservationStore.key, JSON.stringify(rows));
}
function recordRoomPayment(id, amount, method, reference) {
    saveBookingUpdate(id, booking => {
        if (booking.status === 'cancelled' || !Number.isSafeInteger(amount) || amount <= 0 || amount > roomBalance(booking)) {
            throw Error('Enter a valid payment within the remaining room balance.');
        }
        if (!['Cash','Mobile money','Bank transfer','Card'].includes(method)) throw Error('Choose a payment method.');
        booking.paymentEntries = [...roomPayments(booking), {amount, method, reference, date: today()}];
        booking.paymentStatus = roomBalance(booking) === 0 ? 'paid' : 'unpaid';
        booking.paymentMethod = method === 'Cash' ? 'cash' : method === 'Card' ? 'card' : method === 'Bank transfer' ? 'bank-transfer' : 'mobile-money';
        booking.paymentMode = 'demo';
        booking.paymentDate = today();
    });
}
function isRoomAssignable(state, booking, room) {
    if (room.type !== (booking.roomId || 'standard') || room.status === 'Maintenance') return false;
    const assigned = assignedRoomNumber(state,booking);
    if (assigned && assigned !== room.number) return false;
    return !bookings().some(other => other.id !== booking.id &&
        reservationIsActive(other) &&
        assignedRoomNumber(state,other) === room.number &&
        bookingOverlaps(other,booking.start,booking.end,today(),{arrivalTime:booking.arrivalTime}));
}
function reservationBoard(state, list, start) {
    const days = Array.from({length: 14}, (_, index) => offsetDate(start, index));
    const active = list.filter(booking => reservationIsActive(booking));
    const rows = state.rooms.map(room => [
        '<strong>' + esc(room.number) + '</strong><small class="board-type">' + esc(roomType(room.type)?.name) + '</small>',
        ...days.map(day => {
            const booking = active.find(b => assignedRoomNumber(state,b) === room.number && bookingOverlaps(b,day,offsetDate(day,1),today()));
            return booking ? '<button class="board-booking '+esc(booking.status)+'" data-action="folio" data-id="'+esc(booking.id)+'" title="'+esc(booking.guest)+'">'+esc(booking.guest)+'</button>' : room.status === 'Maintenance' ? '<span class="board-maintenance">Out</span>' : '<span class="board-free">—</span>';
        })
    ]);
    const missing = active.filter(b => !assignedRoomNumber(state,b) && b.start <= days.at(-1) && b.end > start);
    return panel('Room reservation calendar',
        '<div class="filter-row"><button class="secondary-btn" data-action="calendar-back" data-id="">Previous 14 days</button><label>Start date <input type="date" id="calendar-start" value="'+esc(start)+'"></label><button class="secondary-btn" data-action="calendar-next" data-id="">Next 14 days</button><button class="secondary-btn" data-action="calendar-today" data-id="">Today</button></div>'+
        '<p class="panel-subtitle">Select a reservation to open its folio. Unassigned bookings appear below.</p><div class="reservation-board">'+table(['Room',...days.map(d=>dateLabel(d))],rows)+'</div>'+
        '<h3 class="floor-title">Unassigned reservations in this period ('+missing.length+')</h3>'+table(['Guest','Room type','Dates','Assign'],missing.map(b=>[esc(b.guest),esc(b.room),esc(b.start)+' – '+esc(b.end),button('folio',b.id,'Open folio')])));
}
function financialEntries(list, state) {
    return [
        ...list.filter(b => b.status !== 'cancelled').flatMap(b=>roomPayments(b).map(p=>({date:p.date,description:b.guest,kind:'Room payment',method:p.method,reference:p.reference,amount:Number(p.amount)}))),
        ...state.orders.filter(o=>o.status==='Paid').map(o=>({date:o.paidDate,description:o.item,kind:'POS payment',method:o.paymentMethod||'Cash',reference:o.reference||'',amount:Number(o.total)})),
        ...state.expenses.map(e=>({date:e.date,description:e.description,kind:'Expense',method:e.method||'Cash',reference:e.reference||'',amount:-Number(e.amount)}))
    ].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}

function listBooking(id) {
    const booking = bookings().find(row => row.id === id);
    if (!booking) throw Error('Reservation not found.');
    return booking;
}
function renderFolios(state, list) {
    const eligible = list.filter(b => !['cancelled','expired','pending'].includes(b.status));
    const booking = eligible.find(b => b.id === selectedFolio);
    if (!booking) {
        const due = eligible.reduce((sum,b)=>sum+folioTotals(b,state).balance,0);
        const filtered = eligible.filter(b=>folioFilter==='all'||(folioFilter==='due'?folioTotals(b,state).balance>0:folioTotals(b,state).balance===0));
        return metrics([['Guest folios',eligible.length,'All non-cancelled stays','▤'],['Outstanding balance',money(due),'Room and service charges','¤'],['Open folios',eligible.filter(b=>folioTotals(b,state).balance>0).length,'Awaiting settlement','▧'],['Settled folios',eligible.filter(b=>folioTotals(b,state).balance===0).length,'Fully recorded','✓']])+
            panel('Guest folio register','<div class="filter-row"><label>Balance <select id="folio-filter">'+options([['all','All folios'],['due','Outstanding'],['settled','Settled']],folioFilter)+'</select></label></div>'+
            table(['Reference','Guest','Room','Room charges','Service charges','Amount due','Action'],filtered.map(b=>{const totals=folioTotals(b,state);return [esc(b.id.slice(0,8).toUpperCase()),esc(b.guest),esc(assignedRoomNumber(state,b)||b.room),money(b.total),money(totals.service),money(totals.balance),button('folio',b.id,'Open folio')];})));
    }
    const totals = folioTotals(booking,state);
    const assigned = assignedRoomNumber(state,booking);
    const candidates = state.rooms.filter(room => isRoomAssignable(state,booking,room));
    const mayAssign = permissions[role.value].includes('reception');
    const canPayRoom = booking.status!=='cancelled' && roomBalance(booking)>0;
    const identity = '<div class="folio-header"><div><span class="eyebrow">Folio '+esc(booking.id.slice(0,8).toUpperCase())+'</span><h2>'+esc(booking.guest)+'</h2><p>'+esc(booking.room)+' · '+esc(assigned?'Room '+assigned:'Unassigned')+'</p></div>'+stateBadge(booking.status)+'</div><div class="folio-info"><div><small>Arrival</small><strong>'+esc(booking.start)+'</strong></div><div><small>Departure</small><strong>'+esc(booking.end)+'</strong></div><div><small>Guests</small><strong>'+esc(booking.guests||1)+'</strong></div><div><small>Source</small><strong>'+esc(booking.source||'Online')+'</strong></div></div>';
    const assignment = mayAssign && booking.status==='confirmed' ? panel('Room assignment',candidates.length?form('allocate',['<input type="hidden" name="booking" value="'+esc(booking.id)+'">',field('Physical room',select('room',candidates.map(r=>[r.number,'Room '+r.number+' · '+r.status]),assigned))],'Assign room'):'<p class="note">No matching room is assignable for these dates.</p>'):'';
    const charges = [
        ['Accommodation',esc(booking.room),money(booking.total),money(totals.roomPaid),money(roomBalance(booking))],
        ...totals.orders.map(o=>['Room service',esc(o.item)+' × '+o.qty,money(o.total),money(o.status==='Paid'?o.total:0),money(orderBalance(o))])
    ];
    const payments = roomPayments(booking).map(p=>[esc(p.date),esc(p.method),esc(p.reference||'—'),money(p.amount)]);
    const paymentForm = canPayRoom?panel('Record room payment',form('folio-payment',['<input type="hidden" name="booking" value="'+esc(booking.id)+'">',field('Amount (TZS)',input('amount','number','min="1" max="'+roomBalance(booking)+'" value="'+roomBalance(booking)+'"')),field('Payment method',select('method',['Cash','Mobile money','Bank transfer','Card'].map(m=>[m,m]))),field('Reference / receipt (optional)','<input name="reference" maxlength="80">')],'Record payment')):'';
    const serviceSettlement = totals.orders.filter(o=>o.status==='Open').map(o=>[esc(o.item),money(o.total),button('pay',o.id,'Record service payment')]);
    return '<div class="folio-actions"><button class="secondary-btn" data-action="folio-back" data-id="">Back to folio register</button><button class="secondary-btn" data-action="print-folio" data-id="'+esc(booking.id)+'">Print folio</button></div>'+
        '<section class="admin-panel">'+identity+'</section>'+
        metrics([['Room total',money(booking.total),'Accommodation','▥'],['Service charges',money(totals.service),'Restaurant and room service','◇'],['Total paid',money(totals.roomPaid+totals.paidService),'Recorded payments','✓'],['Balance due',money(totals.balance),'All charges less payments','¤']])+
        assignment+panel('Folio charges',table(['Category','Description','Charge','Paid','Balance'],charges))+
        paymentForm+panel('Room payment history',table(['Date','Method','Reference','Amount'],payments))+
        (serviceSettlement.length?panel('Outstanding room-service orders',table(['Item','Amount','Action'],serviceSettlement)):'');
}
function renderHousekeeping(state) {
    const tasks = state.rooms.filter(room => ['Dirty','Cleaning','Maintenance'].includes(room.status));
    return metrics(['Dirty','Cleaning','Maintenance','Available'].map(status=>[status,state.rooms.filter(r=>r.status===status).length,'Rooms','▥']))+
        panel('Housekeeping task board', '<p class="panel-subtitle">Track rooms requiring cleaning or maintenance. Assign and update work here.</p>'+
            (tasks.length?'<div class="housekeeping-grid">'+tasks.map(room=>'<article class="task-card"><div class="room-top"><strong>Room '+esc(room.number)+'</strong>'+stateBadge(room.status)+'</div><p>'+esc(roomType(room.type)?.name)+'</p>'+
                '<form data-kind="housekeeping-note" class="admin-fields"><input type="hidden" name="room" value="'+esc(room.number)+'">'+field('Assigned to','<input name="assignedTo" value="'+esc(room.assignedTo||'')+'" placeholder="Staff member">')+field('Task note','<input name="note" value="'+esc(room.note||'')+'" placeholder="Cleaning or repair details">')+'<button>Save task</button></form>'+
                '<label class="task-status">Update room status<select data-room="'+esc(room.number)+'" aria-label="Room '+esc(room.number)+' status">'+options(statuses.filter(s=>s!=='Occupied').map(s=>[s,s]),room.status)+'</select></label></article>').join('')+'</div>':'<div class="note"><span class="empty-icon">✓</span>No rooms currently awaiting housekeeping. Dirty rooms appear here after checkout.</div>'));
}
function exportFinancialLedger(state) {
    const end=today();
    const start=period==='day'?end:period==='week'?offsetDate(end,-6):end.slice(0,7)+'-01';
    const entries=financialEntries(bookings(),state).filter(e=>e.date>=start&&e.date<=end);
    const csvCell=value=>{
        const text=String(value??'');
        const safe=/^[=+@\t\r-]/.test(text)&&typeof value!=='number'?"'"+text:text;
        return '"'+safe.replaceAll('"','""')+'"';
    };
    const rows=[['Date','Description','Type','Payment method','Reference','Amount (TZS)'],...entries.map(e=>[e.date,e.description,e.kind,e.method,e.reference,e.amount])];
    const blob=new Blob([rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download='safari-ledger-'+start+'-'+end+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
