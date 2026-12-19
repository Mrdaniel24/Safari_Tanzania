'use strict';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const cash=n=>'TZS '+Number(n||0).toLocaleString('en-TZ');
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(new Date());
const next=d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10);
const time=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
const timestamp=v=>v?new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v))+' EAT':'—';
const labels={Available:'Wazi',Held:'Inasubiri uthibitisho',Taken:'Imechukuliwa',Occupied:'Inatumika',Dirty:'Inahitaji usafi',Cleaning:'Inasafishwa',Maintenance:'Matengenezo',Unavailable:'Haipatikani',Pending:'Inasubiri hoteli',Confirmed:'Imethibitishwa',Expired:'Muda umeisha',Cancelled:'Imeghairiwa','Checked in':'Mgeni ameingia','Checked out':'Mgeni ametoka'};
const badge=s=>'<span class="badge '+esc(s)+'">'+esc(labels[s]||s)+'</span>';
const form=$('#search'),params=new URLSearchParams(location.search),dialog=$('#booking-dialog');
form.elements.arrival.value=params.get('arrival')||params.get('check-in')||day();
if(!form.elements.arrival.value||form.elements.arrival.value<day())form.elements.arrival.value=day();
form.elements.arrival.min=day();
form.elements.departure.value=params.get('departure')||params.get('check-out')||next(form.elements.arrival.value);
if(!form.elements.departure.value||form.elements.departure.value<=form.elements.arrival.value)form.elements.departure.value=next(form.elements.arrival.value);
form.elements.time.value=params.get('time')||params.get('arrival-time')||(form.elements.arrival.value===day()?time():'14:00');
form.elements.place.value=params.get('q')||params.get('region')||'';
form.elements.guests.value=params.get('guests')||1;
let snapshot=null,view='hotels',selectedHotel=params.get('hotel')||'',position=null,loadIndex=0,moreCount=24,saving=false,requestKey='';
const picture=(src,label)=>'<div class="hotel-image"><img src="'+esc(src)+'" alt="" loading="lazy" referrerpolicy="no-referrer"><small>'+esc(label)+'</small></div>';
function photoFor(type){return /suite|family|executive|presidential/i.test(type)?'assets/suite.jpg':/deluxe/i.test(type)?'assets/room-deluxe.jpg':'assets/room.jpg';}
function empty(title,detail,link=''){return '<div class="empty-panel"><h3>'+title+'</h3><p>'+detail+'</p>'+link+'</div>';}
function distance(h){const coords=Array.isArray(h.coordinates)?h.coordinates:[h.latitude,h.longitude];if(!position||coords.some(v=>v===null||v===undefined))return null;const rad=Math.PI/180,a=(coords[0]-position.latitude)*rad,b=(coords[1]-position.longitude)*rad,x=Math.sin(a/2)**2+Math.cos(position.latitude*rad)*Math.cos(coords[0]*rad)*Math.sin(b/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,x)));}
function values(){return Object.fromEntries(new FormData(form));}
async function api(path,body){const res=await fetch('/api/'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await res.json().catch(()=>({error:'Server response unavailable.'}));if(!res.ok){const e=new Error(data.error||'Request failed');e.status=res.status;throw e;}return data;}
function setView(nextView,keepSelection=false){
 view=nextView;if(!keepSelection&&nextView!=='hotels')selectedHotel='';
 for(const b of document.querySelectorAll('[data-view]'))b.classList.toggle('nav-active',b.dataset.view===nextView);
 $('#hero').hidden=nextView!=='hotels'||Boolean(selectedHotel);$('#search-panel').hidden=nextView!=='hotels';
 $('#hotel-results').hidden=nextView!=='hotels'||Boolean(selectedHotel);$('#hotel-detail').hidden=nextView!=='hotels'||!selectedHotel;
 $('#directory').hidden=nextView!=='directory';$('#mybookings').hidden=nextView!=='mybookings';
 if(nextView==='directory')renderDirectory();else if(nextView==='mybookings')loadMyBookings();else renderHotels();
}
async function loadAvailability({quiet=false}={}){
 const v=values(),index=++loadIndex;
 if(!form.reportValidity()||v.departure<=v.arrival){if(!quiet)$('#result-status').textContent='Chagua tarehe sahihi za kuingia na kutoka.';return;}
 if(!quiet){snapshot=null;$('#result-status').textContent='Inathibitisha nafasi…';$('#results').innerHTML='';if(selectedHotel)$('#hotel-detail').innerHTML=empty('Inathibitisha vyumba','Subiri kidogo.');}
 try{const result=await api('public/availability?'+new URLSearchParams({arrival:v.arrival,departure:v.departure,time:v.time}));if(index!==loadIndex)return;snapshot=result;renderHotels();}
 catch(e){if(index!==loadIndex)return;snapshot=null;const box=selectedHotel?$('#hotel-detail'):$('#results');box.innerHTML=empty('Nafasi hazijathibitishwa',esc(e.message)+' Jaribu tena.');$('#result-status').textContent='Database haijarejesha nafasi.';}
}
function renderHotels(){
 if(view!=='hotels'||!snapshot)return;
 const v=values(),n=Number(v.guests),q=v.place.trim().toLowerCase();
 if(selectedHotel){const h=snapshot.hotels.find(h=>h.id===selectedHotel);if(h){renderDetail(h);return;}selectedHotel='';$('#hotel-detail').hidden=true;$('#hotel-results').hidden=false;$('#hero').hidden=false;}
 let hotels=snapshot.hotels.filter(h=>[h.name,h.region,h.district,h.neighbourhood,h.landmark].join(' ').toLowerCase().includes(q)).map(h=>({...h,available:h.rooms.filter(r=>r.status==='Available'&&r.capacity>=n),km:distance(h)}));
 const price=h=>h.available.length?Math.min(...h.available.map(r=>r.total)):Infinity;
 hotels.sort((a,b)=>$('#sort').value==='distance'?(a.km??Infinity)-(b.km??Infinity):$('#sort').value==='low'?price(a)-price(b):$('#sort').value==='high'?(Number.isFinite(price(b))?price(b):0)-(Number.isFinite(price(a))?price(a):0):a.name.localeCompare(b.name));
 $('#result-status').textContent=hotels.length+' hoteli · '+snapshot.nights+' usiku · imesasishwa '+timestamp(snapshot.asOf);
 $('#results').innerHTML=hotels.length?hotels.map(h=>'<article class="hotel-card">'+picture('assets/urban.jpg','Picha ya mfano')+'<div class="hotel-body"><span class="tag '+(h.training?'training':'')+'">'+(h.training?'Training hotel · si hoteli halisi':'Imeunganishwa na PMS')+'</span><h3>'+esc(h.name)+'</h3><p>'+esc([h.region,h.district,h.neighbourhood].filter(Boolean).join(' · '))+(h.km!==null?' · '+h.km.toFixed(1)+' km':'')+'</p><p>'+h.available.length+' vyumba wazi kwa wageni '+n+'</p>'+(h.available.length?'<div class="price">'+cash(price(h))+'</div><p>Jumla ya usiku '+snapshot.nights+'</p>':'<p>Hakuna nafasi kwa vigezo hivi.</p>')+'<div class="card-actions"><button class="primary" data-hotel="'+esc(h.id)+'">Angalia vyumba</button></div></div></article>').join(''):empty('Hakuna hoteli iliyounganishwa inayolingana','Wamiliki wanaweza kuchapisha vyumba kutoka Hotel Management. Kwa mazoezi, fungua Hotel Management kisha chagua Create training hotel. Katalogi bado inapatikana kwa taarifa za maeneo.','<a class="outline" href="/workspace.html">Fungua Hotel Management</a> <button class="outline" data-open-directory>Angalia katalogi</button>');
}
function renderDetail(h){
 const n=Number(values().guests),groups=new Map();for(const r of h.rooms){const group=groups.get(r.type)||[];group.push(r);groups.set(r.type,group);}
 $('#hero').hidden=true;$('#hotel-results').hidden=true;$('#hotel-detail').hidden=false;
 $('#hotel-detail').innerHTML='<div class="detail-head"><button class="text-button" data-back>Rudi kwenye hoteli</button><h2>'+esc(h.name)+'</h2><p>'+esc([h.region,h.district,h.neighbourhood].filter(Boolean).join(' · '))+'</p><p>'+esc(snapshot.arrival)+' · '+esc(snapshot.time)+' EAT hadi '+esc(snapshot.departure)+' · '+esc(snapshot.time)+' EAT | '+snapshot.nights+' usiku.</p>'+(h.training?'<span class="tag training">Training hotel · data za mazoezi kwenye database</span>':'')+'</div>'+([...groups].map(([type,rooms])=>'<section class="room-type">'+picture(photoFor(type),'Picha ya mfano ya daraja')+'<div class="room-info"><div><div><h3>'+esc(type)+'</h3><p>'+rooms.filter(r=>r.status==='Available'&&r.capacity>=n).length+' / '+rooms.length+' vyumba vinavyofaa vipo wazi</p></div></div><div class="room-units">'+rooms.map(r=>'<article class="unit '+(r.status==='Available'&&r.capacity>=n?'available':'')+'"><strong>Room '+esc(r.number)+'</strong>'+badge(r.status)+'<small>Wageni '+r.capacity+'</small><strong>'+cash(r.total)+'</strong><small>Jumla ya ukaaji</small><button class="primary" data-room="'+esc(r.id)+'" '+(r.status!=='Available'||r.capacity<n?'disabled':'')+'>'+(r.capacity<n?'Wageni wamezidi':'Hifadhi')+'</button></article>').join('')+'</div></div></section>').join('')||empty('Hakuna vyumba vilivyosajiliwa','Hoteli bado haijachapisha vyumba.'));
}
function openBooking(h,r){
 if(!snapshot||r.status!=='Available')return;
 const v=values(),range={arrival:snapshot.arrival,departure:snapshot.departure,time:snapshot.time};
 requestKey=crypto.randomUUID();saving=false;
 $('#dialog-title').textContent='Hifadhi Room '+r.number;
 $('#dialog-content').innerHTML='<form class="booking-form" id="reserve-form"><div class="booking-summary"><strong>'+esc(h.name)+'</strong><span>'+esc(r.type)+' · Room '+esc(r.number)+'</span><span>'+esc(range.arrival)+' '+esc(range.time)+' hadi '+esc(range.departure)+' '+esc(range.time)+' EAT</span><strong>'+cash(r.total)+'</strong><span>'+snapshot.nights+' usiku · wageni '+esc(v.guests)+'</span></div><label>Jina kamili<input name="name" required maxlength="80" autocomplete="name"></label><label>Namba ya simu<input name="phone" required type="tel" maxlength="40" autocomplete="tel"></label><label>Barua pepe (hiari)<input name="email" type="email" maxlength="150"></label><p class="note">Booking itashikilia chumba kwa dakika '+h.hold_minutes+' hadi hoteli ithibitishe. Hakuna malipo ya mtandaoni yatakayokatwa; malipo yatarekodiwa na hoteli.</p><p class="error" id="reserve-error" role="alert"></p><button class="primary" type="submit">Hifadhi bila kulipa</button></form>';
 dialog.showModal();
 $('#reserve-form').addEventListener('submit',async e=>{e.preventDefault();if(saving)return;saving=true;const b=e.target.querySelector('button');b.disabled=true;$('#reserve-error').textContent='Inahifadhi kwenye database…';try{const input=Object.fromEntries(new FormData(e.target));const result=await api('public/bookings',{...input,...range,guests:Number(v.guests),roomId:r.id,expectedTotal:r.total,requestKey});receipt(result.booking);await loadAvailability({quiet:true});}catch(err){$('#reserve-error').textContent=err.message;if(err.status===401){const link=document.createElement('a');link.href='/login.html?return_to='+encodeURIComponent(location.pathname+location.search);link.target='_top';link.textContent=' Ingia kwa akaunti yako.';$('#reserve-error').append(link);}b.disabled=false;}finally{saving=false;}});
}
function receipt(b){
 $('#dialog-title').textContent='Booking imehifadhiwa';
 $('#dialog-content').innerHTML='<div class="receipt">'+badge(b.status)+'<p>Reference</p><div class="success-ref">'+esc(b.id.slice(0,8).toUpperCase())+'</div><dl><dt>Hoteli</dt><dd>'+esc(b.hotel)+'</dd><dt>Chumba</dt><dd>'+esc(b.room)+'</dd><dt>Jumla</dt><dd>'+cash(b.total)+'</dd><dt>Imelipwa</dt><dd>'+cash(b.paid)+'</dd><dt>Thibitisha kabla ya</dt><dd>'+esc(timestamp(b.holdUntil))+'</dd></dl><p class="note">Booking imeingia kwenye dashboard ya hoteli. Wasiliana na mapokezi ili ithibitishe nafasi.</p><button class="primary" data-mybookings>Angalia booking yangu</button></div>';
}
async function loadMyBookings(quiet=false){
 const list=$('#booking-list');if(!quiet)list.innerHTML=empty('Inasoma booking zako','Subiri kidogo…');
 try{const data=await api('public/my-bookings');if(view!=='mybookings')return;list.innerHTML=data.bookings.length?data.bookings.map(b=>'<article class="booking-row"><div><h3>'+esc(b.hotel)+'</h3><p>Room '+esc(b.room)+' · '+esc(b.id.slice(0,8).toUpperCase())+'</p><p>'+esc(timestamp(b.arrivalAt))+' – '+esc(timestamp(b.departureAt))+'</p></div><div>'+badge(b.status)+(b.status==='Pending'?'<p>Thibitisha kabla ya '+esc(timestamp(b.holdUntil))+'</p>':'')+(b.checkedOutAt?'<p>Umetoka '+esc(timestamp(b.checkedOutAt))+'</p>':'')+'</div><div><strong>'+cash(b.total)+'</strong><p>Imelipwa '+cash(b.paid)+'</p></div></article>').join(''):empty('Huna booking bado','Booking utakayoweka kwenye hoteli iliyounganishwa itaonekana hapa.');}catch(e){list.innerHTML=empty('Booking hazijapatikana',esc(e.message),e.status===401?'<a class="outline" target="_top" href="/login.html?return_to=%2F%23bookings">Ingia kwenye akaunti yako</a>':'');}
}
function renderDirectory(){
 const q=$('#directory-query').value.toLowerCase().trim(),region=$('#directory-region').value;
 const rows=directoryHotels.filter(h=>(!region||h.region===region)&&[h.name,h.region,h.city,h.address].join(' ').toLowerCase().includes(q));
 $('#directory-count').textContent=rows.length+' hoteli katika katalogi. Nafasi halisi hazijaunganishwa.';
 const safeUrl=u=>/^https:\/\//i.test(u||'')?esc(u):'';
 $('#directory-results').innerHTML=rows.slice(0,moreCount).map(h=>'<article class="hotel-card">'+picture(safeUrl(h.photo_url)||'assets/urban.jpg',h.photo_url?'Picha ya katalogi':'Picha ya mfano')+'<div class="hotel-body"><span class="tag">Katalogi · bado haijaunganishwa</span><h3>'+esc(h.name)+'</h3><p>'+esc([h.city,h.region].filter(Boolean).join(' · '))+'</p><p>'+esc(h.address||'')+'</p>'+(h.phone?'<p>'+esc(h.phone)+'</p>':'')+'<div class="card-actions">'+(safeUrl(h.map_search_url)?'<a class="outline" target="_blank" rel="noopener" href="'+safeUrl(h.map_search_url)+'">Ramani</a>':'')+(safeUrl(h.source_url)?'<a class="outline" target="_blank" rel="noopener" href="'+safeUrl(h.source_url)+'">Taarifa za hoteli</a>':'')+'</div></div></article>').join('')||empty('Hakuna matokeo','Badili jina au mkoa.');
 $('#directory-more').hidden=rows.length<=moreCount;
}
$('#directory-region').insertAdjacentHTML('beforeend',[...new Set(directoryHotels.map(h=>h.region))].sort().map(r=>'<option>'+esc(r)+'</option>').join(''));
$('#directory-query').addEventListener('input',()=>{moreCount=24;renderDirectory();});$('#directory-region').addEventListener('change',()=>{moreCount=24;renderDirectory();});$('#directory-more').addEventListener('click',()=>{moreCount+=24;renderDirectory();});
document.addEventListener('error',e=>{if(e.target.tagName==='IMG'&&!e.target.src.endsWith('/assets/urban.jpg'))e.target.src='assets/urban.jpg';},true);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.view){selectedHotel='';setView(b.dataset.view);}if('openDirectory' in b.dataset)setView('directory');if(b.dataset.hotel){selectedHotel=b.dataset.hotel;setView('hotels',true);$('#search-panel').scrollIntoView({block:'start'});}if('back' in b.dataset){selectedHotel='';setView('hotels');}if(b.dataset.room&&snapshot){const h=snapshot.hotels.find(h=>h.id===selectedHotel),r=h?.rooms.find(r=>r.id===b.dataset.room);if(r)openBooking(h,r);}if('mybookings' in b.dataset){dialog.close();selectedHotel='';setView('mybookings');}});
$('#dialog-close').addEventListener('click',()=>{if(!saving)dialog.close();});
dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
form.addEventListener('submit',e=>{e.preventDefault();selectedHotel='';setView('hotels');loadAvailability();});
form.elements.arrival.addEventListener('change',()=>{if(!form.elements.arrival.value)return;form.elements.departure.min=next(form.elements.arrival.value);if(form.elements.departure.value<=form.elements.arrival.value)form.elements.departure.value=next(form.elements.arrival.value);loadAvailability();});
for(const field of ['departure','time'])form.elements[field].addEventListener('change',()=>loadAvailability());
form.elements.guests.addEventListener('change',renderHotels);form.elements.place.addEventListener('input',()=>{if(!selectedHotel)renderHotels();});$('#sort').addEventListener('change',renderHotels);$('#reload').addEventListener('click',()=>loadAvailability());$('#refresh-bookings').addEventListener('click',()=>loadMyBookings());
$('#gps').addEventListener('click',()=>{if(!navigator.geolocation){$('#gps-status').textContent='GPS haipatikani.';return;}$('#gps-status').textContent='Inatafuta eneo…';navigator.geolocation.getCurrentPosition(p=>{position=p.coords;$('#sort').value='distance';$('#gps-status').textContent='Imepanga kwa umbali.';renderHotels();},()=>$('#gps-status').textContent='Ruhusu location kwenye browser ili kupata umbali.');});
form.elements.departure.min=next(form.elements.arrival.value);
if(location.hash==='#bookings')setView('mybookings');else if(params.get('hotel')?.startsWith('hotel-')){selectedHotel='';$('#directory-query').value=directoryHotels.find(h=>h.id===params.get('hotel'))?.name||'';setView('directory');}else setView('hotels',true);
loadAvailability();
setInterval(()=>{if(view==='hotels'&&!dialog.open)loadAvailability({quiet:true});if(view==='mybookings')loadMyBookings(true);},15000);
