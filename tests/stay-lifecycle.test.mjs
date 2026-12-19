import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
const store=new Map();
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(new Date());
const day=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
let fakeNow=Date.parse(today+'T21:59:00+03:00');
class Clock extends Date {
    constructor(...args){super(...(args.length?args:[fakeNow]));}
    static now(){return fakeNow;}
}
const ctx=vm.createContext({localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},crypto:webcrypto,Intl,Date:Clock,navigator:{locks:{request:async(k,fn)=>fn()}},platformBilling:{day:()=>today,feeSnapshot:()=>({})}});
vm.runInContext(fs.readFileSync('dist/reservations.js','utf8')+'\nglobalThis.api={reservationStore,hotelRateStore,seedHotelRooms,checkInReservation,plannedCheckout,bookingOverlaps};',ctx);
const {reservationStore:rs,hotelRateStore:hrs,seedHotelRooms,checkInReservation}=ctx.api;
const type={id:'standard',stock:1,price:80000};const stay={id:'demo',roomCatalog:[type]};const state={rooms:seedHotelRooms(stay),allocations:{},holdMinutes:120};
function save(){store.set(hrs.key,JSON.stringify({demo:state}));}save();
const status=(start,end,time)=>hrs.roomAvailability(stay,type,start,end,{arrivalTime:time})[0].status;
const input={stayId:'demo',roomId:'standard',roomNumber:'101',start:day(0),end:day(1),arrivalTime:'22:00',total:80000,guest:'Demo',guestPhone:'000'};
const isFree=()=>status(day(0),day(1),'22:00')==='Available';
const first=await rs.reserveUnpaid(input,isFree);
assert.equal(first.booking.status,'pending');
assert.equal(Date.parse(first.booking.expiresAt)-fakeNow,120*60000);
assert.equal(status(day(0),day(1),'22:00'),'Held');
assert.equal(status(day(1),day(2),'22:00'),'Available');
assert.ok((await rs.reserveUnpaid(input,isFree)).error);
fakeNow+=121*60000;
assert.equal(rs.list()[0].status,'expired');
assert.equal(rs.update(first.booking.id,'confirmed'),false);
assert.equal(status(day(0),day(1),'22:00'),'Available');
// Hotel confirms a three-night no-payment hold. Actual sign-in 22:00 starts the 72-hour clock.
store.set(rs.key,JSON.stringify(rs.list()));
fakeNow=Date.parse(day(0)+'T22:00:00+03:00');
const three={...input,end:day(3),total:240000};
const hold=await rs.reserveUnpaid(three,()=>status(day(0),day(3),'22:00')==='Available');
assert.equal(rs.update(hold.booking.id,'confirmed'),true);
const b=rs.list().find(x=>x.id===hold.booking.id);
const check=checkInReservation(stay,state,b,'101',new Clock());
state.rooms[0].status='Occupied';save();
assert.equal(Date.parse(check.expectedCheckoutAt),fakeNow+72*3600000);
assert.equal(status(day(1),day(2),'14:00'),'Occupied');
assert.equal(status(day(3),day(4),'22:00'),'Available');
// A guest leaves next morning at 08:00 EAT, releasing the unused period.
fakeNow=Date.parse(day(1)+'T08:00:00+03:00');
assert.equal(rs.update(b.id,'checked-out'),true);
state.rooms[0].status='Dirty';save();
assert.equal(status(day(1),day(2),'08:00'),'Dirty');
state.rooms[0].status='Available';save();
assert.equal(status(day(1),day(2),'08:00'),'Available');
assert.equal(status(day(2),day(3),'14:00'),'Available');
const ended=rs.list().find(x=>x.id===b.id);
assert.equal(ended.checkedOutAt,new Clock().toISOString());
assert.equal(ended.total,240000,'Financial record is retained for hotel settlement');
assert.equal(ended.paymentStatus,'unpaid');
// A late check-in that would shift the 24h checkout into someone else's booking is rejected.
fakeNow=Date.parse(day(1)+'T22:00:00+03:00');
const early={...input,id:'x',start:day(1),end:day(2),arrivalTime:'14:00',status:'confirmed',paymentStatus:'unpaid'};
const next={...input,id:'y',start:day(2),end:day(3),arrivalTime:'14:00',status:'confirmed',paymentStatus:'unpaid'};
store.set(rs.key,JSON.stringify([early,next]));
assert.throws(()=>checkInReservation(stay,state,early,'101',new Clock()),/overlap/);
assert.equal(rs.list()[0].status,'confirmed');
console.log('PASS: timed hold, automatic expiry, hotel confirmation, 72h stay clock, early checkout, cleaning, same-day resell, preserved financial record and late-arrival overlap protection.');
