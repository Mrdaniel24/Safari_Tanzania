const registration=document.querySelector('#hotel-registration'),statusEl=document.querySelector('#registration-status');
registration.addEventListener('submit',async event=>{
 event.preventDefault();const button=registration.querySelector('[type=submit]');button.disabled=true;statusEl.textContent='Tunahifadhi ombi…';
 try{
  const r=await fetch('/api/hotel-applications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(registration)))}),data=await r.json();
  if(r.status===401){statusEl.textContent='Ingia kwenye akaunti yako kabla ya kuwasilisha ombi. ';const a=document.createElement('a');a.href='/login.html?return_to=/partners.html%23sajili';a.textContent='Ingia au jisajili';statusEl.append(a);return;}
  if(!r.ok)throw Error(data.error||'Ombi halijahifadhiwa.');
  statusEl.textContent='Ombi limehifadhiwa. Super Admin atalipitia. ';const a=document.createElement('a');a.href='/workspace.html?property='+encodeURIComponent(data.id);a.textContent='Fungua Hotel PMS';statusEl.append(a);registration.reset();
 }catch(e){statusEl.textContent=e.message;}finally{button.disabled=false;}
});
