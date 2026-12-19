const roles=['owner','manager','receptionist','housekeeping','cashier'];
const canManage=['owner','manager'];
const canReception=['owner','manager','receptionist'];
const canPay=['owner','manager','receptionist','cashier'];
const canOperate=['owner','manager','cashier'];
const canClean=['owner','manager','housekeeping','receptionist'];
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new HttpError(status,message);};
function string(value,label,max=120,required=true){if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(400,'Invalid '+label);return value.trim();}
function amount(value,label,min=0){if(!Number.isSafeInteger(value)||value<min||value>100000000000)fail(400,'Invalid '+label);return value;}
function date(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)fail(400,'Invalid date');return value;}
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
const all=async(db,sql,...args)=>(await query(db,sql,...args).all()).results;
async function readRequest(request){const body=await request.text();if(body.length>20000)fail(413,'Request too large');try{return JSON.parse(body);}catch{fail(400,'Invalid JSON');}}
function identity(request,env){const id=request.headers.get('oai-authenticated-user-id');const email=request.headers.get('oai-authenticated-user-email');if(!id||!email)fail(401,'Sign in to your Safari Tanzania account.');return {id,email:email.toLowerCase(),emailVerified:!env.LOCAL_AUTH||request.headers.get('x-safari-email-verified')==='1'};}
async function member(db,pid,user,allowed=roles){const m=await query(db,'SELECT role FROM members WHERE property_id=? AND user_id=?',pid,user.id).first();if(!m||!allowed.includes(m.role))fail(403,'You do not have access to this property or operation.');return m.role;}
async function ensureInvites(db,user){
 if(!user.emailVerified)return;
 await db.batch([query(db,'INSERT OR IGNORE INTO members(property_id,user_id,email,role) SELECT property_id,?,?,role FROM invitations WHERE email=?',user.id,user.email,user.email),query(db,'DELETE FROM invitations WHERE email=?',user.email)]);
}
async function findRoom(db,pid,id){const r=await query(db,'SELECT * FROM rooms WHERE property_id=? AND id=?',pid,id).first();if(!r)fail(404,'Room not found');return r;}
async function findBooking(db,pid,id){const b=await query(db,'SELECT * FROM bookings WHERE property_id=? AND id=?',pid,id).first();if(!b)fail(404,'Booking not found');return b;}
function purchaseQuantity(value){
 const rounded=Math.round(Number(value)*1000)/1000;
 if(!Number.isFinite(rounded)||rounded<=0||rounded>1000000||Math.abs(value-rounded)>1e-9)
   fail(400,'Enter a positive quantity with up to three decimal places.');
 return rounded;
}
const now=()=>new Date().toISOString();
function stayTime(d,t='14:00'){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))fail(400,'Choose a valid arrival time.');
 return new Date(d+'T'+t+':00+03:00').toISOString();
}
function stayRange(arrival,departure,time='14:00',max=30) {
 arrival=date(arrival);departure=date(departure);
 const nights=(Date.parse(departure)-Date.parse(arrival))/86400000;
 if(arrival<today()||nights<1||nights>max)fail(400,'Choose a future stay of 1 to '+max+' nights.');
 return {arrival,departure,time,nights,start:stayTime(arrival,time),end:stayTime(departure,time)};
}
function actualStatus(b){return b.hold_state==='expired'?'Expired':b.hold_state==='pending'&&b.status==='Confirmed'?'Pending':b.status;}
async function expireHolds(db) {
 await query(db,"UPDATE bookings SET status='Cancelled',hold_state='expired' WHERE hold_state='pending' AND status='Confirmed' AND hold_until<=?",now()).run();
}
async function quoteRoom(db,room,range){
 const rules=await all(db,'SELECT * FROM room_rates WHERE room_id=? AND property_id=? AND start_date<? AND end_date>? ORDER BY rowid DESC',room.id,room.property_id,range.departure,range.arrival);
 let total=0, closed=false;
 for(let d=Date.parse(range.arrival);d<Date.parse(range.departure);d+=86400000){
   const night=new Date(d).toISOString().slice(0,10),rule=rules.find(r=>r.start_date<=night&&r.end_date>night);
   closed ||= Boolean(rule?.closed); total+=rule?rule.rate:room.rate;
 }
 return {total,closed};
}
const bookingStart=b=>b.arrival_at||stayTime(b.arrival,'00:00');
const bookingEnd=b=>b.departure_at||stayTime(b.departure,'00:00');
function publicRoomStatus(room,bookings,range,closed){
 if(room.status==='Maintenance')return 'Maintenance';
 const overlapping=bookings.filter(b=>b.room_id===room.id&&bookingStart(b)<range.end&&bookingEnd(b)>range.start);
 if(overlapping.some(b=>b.status==='Checked in'))return 'Occupied';
 if(overlapping.some(b=>b.hold_state!=='pending'))return 'Taken';
 if(overlapping.length)return 'Held';
 if(range.arrival===today()&&room.status!=='Available')return room.status;
 if(closed)return 'Unavailable';
 return 'Available';
}
const activeMarketplace="(p.training=1 OR (p.approval='approved' AND MAX(COALESCE(p.trial_ends_at,''),COALESCE(p.subscription_ends_at,''))>strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
async function publicAvailability(url,db){
 const range=stayRange(url.searchParams.get('arrival'),url.searchParams.get('departure'),url.searchParams.get('time')||'14:00');
 await expireHolds(db);
 const hotels=await all(db,`SELECT p.id,p.name,p.region,p.training,p.hold_minutes,l.district,l.neighbourhood,l.landmark,l.latitude,l.longitude FROM properties p JOIN public_listings l ON l.property_id=p.id WHERE l.published=1 AND ${activeMarketplace} ORDER BY p.name`);
 const rooms=await all(db,`SELECT r.* FROM rooms r JOIN public_listings l ON l.property_id=r.property_id JOIN properties p ON p.id=r.property_id WHERE l.published=1 AND ${activeMarketplace} ORDER BY r.number`);
 const bookings=await all(db,`SELECT b.room_id,b.arrival,b.departure,b.arrival_at,b.departure_at,b.status,b.hold_state FROM bookings b JOIN public_listings l ON l.property_id=b.property_id WHERE l.published=1 AND b.status IN ('Confirmed','Checked in')`);
 const rates=await all(db,`SELECT rr.* FROM room_rates rr JOIN public_listings l ON l.property_id=rr.property_id WHERE l.published=1 AND rr.start_date<? AND rr.end_date>? ORDER BY rr.rowid DESC`,range.departure,range.arrival);
 const byHotel=new Map(hotels.map(h=>[h.id,{...h,rooms:[]}]));
 for(const room of rooms){
   let total=0,closed=false;
   const rules=rates.filter(r=>r.room_id===room.id);
   for(let d=Date.parse(range.arrival);d<Date.parse(range.departure);d+=86400000){
     const night=new Date(d).toISOString().slice(0,10),rule=rules.find(r=>r.start_date<=night&&r.end_date>night);
     closed ||= Boolean(rule?.closed);total+=rule?rule.rate:room.rate;
   }
   byHotel.get(room.property_id)?.rooms.push({id:room.id,number:room.number,type:room.type,capacity:room.capacity,total,rate:Math.round(total/range.nights),status:publicRoomStatus(room,bookings,range,closed)});
 }
 return json({hotels:[...byHotel.values()],nights:range.nights,arrival:range.arrival,departure:range.departure,time:range.time,asOf:now()});
}
function publicReceipt(b){return {id:b.id,reference:b.legacy_reference||b.id.slice(0,8).toUpperCase(),hotel:b.hotel,propertyId:b.property_id,room:b.room,arrival:b.arrival,departure:b.departure,arrivalAt:b.arrival_at,departureAt:b.departure_at,holdUntil:b.hold_until,status:actualStatus(b),total:b.total,paid:b.paid??0,training:b.training,checkedInAt:b.checked_in_at,checkedOutAt:b.checked_out_at};}
const ownBookingSql=`SELECT b.*,p.name AS hotel,p.training,r.number AS room,COALESCE((SELECT SUM(amount) FROM payments WHERE booking_id=b.id),0) AS paid FROM bookings b JOIN properties p ON p.id=b.property_id JOIN rooms r ON r.id=b.room_id WHERE b.customer_user_id=?`;
async function publicReserve(request,db,user){
 const b=await readRequest(request),key=string(b.requestKey,'request key',80),roomId=string(b.roomId,'room ID',100),range=stayRange(b.arrival,b.departure,b.time);
 await expireHolds(db);
 const previous=await query(db,ownBookingSql+' AND b.request_key=?',user.id,key).first();
 if(previous)return json({booking:publicReceipt(previous)});
 const room=await query(db,`SELECT r.*,p.hold_minutes,p.name AS hotel,p.training FROM rooms r JOIN properties p ON p.id=r.property_id JOIN public_listings l ON l.property_id=p.id AND l.published=1 WHERE r.id=? AND ${activeMarketplace}`,roomId).first();
 if(!room)fail(404,'This room is not connected to an active hotel listing.');
 const paymentMode=b.paymentMode??'unpaid';
 if(!['unpaid','trial'].includes(paymentMode))fail(400,'Choose booking only or a trial payment.');
 const trialPaid=paymentMode==='trial';
 const providers=['M-Pesa','Airtel Money','Mixx by Yas','HaloPesa','Card'];
 if(trialPaid&&room.training!==1)fail(403,'Online payments are not connected for this hotel. Please book without payment.');
 if(trialPaid&&!providers.includes(b.paymentProvider))fail(400,'Choose a trial payment method.');
 const guests=amount(b.guests,'guests',1);if(guests>room.capacity)fail(400,'The room cannot accommodate this number of guests.');
 const name=string(b.name,'guest name',80),phone=string(b.phone,'phone',40),email=string(b.email??'','email',150,false);
 const quote=await quoteRoom(db,room,range),active=await all(db,"SELECT * FROM bookings WHERE room_id=? AND status IN ('Confirmed','Checked in')",room.id);
 if(publicRoomStatus(room,active,range,quote.closed)!=='Available')fail(409,'Room is no longer available for the selected stay.');
 if(b.expectedTotal!==quote.total)fail(409,'Room rate has changed. Refresh the listing and review the new price.');
 const config=trialPaid?await query(db,'SELECT commission_bps FROM platform_settings WHERE id=1').first():null;
 const bps=config?.commission_bps;
 const commission=bps==null?null:Math.round(quote.total*bps/10000);
 const id=crypto.randomUUID(),guestId=crypto.randomUUID(),holdUntil=new Date(Date.now()+room.hold_minutes*60000).toISOString();
 try{
   await db.batch([
      query(db,'INSERT INTO guests(id,property_id,name,phone,email) VALUES(?,?,?,?,?)',guestId,room.property_id,name,phone,email),
      query(db,`INSERT INTO bookings(id,property_id,room_id,guest_id,arrival,departure,total,source,arrival_at,departure_at,hold_state,hold_until,customer_user_id,request_key,guests_count) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,room.property_id,room.id,guestId,range.arrival,range.departure,quote.total,'Safari website',range.start,range.end,'pending',holdUntil,user.id,key,guests),
      ...(trialPaid?[
        query(db,"UPDATE bookings SET hold_state='confirmed',hold_until=NULL WHERE id=?",id),
        ...(quote.total>0?[query(db,'INSERT INTO payments(id,property_id,booking_id,amount,method,reference) VALUES(?,?,?,?,?,?)',crypto.randomUUID(),room.property_id,id,quote.total,b.paymentProvider==='Card'?'Card':'Mobile money','TRIAL-WEB-'+id.slice(0,8).toUpperCase()+'-'+b.paymentProvider)]:[]),
        ...(commission===null?[]:[query(db,"INSERT INTO marketplace_commissions(booking_id,property_id,gross,commission_bps,platform_amount,hotel_amount,kind) VALUES(?,?,?,?,?,?,'trial')",id,room.property_id,quote.total,bps,commission,quote.total-commission)])
      ]:[])
   ]);
 }catch(error){const existing=await query(db,ownBookingSql+' AND b.request_key=?',user.id,key).first();if(existing)return json({booking:publicReceipt(existing)});throw error;}
 const result=await query(db,ownBookingSql+' AND b.id=?',user.id,id).first();
 return json({booking:publicReceipt(result)},201);
}
async function trainingProperty(db,user){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user.id))),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
 const id='training-'+hash;
 const existing=await query(db,'SELECT id FROM properties WHERE id=?',id).first();
 if(existing){await member(db,id,user,['owner']);return json({id});}
 const rooms=[['101','Standard',65000,2],['102','Standard',65000,2],['201','Deluxe',110000,2],['202','Deluxe',110000,2],['301','Family Suite',180000,4]];
 await db.batch([query(db,'INSERT OR IGNORE INTO properties(id,name,region,training) VALUES(?,?,?,1)',id,'Safari Training Hotel','Dar es Salaam'),query(db,'INSERT OR IGNORE INTO members(property_id,user_id,email,role) VALUES(?,?,?,?)',id,user.id,user.email,'owner'),query(db,'INSERT OR IGNORE INTO public_listings(property_id,published,district,neighbourhood) VALUES(?,1,?,?)',id,'Training workspace','Training inventory'),...rooms.map(([number,type,rate,capacity])=>query(db,'INSERT OR IGNORE INTO rooms(id,property_id,number,type,rate,capacity) VALUES(?,?,?,?,?,?)',id+'-'+number,id,number,type,rate,capacity))]);
 return json({id},201);
}
// Legacy demo records enter only user-owned, explicitly labelled training properties.
const trialRegions={'Meru Canopy Lodge':'Arusha','Bahari City Stay':'Dar es Salaam','Nyota Plains Camp':'Mara','Njuweni Hotel':'Pwani','Nextgen Hotel':'Pwani','Morena Hotel':'Dodoma'};
async function trialHash(value){
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
}
function trialTimestamp(value,fallback){
    const t=typeof value==='string'?Date.parse(value):NaN;
    return Number.isFinite(t)?new Date(t).toISOString():fallback;
}
async function trialImport(request,db,user){
    const payload=await readRequest(request);
    if(!Array.isArray(payload.rows)||payload.rows.length<1||payload.rows.length>50)fail(400,'Choose 1 to 50 legacy bookings.');
    const results=[];
    for(const raw of payload.rows){
        try{
            const oldId=string(raw.id,'legacy booking ID',120),reference=oldId.slice(0,8).toUpperCase();
            const requestKey='trial-'+await trialHash(oldId);
            const existing=await query(db,'SELECT id,property_id,legacy_reference FROM bookings WHERE customer_user_id=? AND request_key=?',user.id,requestKey).first();
            if(existing){results.push({reference,propertyId:existing.property_id,id:existing.id,result:'already imported'});continue;}
            const name=string(raw.stay,'hotel name',100),region=trialRegions[name]||string(raw.region||'Training region','region',80);
            const pid='trial-'+await trialHash(user.id+'|'+name.toLowerCase());
            const arrival=date(raw.start),departure=date(raw.end);
            const nights=(Date.parse(departure)-Date.parse(arrival))/86400000;
            if(nights<1||nights>365)fail(400,'Invalid stay duration.');
            const total=amount(Number(raw.total),'trial total');
            const guests=Number(raw.guests||1);if(!Number.isInteger(guests)||guests<1||guests>20)fail(400,'Invalid guest number.');
            const legacyStatus=string(raw.status||'confirmed','legacy status',30).toLowerCase();
            const legacyPayment=string(raw.paymentStatus||'unpaid','legacy payment status',30).toLowerCase();
            const time=/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.arrivalTime||'')?raw.arrivalTime:'14:00';
            const rangeStart=stayTime(arrival,time),rangeEnd=stayTime(departure,time);
            const holdUntil=trialTimestamp(raw.expiresAt,null);
            const pending=legacyStatus==='pending'&&holdUntil&&holdUntil>now()&&departure>today();
            const expired=legacyStatus==='expired'||(legacyStatus==='pending'&&!pending);
            const status=expired||legacyStatus==='cancelled'?'Cancelled':legacyStatus==='checked-in'?'Checked in':legacyStatus==='checked-out'?'Checked out':'Confirmed';
            const holdState=expired?'expired':status==='Cancelled'?'cancelled':pending?'pending':'confirmed';
            const originalNumber=String(raw.roomNumber||'').trim().slice(0,20);
            const created=trialTimestamp(raw.createdAt,rangeStart).replace('T',' ').slice(0,19);
            const roomType=string(raw.room||'Standard','room type',100);
            const guestName=string(raw.guest||'Trial guest','guest name',80),phone=string(raw.guestPhone||'','phone',40,false),email=string(raw.guestEmail||'','email',150,false);
            const property=await query(db,'SELECT training FROM properties WHERE id=?',pid).first();
            if(property){if(property.training!==1)fail(403,'Not a training property');await member(db,pid,user,['owner']);}
            else await db.batch([
                query(db,'INSERT OR IGNORE INTO properties(id,name,region,training) VALUES(?,?,?,1)',pid,name+' — Trial',region),
                query(db,'INSERT OR IGNORE INTO members(property_id,user_id,email,role) VALUES(?,?,?,?)',pid,user.id,user.email,'owner'),
                query(db,'INSERT OR IGNORE INTO public_listings(property_id,published,district,neighbourhood) VALUES(?,1,?,?)',pid,'Trial workspace','Simulated inventory'),
            ]);
            const allocated=await all(db,'SELECT number FROM rooms WHERE property_id=?',pid),used=new Set(allocated.map(r=>r.number));
            let number=originalNumber&&!used.has(originalNumber)?originalNumber:'101';
            while(used.has(number))number=String(Number(number)+1);
            const rid=pid+'-room-'+await trialHash(oldId),bid=crypto.randomUUID(),gid=crypto.randomUUID(),rate=Math.round(total/nights);
            const roomStatus=status==='Checked in'?'Occupied':'Available';
            const checkedIn=status==='Checked in'||status==='Checked out'?trialTimestamp(raw.checkedInAt,rangeStart):null;
            const checkedOut=status==='Checked out'?trialTimestamp(raw.checkedOutAt,rangeEnd):null;
            const end=checkedIn?trialTimestamp(raw.expectedCheckoutAt,rangeEnd):rangeEnd;
            const statements=[
                query(db,'INSERT INTO rooms(id,property_id,number,type,rate,status,capacity) VALUES(?,?,?,?,?,?,?)',rid,pid,number,roomType,rate,roomStatus,Math.max(2,guests)),
                query(db,'INSERT INTO guests(id,property_id,name,phone,email) VALUES(?,?,?,?,?)',gid,pid,guestName,phone,email),
                query(db,`INSERT INTO bookings(id,property_id,room_id,guest_id,arrival,departure,status,total,source,created_at,arrival_at,departure_at,checked_in_at,checked_out_at,hold_state,hold_until,customer_user_id,request_key,guests_count,legacy_reference,legacy_status,legacy_payment_status,legacy_room_number)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,bid,pid,rid,gid,arrival,departure,status,total,'Legacy trial',created,checkedIn||rangeStart,end,checkedIn,checkedOut,holdState,holdUntil,user.id,requestKey,guests,reference,legacyStatus,legacyPayment,originalNumber),
            ];
            // Legacy "paid" is explicitly simulated, never credited to a real property's accounting.
            if(legacyPayment==='paid'&&total>0&&holdState==='confirmed'&&status!=='Cancelled'){
                const method=raw.paymentMethod==='card'?'Card':raw.paymentMethod==='mobile-money'?'Mobile money':'Cash';
                const paidAt=trialTimestamp(raw.paymentDate||raw.createdAt,rangeStart).replace('T',' ').slice(0,19);
                statements.push(query(db,'INSERT INTO payments(id,property_id,booking_id,amount,method,reference,created_at) VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),pid,bid,total,method,'TRIAL-'+reference,paidAt));
            }
            await db.batch(statements);
            results.push({reference,propertyId:pid,id:bid,room:number,result:'imported'});
        }catch(e){
            results.push({reference:String(raw?.id||'').slice(0,8).toUpperCase(),result:'failed',error:e instanceof HttpError?e.message:'Import was not saved. Retry this record.'});
        }
    }
    // Add unused test rooms to each property after allocation. Never modify saved records.
    for(const pid of new Set(results.filter(r=>r.propertyId).map(r=>r.propertyId))){
        const property=await query(db,'SELECT training FROM properties WHERE id=?',pid).first();
        if(property?.training!==1)continue;
        await member(db,pid,user,['owner']);
        const rooms=await all(db,'SELECT number,rate FROM rooms WHERE property_id=?',pid);
        const rate=rooms.length?Math.max(1,Math.round(rooms.reduce((n,r)=>n+r.rate,0)/rooms.length)):65000;
        for(const [number,type,mult,capacity] of [['101','Standard',1,2],['102','Standard',1,2],['201','Deluxe',1.5,2],['202','Deluxe',1.5,2],['301','Suite',2,4]]){
            await query(db,'INSERT OR IGNORE INTO rooms(id,property_id,number,type,rate,capacity) VALUES(?,?,?,?,?,?)',pid+'-stock-'+number,pid,number,type,Math.round(rate*mult),capacity).run();
        }
    }
    return json({imported:results.filter(r=>r.result==='imported').length,existing:results.filter(r=>r.result==='already imported').length,failed:results.filter(r=>r.result==='failed').length,results});
}
async function trialOverview(db,user){
    await expireHolds(db);
    const properties=await all(db,`SELECT p.id,p.name,p.region,
      (SELECT COUNT(*) FROM rooms r WHERE r.property_id=p.id) AS room_count,
      (SELECT COUNT(*) FROM rooms r WHERE r.property_id=p.id AND r.status='Available') AS ready_count,
      (SELECT COUNT(*) FROM bookings b WHERE b.property_id=p.id) AS booking_count,
      (SELECT COUNT(*) FROM bookings b WHERE b.property_id=p.id AND b.legacy_reference IS NOT NULL) AS imported_count,
      (SELECT COUNT(*) FROM bookings b WHERE b.property_id=p.id AND b.hold_state='pending' AND b.status='Confirmed') AS pending_count,
      (SELECT COALESCE(SUM(x.amount),0) FROM payments x WHERE x.property_id=p.id) AS trial_receipts
      FROM properties p JOIN members m ON m.property_id=p.id WHERE p.training=1 AND m.user_id=? AND m.role IN ('owner','manager','receptionist') ORDER BY p.name`,user.id);
    const bookings=await all(db,`SELECT b.id,b.legacy_reference,b.legacy_status,b.legacy_payment_status,b.legacy_room_number,b.arrival,b.departure,b.hold_state,b.status,b.total,b.source,p.id AS property_id,p.name AS hotel,r.number AS room,g.name AS guest,
    COALESCE((SELECT SUM(x.amount) FROM payments x WHERE x.booking_id=b.id),0) AS paid
    FROM bookings b JOIN properties p ON p.id=b.property_id JOIN members m ON m.property_id=p.id JOIN rooms r ON r.id=b.room_id JOIN guests g ON g.id=b.guest_id
    WHERE p.training=1 AND m.user_id=? AND m.role IN ('owner','manager','receptionist') ORDER BY b.arrival DESC,b.created_at DESC`,user.id);
    return json({properties,bookings:bookings.map(b=>({...b,status:actualStatus(b)}))});
}
async function isPlatformAdmin(db,user){return Boolean(await query(db,'SELECT user_id FROM platform_admins WHERE user_id=?',user.id).first());}
async function application(request,db,user){
 const b=await readRequest(request);
 const name=string(b.name,'hotel name',100),region=string(b.region,'region',80),type=string(b.type,'property type',60),area=string(b.area,'area',80);
 const contact=string(b.contact,'contact',100),phone=string(b.phone,'phone',40),email=string(b.email,'business email',150),website=string(b.website??'','website',250,false),description=string(b.description,'description',500);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Enter a valid business email.');
 if(website&&!/^https?:\/\//i.test(website))fail(400,'Invalid website.');
 const id=crypto.randomUUID(),trialEnd=new Date(Date.now()+15*86400000).toISOString();
 await db.batch([
  query(db,'INSERT INTO properties(id,name,region,trial_ends_at) VALUES(?,?,?,?)',id,name,region,trialEnd),
  query(db,'INSERT INTO members(property_id,user_id,email,role) VALUES(?,?,?,?)',id,user.id,user.email,'owner'),
  query(db,'INSERT INTO public_listings(property_id,published,neighbourhood) VALUES(?,0,?)',id,area),
  query(db,'INSERT INTO hotel_applications(id,owner_user_id,property_id,type,area,contact,phone,email,website,description) VALUES(?,?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),user.id,id,type,area,contact,phone,email,website,description)
 ]);
 return json({id,status:'pending',trialEnd},201);
}
async function adminRoute(request,url,db,user,env){
 if(!await isPlatformAdmin(db,user))fail(403,'Platform administrator access required.');
 const path=url.pathname;
 if(path==='/api/platform/overview'&&request.method==='GET'){
  await expireHolds(db);
  const settings=await query(db,'SELECT commission_bps FROM platform_settings WHERE id=1').first();
  const properties=await all(db,`SELECT p.*,l.published,
    (SELECT COUNT(*) FROM rooms WHERE property_id=p.id) rooms,
    (SELECT COUNT(*) FROM bookings WHERE property_id=p.id) bookings,
    (SELECT COUNT(*) FROM bookings WHERE property_id=p.id AND status='Confirmed' AND hold_state='pending') pending,
    (SELECT COALESCE(SUM(amount),0) FROM payments WHERE property_id=p.id) receipts,
    (SELECT COALESCE(SUM(platform_amount),0) FROM marketplace_commissions WHERE property_id=p.id) simulated_commission,
    a.contact,a.phone,a.email,a.type,a.description,a.area
    FROM properties p LEFT JOIN public_listings l ON l.property_id=p.id LEFT JOIN hotel_applications a ON a.property_id=p.id ORDER BY p.name`);
  const bookings=await all(db,`SELECT b.id,b.legacy_reference,p.name hotel,p.training,b.source,b.hold_state,b.status,b.arrival,b.departure,b.total,r.number room,
    (SELECT COALESCE(SUM(amount),0) FROM payments WHERE booking_id=b.id) paid FROM bookings b JOIN properties p ON p.id=b.property_id JOIN rooms r ON r.id=b.room_id ORDER BY b.created_at DESC LIMIT 200`);
  const receipts=await all(db,'SELECT s.*,p.name hotel FROM subscription_receipts s JOIN properties p ON p.id=s.property_id ORDER BY s.created_at DESC LIMIT 200');
  const commissions=await all(db,'SELECT c.*,p.name hotel FROM marketplace_commissions c JOIN properties p ON p.id=c.property_id ORDER BY c.created_at DESC LIMIT 200');
  const audit=await all(db,'SELECT * FROM platform_audit ORDER BY created_at DESC LIMIT 100');
  const accounts=env.LOCAL_AUTH?await all(db,'SELECT id,email,email_verified,created_at FROM local_accounts ORDER BY email'): [];
  return json({settings,properties,bookings:bookings.map(b=>({...b,status:actualStatus(b)})),receipts,commissions,audit,accounts});
 }
 if(request.method!=='POST')fail(405,'Method not allowed');
 const b=await readRequest(request),audit=(action,pid,detail)=>query(db,'INSERT INTO platform_audit(id,actor,action,property_id,detail) VALUES(?,?,?,?,?)',crypto.randomUUID(),user.id,action,pid,detail);
 if(path==='/api/platform/commission'){
  const bps=amount(b.bps,'commission basis points');if(bps>10000)fail(400,'Commission must be between 0 and 100%.');
  await db.batch([query(db,'UPDATE platform_settings SET commission_bps=? WHERE id=1',bps),audit('commission-rate',null,String(bps))]);
 }else if(path==='/api/platform/approval'){
  const pid=string(b.propertyId,'property ID',100),property=await query(db,'SELECT * FROM properties WHERE id=?',pid).first();
  if(!property||property.training)fail(400,'Choose a non-training property.');
  if(!['approved','suspended','pending'].includes(b.approval))fail(400,'Invalid approval.');
  await db.batch([query(db,'UPDATE properties SET approval=? WHERE id=?',b.approval,pid),audit('property-approval',pid,b.approval)]);
 }else if(path==='/api/platform/subscription'){
  const pid=string(b.propertyId,'property ID',100),property=await query(db,'SELECT * FROM properties WHERE id=?',pid).first(),ends=date(b.endsAt);
  if(!property||property.training||ends<=today())fail(400,'Choose a real property and a future expiry date.');
  const amountPaid=amount(b.amount,'subscription amount'),reference=string(b.reference,'verified offline reference',100),endsAt=stayTime(ends,'23:59');
  if(property.subscription_ends_at&&endsAt<=property.subscription_ends_at)fail(400,'New expiry must be later than the current subscription.');
  await db.batch([query(db,'INSERT INTO subscription_receipts(id,property_id,amount,reference,ends_at,recorded_by) VALUES(?,?,?,?,?,?)',crypto.randomUUID(),pid,amountPaid,reference,endsAt,user.id),query(db,'UPDATE properties SET subscription_ends_at=? WHERE id=?',endsAt,pid),audit('subscription-recorded',pid,reference)]);
 }else if(path==='/api/platform/verify-account'&&env.LOCAL_AUTH){
  const account=await query(db,'SELECT id,email FROM local_accounts WHERE id=?',string(b.accountId,'account ID',100)).first();
  if(!account)fail(404,'Account not found.');
  if(b.confirmed!==true)fail(400,'Confirm that email ownership was checked outside the system.');
  await db.batch([query(db,'UPDATE local_accounts SET email_verified=1 WHERE id=?',account.id),audit('email-manually-verified',null,account.id)]);
 }else fail(404,'Unknown platform operation.');
 return json({ok:true},201);
}
export async function api(request,env){
  try {
    const db=env.DB;
    if(!db)fail(503,'Database is not available.');
    const url=new URL(request.url);
    if(request.method==='GET'&&url.pathname==='/api/public/availability')return await publicAvailability(url,db);
    const user=identity(request,env);
    if(request.method==='POST' && request.headers.get('origin')!==url.origin)fail(403,'Same-origin request required.');
    if(url.pathname.startsWith('/api/platform/'))return await adminRoute(request,url,db,user,env);
    if(url.pathname==='/api/hotel-applications'&&request.method==='POST')return await application(request,db,user);
    if(url.pathname==='/api/public/bookings'&&request.method==='POST')return await publicReserve(request,db,user);
    if(url.pathname==='/api/public/my-bookings'&&request.method==='GET'){await expireHolds(db);return json({bookings:(await all(db,ownBookingSql+' ORDER BY b.created_at DESC',user.id)).map(publicReceipt)});}
    if(url.pathname==='/api/trial/import'&&request.method==='POST')return await trialImport(request,db,user);
    if(url.pathname==='/api/trial/overview'&&request.method==='GET')return await trialOverview(db,user);
    if(url.pathname==='/api/training-property'&&request.method==='POST')return await trainingProperty(db,user);
    await ensureInvites(db,user);
    if(url.pathname==='/api/workspace'&&request.method==='GET'){
      return json({user,platformAdmin:await isPlatformAdmin(db,user),properties:await all(db,'SELECT p.*,m.role FROM properties p JOIN members m ON p.id=m.property_id WHERE m.user_id=? ORDER BY p.name',user.id)});
    }
    if(url.pathname==='/api/properties'&&request.method==='POST'){
      const b=await readRequest(request),id=crypto.randomUUID(),name=string(b.name,'hotel name'),region=string(b.region,'region',80);
      await db.batch([query(db,'INSERT INTO properties(id,name,region,trial_ends_at) VALUES(?,?,?,?)',id,name,region,new Date(Date.now()+15*86400000).toISOString()),query(db,'INSERT INTO members(property_id,user_id,email,role) VALUES(?,?,?,?)',id,user.id,user.email,'owner')]);
      return json({id},201);
    }
    const match=url.pathname.match(/^\/api\/properties\/([^/]+)(?:\/([^/]+))?$/);
    if(!match)fail(404,'Unknown endpoint');
    const [,pid,action]=match;
    const role=await member(db,pid,user);
    if(!action&&request.method==='GET'){
      await expireHolds(db);
      const property=await query(db,'SELECT * FROM properties WHERE id=?',pid).first();
      const rooms=await all(db,'SELECT * FROM rooms WHERE property_id=? ORDER BY number',pid);
      const permitted=canReception.includes(role)||role==='cashier';
      const guests=permitted?await all(db,'SELECT * FROM guests WHERE property_id=? ORDER BY name',pid):[];
      const bookings=permitted?await all(db,'SELECT b.*,g.name AS guest,g.phone AS guest_phone,r.number AS room,COALESCE((SELECT SUM(amount) FROM payments WHERE booking_id=b.id),0) AS paid FROM bookings b JOIN guests g ON g.id=b.guest_id JOIN rooms r ON r.id=b.room_id WHERE b.property_id=? ORDER BY b.arrival DESC',pid):[];
      const payments=permitted?await all(db,'SELECT * FROM payments WHERE property_id=? ORDER BY created_at DESC',pid):[];
      const staff=role==='owner'?await all(db,'SELECT email,role FROM members WHERE property_id=?',pid):[];
      const invites=role==='owner'?await all(db,'SELECT email,role FROM invitations WHERE property_id=?',pid):[];
      const menu=canOperate.includes(role)?await all(db,'SELECT * FROM menu_items WHERE property_id=? ORDER BY category,name',pid):[];
      const orders=permitted?await all(db,'SELECT * FROM service_orders WHERE property_id=? ORDER BY created_at DESC',pid):[];
      const expenses=canOperate.includes(role)?await all(db,'SELECT * FROM expenses WHERE property_id=? ORDER BY expense_date DESC',pid):[];
      const tasks=canClean.includes(role)?await all(db,'SELECT * FROM housekeeping_tasks WHERE property_id=?',pid):[];
      const rates=canReception.includes(role)?await all(db,'SELECT * FROM room_rates WHERE property_id=? ORDER BY rowid DESC',pid):[];
      const stock=canOperate.includes(role)?await all(db,'SELECT i.*, COALESCE((SELECT SUM(quantity) FROM stock_movements WHERE item_id=i.id),0) AS balance FROM stock_items i WHERE i.property_id=? ORDER BY i.name',pid):[];
      const suppliers=canOperate.includes(role)?await all(db,'SELECT * FROM suppliers WHERE property_id=? ORDER BY name',pid):[];
      const movements=canOperate.includes(role)?await all(db,'SELECT * FROM stock_movements WHERE property_id=? ORDER BY created_at DESC',pid):[];
      const links=canOperate.includes(role)?await all(db,'SELECT * FROM menu_stock_links WHERE property_id=?',pid):[];
      const audits=canOperate.includes(role)?await all(db,'SELECT * FROM night_audits WHERE property_id=? ORDER BY business_date DESC',pid):[];
      const purchases=canOperate.includes(role)?await all(db,`SELECT p.*, ROUND(COALESCE((SELECT SUM(quantity) FROM purchase_receipts WHERE order_id=p.id),0),3) AS received
        FROM purchase_orders p WHERE p.property_id=? ORDER BY p.created_at DESC`,pid):[];
      const receipts=canOperate.includes(role)?await all(db,`SELECT r.* FROM purchase_receipts r
        JOIN purchase_orders p ON p.id=r.order_id WHERE p.property_id=? ORDER BY r.created_at DESC`,pid):[];
      const listing=canManage.includes(role)?await query(db,'SELECT * FROM public_listings WHERE property_id=?',pid).first():null;
      return json({listing,purchases,receipts,property,role,rooms,guests,bookings:bookings.map(b=>({...b,status:actualStatus(b)})),payments,staff,invites,menu,orders,expenses,tasks,rates,stock,suppliers,movements,links,audits});
    }
    if(request.method!=='POST')fail(405,'Method not allowed');
    const b=await readRequest(request),id=crypto.randomUUID();
    await expireHolds(db);
    if(['rooms','bookings','rate','rate-delete','menu','stock-item','purchase-create','invite'].includes(action)){
      const property=await query(db,'SELECT training,trial_ends_at,subscription_ends_at FROM properties WHERE id=?',pid).first();
      if(!property.training&&Math.max(...[property.trial_ends_at,property.subscription_ends_at].filter(Boolean).map(t=>Date.parse(t)))<=Date.now())fail(403,'Hotel trial/subscription has expired. Renew access to create new records. Existing guests can still be served.');
    }
    if(action==='rooms'){
      await member(db,pid,user,canManage);
      await query(db,'INSERT INTO rooms(id,property_id,number,type,rate,capacity) VALUES(?,?,?,?,?,?)',id,pid,string(b.number,'room number',20),string(b.type,'room type',60),amount(b.rate,'nightly rate'),Math.min(20,amount(b.capacity??2,'capacity',1))).run();
    }else if(action==='room-status'){
      await member(db,pid,user,canClean);const room=await findRoom(db,pid,b.id);
      if(room.status==='Occupied'||!['Available','Dirty','Cleaning','Maintenance'].includes(b.status))fail(409,'Occupied rooms must be checked out first.');
      await query(db,"UPDATE rooms SET status=? WHERE id=? AND property_id=? AND status<>'Occupied'",b.status,room.id,pid).run();
    }else if(action==='guests'){
      await member(db,pid,user,canReception);
      await query(db,'INSERT INTO guests(id,property_id,name,phone,email) VALUES(?,?,?,?,?)',id,pid,string(b.name,'guest name'),string(b.phone??'','phone',50,false),string(b.email??'','email',150,false)).run();
    }else if(action==='bookings'){
      await member(db,pid,user,canReception);const room=await findRoom(db,pid,b.roomId);
      if(room.status==='Maintenance')fail(409,'This room is under maintenance.');
      const guest=await query(db,'SELECT id FROM guests WHERE property_id=? AND id=?',pid,b.guestId).first();if(!guest)fail(404,'Guest not found');
      const arrival=date(b.arrival),departure=date(b.departure);
      if(arrival<today()||arrival>=departure)fail(400,'Choose valid future stay dates.');
      if(!['Reception','Walk-in','Phone','Hotel website'].includes(b.source))fail(400,'Invalid booking source');
      const nights=(Date.parse(departure)-Date.parse(arrival))/86400000;
      if(nights>365)fail(400,'Maximum stay is 365 nights.');
      const rules=await all(db,'SELECT * FROM room_rates WHERE room_id=? AND property_id=? AND start_date<? AND end_date>? ORDER BY rowid DESC',room.id,pid,departure,arrival);
      let total=0;
      for(let d=Date.parse(arrival);d<Date.parse(departure);d+=86400000){
        const night=new Date(d).toISOString().slice(0,10), rule=rules.find(r=>r.start_date<=night&&r.end_date>night);
        if(rule?.closed)fail(409,'Room is closed for sale on '+night+'.');
        total+=rule?rule.rate:room.rate;
      }
      const range=stayRange(arrival,departure,b.time||'14:00',365);
      await query(db,'INSERT INTO bookings(id,property_id,room_id,guest_id,arrival,departure,total,source,arrival_at,departure_at) VALUES(?,?,?,?,?,?,?,?,?,?)',id,pid,room.id,guest.id,arrival,departure,total,b.source,range.start,range.end).run();
    }else if(action==='payments'){
      await member(db,pid,user,canPay);const booking=await findBooking(db,pid,b.bookingId);
      if(booking.status==='Cancelled'||booking.hold_state==='pending')fail(409,'Confirm the hold before recording a payment.');
      if(!['Cash','Mobile money','Card','Bank transfer'].includes(b.method))fail(400,'Invalid payment method');
      await query(db,'INSERT INTO payments(id,property_id,booking_id,amount,method,reference) VALUES(?,?,?,?,?,?)',id,pid,booking.id,amount(b.amount,'payment',1),b.method,string(b.reference,'reference',80)).run();
    }else if(action==='hold-confirm'){
      await member(db,pid,user,canReception);
      const result=await query(db,"UPDATE bookings SET hold_state='confirmed' WHERE property_id=? AND id=? AND status='Confirmed' AND hold_state='pending' AND hold_until>?",pid,b.id,now()).run();
      if(!result.meta.changes)fail(409,'Hold expired or already processed.');
    }else if(action==='booking-cancel'){
      await member(db,pid,user,canReception);
      const result=await query(db,"UPDATE bookings SET status='Cancelled',hold_state='cancelled' WHERE property_id=? AND id=? AND status='Confirmed' AND NOT EXISTS(SELECT 1 FROM payments WHERE booking_id=?)",pid,b.id,b.id).run();
      if(!result.meta.changes)fail(409,'Only unpaid reservations before check-in can be cancelled.');
    }else if(action==='hold-policy'){
      await member(db,pid,user,canManage);
      const minutes=amount(b.minutes,'hold minutes',15);if(minutes>1440)fail(400,'Maximum hold is 1440 minutes.');
      await query(db,'UPDATE properties SET hold_minutes=? WHERE id=?',minutes,pid).run();
    }else if(action==='check-in'){
      await member(db,pid,user,canReception);const booking=await findBooking(db,pid,b.id),room=await findRoom(db,pid,booking.room_id);
      if(booking.status!=='Confirmed'||booking.hold_state==='pending'||room.status!=='Available'||booking.arrival>today()||booking.departure<today())fail(409,'Booking cannot check in now.');
      const at=now(),nights=(Date.parse(booking.departure)-Date.parse(booking.arrival))/86400000,end=new Date(Date.parse(at)+nights*86400000).toISOString();
      const result=await query(db,"UPDATE bookings SET status='Checked in',checked_in_at=?,arrival_at=?,departure_at=? WHERE id=? AND property_id=? AND status='Confirmed' AND hold_state<>'pending'",at,at,end,booking.id,pid).run();
      if(!result.meta.changes)fail(409,'Room unavailable');
    }else if(action==='check-out'){
      await member(db,pid,user,canReception);const booking=await findBooking(db,pid,b.id);
      if(booking.status!=='Checked in')fail(409,'Guest is not checked in.');
      const result=await query(db,"UPDATE bookings SET status='Checked out',checked_out_at=? WHERE id=? AND property_id=? AND status='Checked in'",now(),booking.id,pid).run();
      if(!result.meta.changes)fail(409,'Guest already checked out.');
    }else if(action==='menu'){
      await member(db,pid,user,canManage);
      await query(db,'INSERT INTO menu_items(id,property_id,name,category,price) VALUES(?,?,?,?,?)',id,pid,string(b.name,'menu name'),string(b.category,'category',60),amount(b.price,'price',1)).run();
    }else if(action==='order'){
      await member(db,pid,user,canOperate);
      const menu=await query(db,'SELECT * FROM menu_items WHERE property_id=? AND id=? AND active=1',pid,b.menuId).first();if(!menu)fail(404,'Menu item unavailable.');
      const qty=amount(b.quantity,'quantity',1);if(qty>100)fail(400,'Maximum quantity is 100.');
      const outlet=string(b.outlet,'outlet',30);if(!['Restaurant','Bar','Room service'].includes(outlet))fail(400,'Invalid outlet.');
      let bookingId=null;
      if(outlet==='Room service'){const booking=await findBooking(db,pid,b.bookingId);if(booking.status!=='Checked in')fail(409,'Room service requires an active stay.');bookingId=booking.id;}
      await query(db,'INSERT INTO service_orders(id,property_id,menu_id,booking_id,item_name,quantity,unit_price,total,outlet) VALUES(?,?,?,?,?,?,?,?,?)',id,pid,menu.id,bookingId,menu.name,qty,menu.price,qty*menu.price,outlet).run();
    }else if(action==='order-pay'){
      await member(db,pid,user,canPay);
      if(!['Cash','Mobile money','Card','Bank transfer'].includes(b.method))fail(400,'Invalid payment method.');
      const result=await query(db,"UPDATE service_orders SET status='Paid',payment_method=?,payment_reference=?,paid_at=CURRENT_TIMESTAMP WHERE property_id=? AND id=? AND status='Open'",b.method,string(b.reference,'reference',80),pid,b.id).run();
      if(!result.meta.changes)fail(409,'Order already paid or unavailable.');
    }else if(action==='expenses'){
      await member(db,pid,user,canOperate);
      if(!['Cash','Mobile money','Card','Bank transfer'].includes(b.method))fail(400,'Invalid payment method.');
      const expenseDate=date(b.date);if(expenseDate>today())fail(400,'Expense date cannot be in the future.');
      await query(db,'INSERT INTO expenses(id,property_id,expense_date,category,description,amount,method,reference) VALUES(?,?,?,?,?,?,?,?)',id,pid,expenseDate,string(b.category,'category',60),string(b.description,'description',250),amount(b.amount,'amount',1),b.method,string(b.reference??'','reference',80,false)).run();
    }else if(action==='task'){
      await member(db,pid,user,canClean);await findRoom(db,pid,b.roomId);
      await query(db,'INSERT INTO housekeeping_tasks(room_id,property_id,assigned_to,note) VALUES(?,?,?,?) ON CONFLICT(room_id) DO UPDATE SET assigned_to=excluded.assigned_to,note=excluded.note,updated_at=CURRENT_TIMESTAMP',b.roomId,pid,string(b.assignedTo??'','assignee',100,false),string(b.note??'','task note',250,false)).run();
    }else if(action==='rate'){
      await member(db,pid,user,canManage);await findRoom(db,pid,b.roomId);
      const start=date(b.start),end=date(b.end);
      if(start>=end)fail(400,'Rate end date must be later than start.');
      if(!['open','closed'].includes(b.availability))fail(400,'Invalid availability.');
      await query(db,'INSERT INTO room_rates(id,property_id,room_id,start_date,end_date,rate,closed) VALUES(?,?,?,?,?,?,?)',id,pid,b.roomId,start,end,amount(b.rate,'rate'),b.availability==='closed'?1:0).run();
    }else if(action==='rate-delete'){
      await member(db,pid,user,canManage);await query(db,'DELETE FROM room_rates WHERE id=? AND property_id=?',b.id,pid).run();
    }else if(action==='supplier'){
      await member(db,pid,user,canManage);
      await query(db,'INSERT INTO suppliers(id,property_id,name,phone,email) VALUES(?,?,?,?,?)',id,pid,string(b.name,'supplier name'),string(b.phone??'','phone',50,false),string(b.email??'','email',150,false)).run();
    }else if(action==='stock-item'){
      await member(db,pid,user,canManage);const reorder=Number(b.reorder);
      if(!Number.isFinite(reorder)||reorder<0||reorder>1000000)fail(400,'Invalid reorder level.');
      await query(db,'INSERT INTO stock_items(id,property_id,sku,name,department,unit,reorder_level) VALUES(?,?,?,?,?,?,?)',id,pid,string(b.sku,'SKU',40),string(b.name,'item name'),string(b.department,'department',60),string(b.unit,'unit',30),reorder).run();
    }else if(action==='stock-move'){
      await member(db,pid,user,canOperate);
      const item=await query(db,'SELECT id FROM stock_items WHERE id=? AND property_id=?',b.itemId,pid).first();if(!item)fail(404,'Stock item not found.');
      const qty=Number(b.quantity);if(!Number.isFinite(qty)||qty<=0||qty>1000000||!['in','out'].includes(b.direction))fail(400,'Invalid movement quantity.');
      let supplier=null;if(b.supplierId){const match=await query(db,'SELECT id FROM suppliers WHERE id=? AND property_id=?',b.supplierId,pid).first();if(!match)fail(404,'Supplier not found.');supplier=match.id;}
      await query(db,'INSERT INTO stock_movements(id,property_id,item_id,supplier_id,quantity,unit_cost,reason,reference) VALUES(?,?,?,?,?,?,?,?)',id,pid,item.id,supplier,b.direction==='in'?qty:-qty,amount(b.unitCost??0,'unit cost'),string(b.reason,'reason',150),string(b.reference??'','reference',80,false)).run();
    }else if(action==='listing'){
      await member(db,pid,user,canManage);
      const lat=b.latitude===''?null:Number(b.latitude),lon=b.longitude===''?null:Number(b.longitude);
      if((lat===null)!==(lon===null)||(lat!==null&&(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)))fail(400,'Enter both valid coordinates or leave both blank.');
      if(!['publish','hide'].includes(b.visibility))fail(400,'Choose a visibility.');
      await query(db,`INSERT INTO public_listings(property_id,published,district,neighbourhood,landmark,latitude,longitude)
       VALUES(?,?,?,?,?,?,?) ON CONFLICT(property_id) DO UPDATE SET published=excluded.published,district=excluded.district,
       neighbourhood=excluded.neighbourhood,landmark=excluded.landmark,latitude=excluded.latitude,longitude=excluded.longitude`,
       pid,b.visibility==='publish'?1:0,string(b.district??'','district',80,false),string(b.neighbourhood??'','neighbourhood',80,false),string(b.landmark??'','landmark',80,false),lat,lon).run();
    }else if(action==='purchase-create'){
      await member(db,pid,user,canManage);
      const supplier=await query(db,'SELECT id FROM suppliers WHERE id=? AND property_id=?',b.supplierId,pid).first();
      const item=await query(db,'SELECT id FROM stock_items WHERE id=? AND property_id=?',b.itemId,pid).first();
      if(!supplier||!item)fail(404,'Choose a supplier and item belonging to this property.');
      await query(db,`INSERT INTO purchase_orders(id,property_id,supplier_id,item_id,quantity,unit_cost,note)
        VALUES(?,?,?,?,?,?,?)`,id,pid,supplier.id,item.id,purchaseQuantity(b.quantity),amount(b.unitCost,'unit cost'),string(b.note??'','note',250,false)).run();
    }else if(action==='purchase-approve'||action==='purchase-cancel'){
      await member(db,pid,user,canManage);
      const status=action==='purchase-approve'?'Approved':'Cancelled';
      const result=await query(db,`UPDATE purchase_orders SET status=?,approved_at=CASE WHEN ?='Approved' THEN CURRENT_TIMESTAMP END
        WHERE id=? AND property_id=? AND status='Draft'`,status,status,b.id,pid).run();
      if(!result.meta.changes)fail(409,'Only draft orders can be approved or cancelled.');
    }else if(action==='purchase-receive'){
      await member(db,pid,user,canOperate);
      const order=await query(db,'SELECT id FROM purchase_orders WHERE id=? AND property_id=?',b.orderId,pid).first();
      if(!order)fail(404,'Purchase order not found.');
      await query(db,'INSERT INTO purchase_receipts(id,order_id,quantity,reference) VALUES(?,?,?,?)',
        id,order.id,purchaseQuantity(b.quantity),string(b.reference,'delivery reference',80)).run();
    }else if(action==='stock-link'){
      await member(db,pid,user,canManage);
      const m=await query(db,'SELECT id FROM menu_items WHERE id=? AND property_id=?',b.menuId,pid).first();
      const i=await query(db,'SELECT id FROM stock_items WHERE id=? AND property_id=?',b.itemId,pid).first();
      const units=Number(b.units);if(!m||!i||!Number.isFinite(units)||units<=0||units>10000)fail(400,'Choose valid menu and stock items with a positive quantity.');
      await query(db,'INSERT INTO menu_stock_links(menu_id,property_id,item_id,units) VALUES(?,?,?,?) ON CONFLICT(menu_id) DO UPDATE SET item_id=excluded.item_id,units=excluded.units',m.id,pid,i.id,units).run();
    }else if(action==='night-audit'){
      await member(db,pid,user,canManage);
      const businessDate=today(), counted=amount(b.counted,'counted cash'),note=string(b.note,'reconciliation note',250);
      // Server-derived snapshot, with Tanzania local dates for timestamps.
      await query(db, `INSERT INTO night_audits(id,property_id,business_date,room_receipts,pos_receipts,expenses,expected_cash,counted_cash,unresolved_arrivals,due_departures,open_orders,note,closed_by)
        SELECT ?,p.id,?,
        COALESCE((SELECT SUM(amount) FROM payments WHERE property_id=p.id AND date(created_at,'+3 hours')=?),0),
        COALESCE((SELECT SUM(total) FROM service_orders WHERE property_id=p.id AND status='Paid' AND date(paid_at,'+3 hours')=?),0),
        COALESCE((SELECT SUM(amount) FROM expenses WHERE property_id=p.id AND expense_date=?),0),
        COALESCE((SELECT SUM(amount) FROM payments WHERE property_id=p.id AND method='Cash' AND date(created_at,'+3 hours')=?),0)
        +COALESCE((SELECT SUM(total) FROM service_orders WHERE property_id=p.id AND status='Paid' AND payment_method='Cash' AND date(paid_at,'+3 hours')=?),0)
        -COALESCE((SELECT SUM(amount) FROM expenses WHERE property_id=p.id AND method='Cash' AND expense_date=?),0),
        ?, (SELECT COUNT(*) FROM bookings WHERE property_id=p.id AND status='Confirmed' AND arrival<=?),
        (SELECT COUNT(*) FROM bookings WHERE property_id=p.id AND status='Checked in' AND departure<=?),
        (SELECT COUNT(*) FROM service_orders WHERE property_id=p.id AND status='Open'),?,?
        FROM properties p WHERE p.id=?`,id,businessDate,businessDate,businessDate,businessDate,businessDate,businessDate,businessDate,counted,businessDate,businessDate,note,user.id,pid).run();
    }else if(action==='invite'){
      await member(db,pid,user,['owner']);
      const email=string(b.email,'email',150).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!roles.slice(1).includes(b.role)||email===user.email)fail(400,'Invalid email or role.');
      await query(db,'INSERT INTO invitations(property_id,email,role) VALUES(?,?,?) ON CONFLICT(property_id,email) DO UPDATE SET role=excluded.role',pid,email,b.role).run();
    }else fail(404,'Unknown operation');
    return json({ok:true},201);
  }catch(error){
    if(error instanceof HttpError)return json({error:error.message},error.status);
    if(/constraint|room already reserved|payment exceeds balance|room is not available|guest balance is outstanding|room service balance is outstanding|room service requires an active stay|insufficient stock|purchase receipt exceeds/i.test(error.message))return json({error:'The record conflicts with existing data, availability or balance.'},409);
    console.error('Workspace operation failed',error.message);return json({error:'Workspace operation failed. Try again.'},500);
  }
}
