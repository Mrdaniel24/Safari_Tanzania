'use strict';
const form=document.querySelector('#search');
const results=document.querySelector('#results');
const statusLine=document.querySelector('#status');
const locationStatus=document.querySelector('#location-status');
const gps=document.querySelector('#gps');
const pageParams=new URLSearchParams(location.search);
const training=pageParams.get('mode')!=='live';
if(training){
 const destination=new URL('./',location.href);
 const place=pageParams.get('place');
 const hotel=pageParams.get('hotel');
 if(place)destination.searchParams.set('q',place);
 if(hotel)destination.searchParams.set('hotel',hotel.replace(/^training-/,'hotel-'));
 destination.hash=hotel?'vyumba':'malazi';
 location.replace(destination.href);
}else{
 document.querySelector('#region-filter').hidden=true;
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam',dateStyle:'short'}).format(new Date());
const tomorrow=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
form.elements.arrival.value=day;
form.elements.arrival.min=day;
form.elements.departure.value=tomorrow;
let position, snapshot, activeSearch, loading=false;
const money=new Intl.NumberFormat('en-TZ',{maximumFractionDigits:0});
function element(tag,label,className){
 const node=document.createElement(tag);
 if(label!=null)node.textContent=label;
 if(className)node.className=className;
 return node;
}
function distance(hotel){
 if(!position||hotel.latitude==null||hotel.longitude==null)return null;
 const rad=Math.PI/180;
 const lat=(hotel.latitude-position.latitude)*rad,lon=(hotel.longitude-position.longitude)*rad;
 const a=Math.sin(lat/2)**2+Math.cos(position.latitude*rad)*Math.cos(hotel.latitude*rad)*Math.sin(lon/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,a)));
}
function render(){
 if(!snapshot)return;
 const q=form.elements.place.value.trim().toLowerCase();
 const type=form.elements.roomType.value;
 const region=form.elements.region.value;
 const hotels=snapshot.hotels.filter(h=>(!region||h.region===region)&&[h.name,h.region,h.district,h.neighbourhood,h.landmark,h.address].join(' ').toLowerCase().includes(q))
 .map(h=>{
  const rooms=h.rooms.filter(r=>!type||r.type===type);
  return {...h,rooms,distance:distance(h),total:rooms.length?Math.min(...rooms.map(r=>r.total)):null,count:rooms.reduce((n,r)=>n+r.available,0)};
 }).filter(h=>!type||h.count);
 const sort=form.elements.sort.value;
 const prices=(a,b)=>a.total==null?Number(b.total!=null):b.total==null?-1:(sort==='high'?b.total-a.total:a.total-b.total);
 if(sort==='low'||sort==='high')hotels.sort(prices);
 if(sort==='distance')hotels.sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
 if(sort==='availability')hotels.sort((a,b)=>b.count-a.count);
 statusLine.textContent=hotels.length?hotels.length+' hoteli · '+snapshot.nights+' usiku · '+'nafasi husasishwa kila sekunde 30.':'Hakuna hoteli inayolingana. Jaribu eneo au tarehe nyingine.';
 results.replaceChildren();
 for(const h of hotels){
  const section=element('section',null,'panel');
  const location=[h.neighbourhood,h.district,h.region,h.landmark].filter(Boolean).join(' · ');
  section.append(element('h2',h.name),element('p',location+(h.distance==null?'':' · '+h.distance.toFixed(1)+' km')));
  if(h.latitude!=null&&h.longitude!=null){
   const map=element('a','Angalia kwenye ramani','secondary-button');
   map.href='https://www.openstreetmap.org/?mlat='+h.latitude+'&mlon='+h.longitude+'#map=16/'+h.latitude+'/'+h.longitude;
   map.target='_blank';map.rel='noopener noreferrer';section.append(map);
  }
  if(!h.count)section.append(element('p','Hakuna chumba wazi kwa tarehe hizi.'));
  for(const r of h.rooms){
   const row=element('div',null,'room-option');
   row.append(element('span',r.type+' · '+r.available+' wazi'),element('strong','Kuanzia TZS '+money.format(r.total)+' kwa ukaaji huu'));
   section.append(row);
  }
  results.append(section);
 }
}
async function refresh(){
 if(loading||!activeSearch)return;
 const search=activeSearch;
 loading=true;
 try{
  const response=await fetch('/api/public/availability?'+search,{cache:'no-store'});
  const payload=await response.json();
  if(!response.ok)throw Error(payload.error);
  if(search!==activeSearch)return;
  snapshot=payload;
  const selection=form.elements.roomType.value;
  const options=[...new Set(payload.hotels.flatMap(h=>h.rooms.map(r=>r.type)))].sort();
  form.elements.roomType.replaceChildren(new Option('Zote',''),...options.map(v=>new Option(v,v)));
  if(options.includes(selection))form.elements.roomType.value=selection;
  render();
 }catch{
  if(search===activeSearch){snapshot=null;results.replaceChildren();statusLine.textContent='Nafasi hazijathibitishwa. Angalia tarehe kisha jaribu tena.';}
 }finally{loading=false;if(search!==activeSearch)void refresh();}
}
form.addEventListener('submit',event=>{
 event.preventDefault();
 activeSearch=new URLSearchParams({arrival:form.elements.arrival.value,departure:form.elements.departure.value}).toString();
 snapshot=null;results.replaceChildren();statusLine.textContent='Inatafuta nafasi za vyumba…';void refresh();
});
form.elements.sort.addEventListener('change',render);
form.elements.region.addEventListener('change',render);
form.elements.roomType.addEventListener('change',render);
gps.addEventListener('click',()=>{
 if(!navigator.geolocation){locationStatus.textContent='Tafuta kwa kuandika jina la eneo.';return;}
 gps.disabled=true;locationStatus.textContent='Inasubiri ruhusa ya kutumia eneo…';
 navigator.geolocation.getCurrentPosition(({coords})=>{
  position={latitude:coords.latitude,longitude:coords.longitude};
  form.elements.sort.value='distance';locationStatus.textContent='Imepangwa kwa umbali kutoka eneo lako.';gps.disabled=false;render();
 },()=>{gps.disabled=false;locationStatus.textContent='Eneo halikupatikana. Andika jina la eneo kwenye sehemu ya kutafuta.';},{timeout:10000,maximumAge:60000});
});
if(!training)setInterval(()=>{if(!document.hidden)void refresh();},30000);
if(typeof form.requestSubmit==='function')form.requestSubmit();
else form.dispatchEvent(new Event('submit',{cancelable:true}));

}
