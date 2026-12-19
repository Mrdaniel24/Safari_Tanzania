import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../server/db.mjs';
import {makeServer} from '../server/index.mjs';
import {createAccount} from '../server/auth.mjs';
test('real HTTP sessions, property isolation, platform governance, subscription and trial payment ledger',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'safari-test-')),filename=join(dir,'db.sqlite'),db=openDatabase(filename);
 const password='Only-A-Test-Password-2026';
 const admin=await createAccount(db,'admin@example.test',password,{verified:true,admin:true});
 const {server}=makeServer({db});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 async function call(path,{body,cookie='',expected=200,headers={}}={}){
  const response=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(body===undefined?{}:{'Content-Type':'application/json',origin}),...headers},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
  const data=await response.json();assert.equal(response.status,expected,JSON.stringify(data));return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
 }
 try{
  const html=await fetch(origin+'/');assert.equal(html.status,200);assert.match(await html.text(),/Safari Tanzania/);
  const assets=await fetch(origin+'/assets/safari-intro.mp4',{headers:{range:'bytes=0-9'}});assert.equal(assets.status,206);assert.equal((await assets.arrayBuffer()).byteLength,10);
  await call('/api/workspace',{expected:401,headers:{'oai-authenticated-user-id':admin.id,'oai-authenticated-user-email':admin.email}});
  await call('/api/auth/register',{body:{email:'wrong@example.test',password},headers:{origin:'https://evil.example'},expected:403});
  const owner=await call('/api/auth/register',{body:{email:'owner@example.test',password},expected:201});
  const guest=await call('/api/auth/register',{body:{email:'guest@example.test',password},expected:201});
  const login=await call('/api/auth/login',{body:{email:admin.email,password}});
  await call('/api/platform/overview',{cookie:owner.cookie,expected:403});
  const application=(await call('/api/hotel-applications',{cookie:owner.cookie,body:{name:'Test Real Hotel',region:'Pwani',type:'Hoteli',area:'Kibaha',contact:'Test Owner',phone:'0000000000',email:'owner@example.test',website:'',description:'Integration test property'},expected:201})).data;
  const id=application.id;assert.equal(application.status,'pending');
  await call('/api/properties/'+id,{cookie:guest.cookie,expected:403});
  await call('/api/properties/'+id+'/rooms',{cookie:owner.cookie,body:{number:'101',type:'Standard',rate:100000,capacity:2},expected:201});
  await call('/api/properties/'+id+'/listing',{cookie:owner.cookie,body:{visibility:'publish',district:'Kibaha',neighbourhood:'Test',landmark:'',latitude:'',longitude:''},expected:201});
  const start=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(new Date()),end=new Date(Date.parse(start)+86400000).toISOString().slice(0,10),later=new Date(Date.parse(start)+31*86400000).toISOString().slice(0,10);
  const avail='/api/public/availability?arrival='+start+'&departure='+end+'&time=14:00';
  assert.equal((await call(avail)).data.hotels.length,0);
  await call('/api/platform/approval',{cookie:login.cookie,body:{propertyId:id,approval:'approved'},expected:201});
  const real=(await call(avail)).data.hotels.find(h=>h.id===id);assert.ok(real);
  const input={roomId:real.rooms[0].id,arrival:start,departure:end,time:'14:00',expectedTotal:100000,guests:1,name:'Guest Test',phone:'0000000000',email:'',requestKey:'real-unpaid'};
  const realBooking=(await call('/api/public/bookings',{cookie:guest.cookie,body:input,expected:201})).data.booking;
  assert.equal(realBooking.status,'Pending');assert.equal(realBooking.paid,0);
  const pms=(await call('/api/properties/'+id,{cookie:owner.cookie})).data;assert.equal(pms.bookings[0].id,realBooking.id);
  await call('/api/platform/subscription',{cookie:login.cookie,body:{propertyId:id,amount:50000,reference:'TEST-OFFLINE-001',endsAt:later},expected:201});
  await call('/api/platform/subscription',{cookie:login.cookie,body:{propertyId:id,amount:50000,reference:'TEST-OFFLINE-001',endsAt:later},expected:400});
  await call('/api/platform/commission',{cookie:login.cookie,body:{bps:200},expected:201});
  const trainingId=(await call('/api/training-property',{cookie:owner.cookie,body:{},expected:201})).data.id;
  const training=(await call(avail)).data.hotels.find(h=>h.id===trainingId);assert.ok(training);
  const paid=(await call('/api/public/bookings',{cookie:guest.cookie,body:{...input,roomId:training.rooms[0].id,expectedTotal:training.rooms[0].total,requestKey:'trial-pay',paymentMode:'trial',paymentProvider:'M-Pesa'},expected:201})).data.booking;
  assert.equal(paid.status,'Confirmed');assert.equal(paid.paid,paid.total);
  const overview=(await call('/api/platform/overview',{cookie:login.cookie})).data;
  assert.equal(overview.commissions.length,1);assert.equal(overview.commissions[0].platform_amount,Math.round(paid.total*.02));assert.equal(overview.commissions[0].kind,'trial');assert.equal(overview.receipts.length,1);
  assert.equal(overview.accounts.some(a=>'password_hash' in a),false);
  await call('/api/platform/approval',{cookie:login.cookie,body:{propertyId:id,approval:'suspended'},expected:201});
  assert.equal((await call(avail)).data.hotels.some(h=>h.id===id),false);
  await call('/api/auth/logout',{cookie:guest.cookie,body:{}});
  await call('/api/public/my-bookings',{cookie:guest.cookie,expected:401});
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM local_accounts').get().n,3);
  console.log('PASS: standalone HTTP auth, CSRF, spoofing rejection, application approval, centralized booking, subscription receipt, commission ledger, platform role isolation, logout and static video.');
 }finally{await new Promise(resolve=>server.close(resolve));db.close();const reopened=openDatabase(filename);assert.equal(reopened.sqlite.prepare('SELECT COUNT(*) n FROM bookings').get().n,2);reopened.close();rmSync(dir,{recursive:true,force:true});}
});
