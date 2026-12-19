import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const data = new Map();
const context = vm.createContext({
  localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
  crypto:webcrypto, Intl, Date,
  navigator:{locks:{request:async(key,fn)=>fn()}},
  platformBilling:{day:()=>date(0),feeSnapshot:()=>({})}
});
const date = offset => new Date(Date.parse(new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(new Date()))+offset*86400000).toISOString().slice(0,10);
vm.runInContext(readFileSync('dist/reservations.js','utf8')+'\nglobalThis.api={reservationStore,hotelRateStore,bookingOverlaps,seedHotelRooms};',context);
const {reservationStore,hotelRateStore,bookingOverlaps,seedHotelRooms}=context.api;
const type={id:'standard',stock:2,price:80000};
const stay={id:'demo-hotel',roomCatalog:[type]};
const active={id:'existing',stayId:stay.id,roomId:type.id,roomNumber:'101',start:date(2),end:date(3),status:'confirmed'};
const writeBookings=rows=>data.set(reservationStore.key,JSON.stringify(rows));
const unit=(start,end,number='101')=>hotelRateStore.roomAvailability(stay,type,start,end).find(room=>room.number===number).status;
writeBookings([active]);
assert.equal(unit(date(1),date(2)),'Available','Night before booking');
assert.equal(unit(date(2),date(3)),'Taken','Reserved night');
assert.equal(unit(date(3),date(4)),'Available','Checkout day is the next check-in');
assert.equal(unit(date(1),date(4)),'Taken','Any overlapping night prevents booking');
assert.equal(unit(date(4),date(7)),'Available','Further future dates');
assert.equal(unit(date(2),date(3),'102'),'Available','Other room unaffected');
assert.equal(bookingOverlaps(active,date(3),date(4),date(0)),false);
assert.equal(bookingOverlaps(active,date(1),date(2),date(0)),false);
const adjacent={...active,start:date(3),end:date(4),id:undefined};
const outcome=await reservationStore.completeDemoPayment(adjacent,'mobile-money','success',()=>unit(date(3),date(4))==='Available');
assert.ok(outcome.booking,'Next booking can be paid on the same room');
assert.equal(unit(date(3),date(4)),'Taken');
assert.equal(unit(date(4),date(5)),'Available','Adjacent booking does not block later nights');
const duplicate=await reservationStore.completeDemoPayment(adjacent,'mobile-money','success',()=>unit(date(3),date(4))==='Available');
assert.ok(duplicate.error,'Overlapping duplicate is rejected');

writeBookings([{...active,status:'cancelled'}]);
assert.equal(unit(date(2),date(3)),'Available','Cancellation releases reserved night');
writeBookings([{...active,status:'checked-in',start:date(-1),end:date(2)}]);
const rooms=seedHotelRooms(stay);rooms[0].status='Occupied';
data.set(hotelRateStore.key,JSON.stringify({[stay.id]:{rooms,allocations:{}}}));
assert.equal(unit(date(1),date(2)),'Occupied','Current stay blocks overlapping night');
assert.equal(unit(date(2),date(3)),'Available','Known future departure releases room');
writeBookings([{...active,status:'checked-in',start:date(-2),end:date(-1)}]);
assert.equal(unit(date(0),date(1)),'Occupied','Overdue guest blocks today');
assert.equal(unit(date(1),date(2)),'Available','Overdue guest does not block future forever');
writeBookings([]);
rooms[0].status='Maintenance';
data.set(hotelRateStore.key,JSON.stringify({[stay.id]:{rooms,allocations:{}}}));
assert.equal(unit(date(2),date(3)),'Maintenance','Maintenance closure still respected');
rooms[0].status='Available';
data.set(hotelRateStore.key,JSON.stringify({[stay.id]:{rooms,allocations:{},rateRules:[{type:type.id,start:date(2),end:date(3),price:80000,closed:true}]}}));
assert.equal(unit(date(2),date(3)),'Unavailable','Explicit hotel stop-sell still respected');
assert.equal(unit(date(3),date(4)),'Available','Stop-sell expires on its end date');

// Exercise the date-change event wiring independently of the rest of the DOM.
const app=readFileSync('dist/app.js','utf8');
const dateCode=app.slice(app.indexOf('function updateDateLimit()'),app.indexOf('function clearNearbySearch()'));
let changed=0, lastDates, count={textContent:''}, elements=[{hidden:false},{hidden:false}];
const field=value=>({value,listeners:{},addEventListener(event,fn){this.listeners[event]=fn;}});
const checkIn=field(date(2)),checkOut=field(date(3)),arrivalTime=field('14:00'),dateError={hidden:true,textContent:''};
const ui=vm.createContext({checkIn,checkOut,arrivalTime,zoneClock:{format:()=> '14:00'},dateError,hotelId:'demo-hotel',today:date(0),dateAfter:(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),property:{querySelectorAll:()=>elements,querySelector:()=>count},document:{querySelector:()=>({hidden:false})},requestedRoomId:'',activeDates:{},syncSearchUrl:d=>lastDates=d,refreshLiveAvailability:async()=>true,openProperty:()=>{changed++;elements.forEach(e=>e.hidden=false);},getDates:()=>{const start=checkIn.value,end=checkOut.value;return start&&end&&start<end?{start,end,nights:(Date.parse(end)-Date.parse(start))/86400000}:{error:'Chagua tarehe sahihi'};}});
vm.runInContext(dateCode,ui);
checkIn.value=date(3);await checkIn.listeners.change();
assert.equal(checkOut.value,date(4),'Arrival change advances stale departure');
assert.equal(lastDates.start,date(3));assert.equal(lastDates.end,date(4));
assert.equal(changed,1,'Room availability refreshes without submit');
checkOut.value=date(5);await checkOut.listeners.change();
assert.equal(lastDates.end,date(5));assert.equal(changed,2);
checkOut.value='';await checkOut.listeners.change();
assert.ok(elements.every(e=>e.hidden),'Invalid dates cannot show stale room availability');
assert.equal(dateError.hidden,false);
checkOut.value=date(4);await checkOut.listeners.change();
assert.ok(elements.every(e=>!e.hidden),'Valid dates restore room availability');
console.log('PASS: 19–20 / 20–21 equivalent, earlier/later dates, overlapping payment rejection, cancellation, occupancy, stop-sell, and date-change UI refresh.');
