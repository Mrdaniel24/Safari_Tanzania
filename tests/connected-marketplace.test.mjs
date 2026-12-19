import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {api} from '../worker/api.mjs';
const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+name,'utf8'));
class Statement {
 constructor(source,args=[]){this.source=source;this.args=args;}
 bind(...args){return new Statement(this.source,args);}
 first(){return sql.prepare(this.source).get(...this.args);}
 all(){return {results:sql.prepare(this.source).all(...this.args)};}
 run(){const r=sql.prepare(this.source).run(...this.args);return {meta:{changes:r.changes}};}
}
const DB={prepare:s=>new Statement(s),batch:async arr=>{sql.exec('BEGIN');try{const result=arr.map(x=>x.run());sql.exec('COMMIT');return result;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const origin='https://test.invalid';
async function call(path,identity='owner',body,expected=200){
 const headers={'oai-authenticated-user-id':identity,'oai-authenticated-user-email':identity+'@example.com'};
 if(body!==undefined)Object.assign(headers,{'Content-Type':'application/json',origin});
 const response=await api(new Request(origin+'/api/'+path,{headers,method:body===undefined?'GET':'POST',body:body===undefined?undefined:JSON.stringify(body)}),{DB});
 const result=await response.json();assert.equal(response.status,expected,JSON.stringify(result));return result;
}
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(new Date());
const date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
const path='public/availability?'+new URLSearchParams({arrival:today,departure:date(1),time});
assert.equal((await call(path)).hotels.length,0);
const {id}=await call('training-property','owner',{},201);
assert.equal((await call('training-property','owner',{})).id,id);
const hotel=(await call(path,'guest')).hotels.find(h=>h.id===id);assert.equal(hotel.training,1);assert.equal(hotel.rooms.length,5);
const room=hotel.rooms[0];assert.equal(room.status,'Available');
const bookingInput={roomId:room.id,arrival:today,departure:date(1),time,expectedTotal:room.total,name:'Test guest',phone:'000000000',email:'',guests:1,requestKey:'test-key'};
const {booking}=await call('public/bookings','guest',bookingInput,201);assert.equal(booking.status,'Pending');
let owner=await call('properties/'+id);assert.equal(owner.bookings[0].id,booking.id);assert.equal(owner.bookings[0].status,'Pending');
assert.equal((await call('public/my-bookings','guest')).bookings[0].id,booking.id);
assert.equal((await call('public/my-bookings','another-guest')).bookings.length,0);
await call('properties/'+id,'another-guest',undefined,403);
assert.equal((await call(path,'another-guest')).hotels[0].rooms[0].status,'Held');
await call('public/bookings','another-guest',{...bookingInput,requestKey:'different-key'},409);
assert.equal((await call('public/bookings','guest',bookingInput)).booking.id,booking.id);
await call('properties/'+id+'/hold-confirm','owner',{id:booking.id},201);
assert.equal((await call('public/my-bookings','guest')).bookings[0].status,'Confirmed');
await call('properties/'+id+'/check-in','owner',{id:booking.id},201);
owner=await call('properties/'+id);assert.equal(owner.bookings[0].status,'Checked in');assert.equal(Date.parse(owner.bookings[0].departure_at)-Date.parse(owner.bookings[0].checked_in_at),86400000);
await call('properties/'+id+'/check-out','owner',{id:booking.id},201);
owner=await call('properties/'+id);assert.equal(owner.bookings[0].status,'Checked out');assert.equal(owner.rooms[0].status,'Dirty');assert.equal(owner.bookings[0].paid,0);
assert.equal((await call(path,'guest')).hotels[0].rooms[0].status,'Dirty');
await call('properties/'+id+'/room-status','owner',{id:room.id,status:'Available'},201);
assert.equal((await call(path,'guest')).hotels[0].rooms[0].status,'Available');
const hold=(await call('public/bookings','guest',{...bookingInput,requestKey:'hold-key'},201)).booking;
sql.prepare("UPDATE bookings SET hold_until='2000-01-01T00:00:00.000Z' WHERE id=?").run(hold.id);
assert.equal((await call(path,'guest')).hotels[0].rooms[0].status,'Available');
assert.equal((await call('public/my-bookings','guest')).bookings.find(b=>b.id===hold.id).status,'Expired');
await call('properties/'+id+'/hold-confirm','owner',{id:hold.id},409);
assert.equal((await call('properties/'+id)).bookings.length,2);
console.log('PASS: all migrations, cross-account public booking > PMS > customer history, access isolation, idempotency, double-booking rejection, confirmation, real 24h check-in, early checkout, dirty/ready inventory and expiry.');

// Trial import: real D1 records scoped to owner, preserved legacy references,
// old unpaid holds expire, simulated payment remains isolated, and retry is idempotent.
const old=[
 {id:'ABCDEF01-1111',stay:'Trial Sample A',guest:'Training guest A',guestPhone:'000',room:'Standard',start:today,end:date(1),total:60000,status:'confirmed',paymentStatus:'paid',paymentMethod:'mobile-money',roomNumber:'102',createdAt:new Date().toISOString()},
 {id:'ABCDEF02-2222',stay:'Trial Sample A',guest:'Training guest B',room:'Standard',start:today,end:date(2),total:120000,status:'confirmed',paymentStatus:'unpaid',roomNumber:'102'},
 {id:'ABCDEF03-3333',stay:'Trial Sample B',guest:'Training guest C',room:'Deluxe',start:date(-2),end:date(-1),total:75000,status:'pending',paymentStatus:'unpaid'},
];
const imported=await call('trial/import','owner',{rows:old});
assert.equal(imported.imported,3,JSON.stringify(imported));assert.equal(imported.failed,0);
assert.equal(imported.results[0].room,'102');assert.notEqual(imported.results[1].room,'102');
const retry=await call('trial/import','owner',{rows:old});assert.equal(retry.existing,3);assert.equal(retry.imported,0);
const portfolio=await call('trial/overview','owner');const a=portfolio.properties.find(p=>p.name==='Trial Sample A — Trial');
assert.equal(a.imported_count,2);assert.equal(a.trial_receipts,60000);assert.ok(a.room_count>=5);
assert.equal(portfolio.bookings.find(b=>b.legacy_reference==='ABCDEF03').status,'Expired');
assert.equal((await call('trial/overview','another-guest')).properties.length,0);
assert.equal((await call('properties/'+a.id,'owner')).bookings.length,2);
const trialRecord=portfolio.bookings.find(b=>b.legacy_reference==='ABCDEF01');
await call('properties/'+a.id+'/check-in','owner',{id:trialRecord.id},201);
await call('properties/'+a.id+'/check-out','owner',{id:trialRecord.id},201);
const trialData=await call('properties/'+a.id);
assert.equal(trialData.bookings.find(b=>b.id===trialRecord.id).status,'Checked out');
assert.equal(trialData.rooms.find(r=>r.number==='102').status,'Dirty');
assert.equal((await call('public/my-bookings','owner')).bookings.find(b=>b.id===trialRecord.id).reference,'ABCDEF01');
console.log('PASS: isolated trial import, original references, duplicate prevention, assigned physical rooms, historical expiry, simulated payments, guest history and real trial check-in/out.');

// A trial payment and booking commit together, never for a live property.
const paidRoom=hotel.rooms[1];
const paidInput={...bookingInput,roomId:paidRoom.id,expectedTotal:paidRoom.total,requestKey:'paid-trial-key',paymentMode:'trial',paymentProvider:'M-Pesa'};
const paid=(await call('public/bookings','guest',paidInput,201)).booking;
assert.equal(paid.status,'Confirmed');assert.equal(paid.paid,paid.total);assert.equal(paid.training,1);assert.equal(paid.holdUntil,null);
const paidLedger=sql.prepare('SELECT * FROM payments WHERE booking_id=?').all(paid.id);
assert.equal(paidLedger.length,1);assert.equal(paidLedger[0].amount,paid.total);assert.ok(paidLedger[0].reference.startsWith('TRIAL-WEB-'));assert.equal(paidLedger[0].method,'Mobile money');
assert.equal((await call('public/bookings','guest',paidInput)).booking.id,paid.id);
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE booking_id=?').get(paid.id).n,1);
await call('public/bookings','another-guest',{...paidInput,requestKey:'paid-overlap'},409);
assert.equal((await call('properties/'+id,'owner')).bookings.find(x=>x.id===paid.id).paid,paid.total);
assert.equal((await call('public/my-bookings','guest')).bookings.find(b=>b.id===paid.id).status,'Confirmed');
const invalidRoom=hotel.rooms[2];
await call('public/bookings','guest',{...paidInput,roomId:invalidRoom.id,expectedTotal:invalidRoom.total,requestKey:'invalid-provider',paymentProvider:'unknown'},400);
sql.exec("INSERT INTO properties(id,name,region,approval,trial_ends_at) VALUES('live','Live example','Pwani','approved','2099-01-01T00:00:00.000Z'); INSERT INTO rooms(id,property_id,number,type,rate) VALUES('live-101','live','101','Standard',65000); INSERT INTO public_listings(property_id,published) VALUES('live',1)");
await call('public/bookings','guest',{...paidInput,roomId:'live-101',requestKey:'live-payment',expectedTotal:65000},403);
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM bookings WHERE property_id='live'").get().n,0);
const unpaidLive=(await call('public/bookings','guest',{...paidInput,roomId:'live-101',requestKey:'live-unpaid',expectedTotal:65000,paymentMode:'unpaid'},201)).booking;
assert.equal(unpaidLive.paid,0);assert.equal(unpaidLive.status,'Pending');assert.ok(unpaidLive.holdUntil);
console.log('PASS: trial booking + payment atomically committed, PMS status and ledger, replay safe, no overlap, invalid method rejected, real hotels cannot receive simulated payment.');
