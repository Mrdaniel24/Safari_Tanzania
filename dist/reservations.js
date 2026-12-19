const reservationStore = {
    key: 'safari-reservations-v1',

    list() {
        return JSON.parse(localStorage.getItem(this.key) || '[]').map(b =>
            b.status === 'pending' && b.expiresAt && Date.parse(b.expiresAt) <= Date.now()
                ? {...b,status:'expired'} : b);
    },
    holdMinutes(stayId) {
        const minutes = Number(hotelRateStore.property(stayId).holdMinutes);
        return Number.isInteger(minutes) && minutes >= 15 && minutes <= 1440 ? minutes : 120;
    },
    reserveUnpaid(reservation, checkAvailability) {
        const finish = () => {
            if (!checkAvailability()) return {error:'Chumba hakipatikani kwa muda huu.'};
            const createdAt = new Date().toISOString();
            const booking = {...reservation,id:crypto.randomUUID(),createdAt,status:'pending',paymentStatus:'unpaid',
                expiresAt:new Date(Date.now()+this.holdMinutes(reservation.stayId)*60000).toISOString()};
            localStorage.setItem(this.key,JSON.stringify([...this.list(),booking]));
            return {booking};
        };
        return navigator.locks ? navigator.locks.request(this.key,finish) : finish();
    },

    completeDemoPayment(reservation, paymentMethod, outcome, checkAvailability) {
        if (outcome !== 'success') return { error: 'Malipo ya majaribio yamekataliwa. Jaribu tena.' };
        if (!['mobile-money', 'card'].includes(paymentMethod)) return { error: 'Chagua njia ya malipo.' };
        const finish = () => {
            if (!checkAvailability()) return { error: 'Chumba kimejaa kwa tarehe hizi.' };
            const booking = {
                ...reservation,
                id: crypto.randomUUID(),
                status: 'confirmed',
                createdAt: new Date().toISOString(),
                paymentStatus: 'paid',
                paymentMethod,
                paymentMode: 'demo',
                paymentDate: platformBilling.day(),
            };
            try { booking.platformSplit = platformBilling.feeSnapshot(booking); } catch (error) { return {error:error.message}; }
            localStorage.setItem(this.key, JSON.stringify([...this.list(), booking]));
            return { booking };
        };
        return navigator.locks ? navigator.locks.request(this.key, finish) : finish();
    },

    update(id, status, details = {}) {
        const transitions = {
            pending: ['confirmed','cancelled'],
            confirmed: ['checked-in', 'cancelled'],
            'checked-in': ['checked-out'],
        };
        const rows = this.list();
        const booking = rows.find(row => row.id === id);
        if (!transitions[booking?.status]?.includes(status)) return false;
        if (status === 'cancelled' && (booking.paymentStatus === 'paid' || booking.paymentEntries?.some(p=>p.amount>0))) return false;
        const now = new Date().toISOString();
        if (status === 'confirmed') booking.confirmedAt = now;
        if (status === 'checked-in') {
            if (!details.roomNumber || !details.checkedInAt || !details.expectedCheckoutAt) return false;
            booking.roomNumber = details.roomNumber;
            booking.checkedInAt = details.checkedInAt;
            booking.expectedCheckoutAt = details.expectedCheckoutAt;
        }
        if (status === 'checked-out') booking.checkedOutAt = now;
        booking.status = status;
        localStorage.setItem(this.key, JSON.stringify(rows));
        return true;
    },

    peakReserved(stayId, start, end, roomId = 'standard') {
        const changes = new Map();
        for (const row of this.list()) {
            if (row.stayId !== stayId || (row.roomId || 'standard') !== roomId || !reservationIsActive(row) || row.end <= start || row.start >= end) continue;
            const first = row.start < start ? start : row.start;
            const last = row.end > end ? end : row.end;
            changes.set(first, (changes.get(first) || 0) + 1);
            changes.set(last, (changes.get(last) || 0) - 1);
        }
        let current = 0;
        let peak = 0;
        for (const date of [...changes.keys()].sort()) {
            current += changes.get(date);
            peak = Math.max(peak, current);
        }
        return peak;
    },
};

function assignedRoomNumber(state, booking) {
    return String(state.allocations?.[booking.id] || booking.roomNumber || '');
}
function seedHotelRooms(stay) {
    let number = 101;
    return stay.roomCatalog.flatMap(type => Array.from({length: Math.max(0, Number(type.stock) || 0)}, () =>
        ({number: String(number++), type: type.id, status: 'Available'})));
}
// Local time is EAT (UTC+03:00); intervals are [arrival, departure).
const stayDayMs = 86400000;
function stayClock(date,time='00:00') {
    return Date.parse(date+'T'+(/^([01]\d|2[0-3]):[0-5]\d$/.test(time)?time:'00:00')+':00+03:00');
}
function reservationIsActive(booking, now=Date.now()) {
    return ['confirmed','checked-in'].includes(booking.status) ||
        (booking.status==='pending' && booking.expiresAt && Date.parse(booking.expiresAt)>now);
}
function bookingWindow(booking,today,now=Date.now()) {
    let start = stayClock(booking.start,booking.arrivalTime);
    let end = stayClock(booking.end,booking.arrivalTime);
    if (booking.status==='checked-in') {
        if (booking.checkedInAt) start=Date.parse(booking.checkedInAt);
        if (booking.expectedCheckoutAt) end=Date.parse(booking.expectedCheckoutAt);
        // An overdue guest is still physically present. Keep today blocked;
        // future nights do not remain reserved indefinitely.
        if (end<=now) end=Math.max(end,stayClock(today)+stayDayMs);
    }
    return {start,end};
}
function bookingOverlaps(booking,start,end,today,options={}) {
    const range=bookingWindow(booking,today);
    const requestedStart=options.startAt ?? stayClock(start,options.arrivalTime);
    const requestedEnd=options.endAt ?? stayClock(end,options.arrivalTime);
    return requestedStart<requestedEnd && range.start<requestedEnd && range.end>requestedStart;
}
function plannedCheckout(booking,checkedInAt) {
    const nights=Math.max(1,Math.round((Date.parse(booking.end)-Date.parse(booking.start))/stayDayMs));
    return new Date(Date.parse(checkedInAt)+nights*stayDayMs).toISOString();
}
function stayTimestamp(value) {
    return value ? new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)) : '—';
}
function departureDue(booking) {
    return booking.status==='checked-in' && (booking.expectedCheckoutAt ? Date.parse(booking.expectedCheckoutAt)<=Date.now() : stayClock(booking.end,booking.arrivalTime)<=Date.now());
}
function expiredBookingSignature() {
    return reservationStore.list().filter(b=>b.status==='expired').map(b=>b.id).join('|');
}

// Shared availability and rate rules for the public booking site and hotel workspace.
const hotelRateStore = {
    key: 'safari-hotel-pms-v1',
    property(id) {
        return JSON.parse(localStorage.getItem(this.key) || '{}')[id] || {};
    },
    quote(stayId, room, start, end) {
        if (!start || !end || start >= end) return {total:room.price, nights:1, closed:false, average:room.price};
        const settings = this.property(stayId);
        const rates = settings.rateRules || [];
        const nights = (Date.parse(end)-Date.parse(start))/86400000;
        let total = 0, closed = false;
        for (let day = Date.parse(start); day < Date.parse(end); day += 86400000) {
            const date = new Date(day).toISOString().slice(0,10);
            const rule = rates.filter(r=>r.type===room.id&&r.start<=date&&r.end>date).at(-1);
            total += rule ? Number(rule.price) : Number(room.price);
            closed ||= Boolean(rule?.closed);
        }
        return {total, nights, closed, average: Math.round(total/nights)};
    },
    roomAvailability(stay, type, start, end, options = {}) {
        const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Africa/Dar_es_Salaam'}).format(new Date());
        const state = this.property(stay.id);
        start ||= today;
        end ||= new Date(Date.parse(start) + 86400000).toISOString().slice(0,10);
        const units = (Array.isArray(state.rooms) ? state.rooms : seedHotelRooms(stay)).filter(r => r.type === type.id).map(r => ({...r, number:String(r.number)}));
        const active = reservationStore.list().filter(b => b.id !== options.excludeBookingId && b.stayId === stay.id && (b.roomId || 'standard') === type.id && reservationIsActive(b));
        const assigned = new Map(units.map(r => [r.number, []]));
        const legacy = [];
        for (const b of active) {
            const number = assignedRoomNumber(state,b);
            if (assigned.has(number)) assigned.get(number).push(b);
            else legacy.push(b);
        }
        const overlaps = (a,b) => {const range=bookingWindow(b,today);return bookingOverlaps(a,b.start,b.end,today,{startAt:range.start,endAt:range.end});};
        let unallocatedConflict = false;
        for (const b of legacy.sort((a,b) => a.start.localeCompare(b.start))) {
            const unit = units.find(r => r.status !== 'Maintenance' && !assigned.get(r.number).some(other => overlaps(other,b)));
            if (unit) assigned.get(unit.number).push(b);
            else if (bookingOverlaps(b,start,end,today,options)) unallocatedConflict = true;
        }
        const quote = this.quote(stay.id,type,start,end);
        const closed = options.closed || quote.closed;
        const result = units.map(r => {
            const reservations = assigned.get(r.number);
            const overlapping = reservations.filter(b => bookingOverlaps(b,start,end,today,options));
            const occupied = overlapping.some(b => b.status === 'checked-in');
            const currentlyOccupied = reservations.some(b => b.status === 'checked-in');
            let status = 'Available';
            if (r.status === 'Maintenance') status = 'Maintenance';
            else if (occupied || (r.status === 'Occupied' && !currentlyOccupied)) status = 'Occupied';
            else if (overlapping.some(b=>b.status==='confirmed')) status = 'Taken';
            else if (overlapping.length) status = 'Held';
            else if (start <= today && ['Dirty','Cleaning'].includes(r.status)) status = r.status;
            else if (closed || unallocatedConflict) status = 'Unavailable';
            return {...r,status};
        });
        // Published stock is a sales limit; existing reservations consume it first.
        const occupiedOrTaken = result.filter(r => ['Occupied','Taken','Held'].includes(r.status)).length;
        let remaining = Math.max(0, Number(type.stock) - occupiedOrTaken);
        return result.map(r => r.status !== 'Available' ? r : remaining-- > 0 ? r : {...r,status:'Unavailable'});
    },
    capacity(stayId, room) {
        const physical = this.property(stayId).rooms;
        return Array.isArray(physical) ? Math.min(room.stock, physical.filter(r=>r.type===room.id&&r.status!=='Maintenance').length) : room.stock;
    }
};

function checkInReservation(stay,state,booking,roomNumber,now=new Date()) {
    if (booking.status !== 'confirmed') throw Error('Confirm this reservation before check-in.');
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(now);
    if (booking.start>date || booking.end<date) throw Error('Check-in is outside the booked dates.');
    const room=state.rooms.find(r=>r.number===roomNumber);
    const type=stay.roomCatalog.find(t=>t.id===booking.roomId);
    if (!room || room.status!=='Available' || !type || room.type!==type.id || (assignedRoomNumber(state,booking)&&assignedRoomNumber(state,booking)!==roomNumber)) throw Error('This room is not ready for check-in.');
    const checkedInAt=now.toISOString();
    const expectedCheckoutAt=plannedCheckout(booking,checkedInAt);
    const available=hotelRateStore.roomAvailability(stay,type,booking.start,booking.end,{excludeBookingId:booking.id,startAt:now.getTime(),endAt:Date.parse(expectedCheckoutAt)}).some(r=>r.number===roomNumber&&r.status==='Available');
    if (!available) throw Error('The 24-hour stay would overlap another reservation or closure. Resolve the conflicting reservation or arrival time before checking in.');
    if (!reservationStore.update(booking.id,'checked-in',{roomNumber,checkedInAt,expectedCheckoutAt})) throw Error('Check-in failed. Refresh and try again.');
    return {checkedInAt,expectedCheckoutAt};
}
