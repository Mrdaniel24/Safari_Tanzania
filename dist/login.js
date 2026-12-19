'use strict';
const q=s=>document.querySelector(s),params=new URLSearchParams(location.search);
let registration=false;
const destination=()=>{const p=params.get('return_to')||'/workspace.html';try{const u=new URL(p,location.origin);return u.origin===location.origin&&p.startsWith('/')&&!p.startsWith('//')&&!p.includes('\\')?u.pathname+u.search+u.hash:'/workspace.html';}catch{return '/workspace.html';}};
async function request(path,body){
 const r=await fetch('/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed');return data;
}
q('#switch').onclick=()=>{registration=!registration;q('#title').textContent=registration?'Create an account':'Sign in';q('#submit').textContent=registration?'Create account':'Sign in';q('#switch').textContent=registration?'Sign in':'Create an account';q('#description').textContent=registration?'Create your Safari Tanzania account.':'Enter your account details to continue.';q('#password-hint').hidden=!registration;q('[name=password]').autocomplete=registration?'new-password':'current-password';q('#status').textContent='';};
q('#auth-form').onsubmit=async e=>{e.preventDefault();const button=q('#submit');button.disabled=true;q('#status').textContent='';try{await request(registration?'register':'login',Object.fromEntries(new FormData(e.target)));location.replace(destination());}catch(error){q('#status').textContent=error.message;}finally{button.disabled=false;}};
if(params.get('signout')==='1')request('logout',{}).then(()=>q('#description').textContent='You are now signed out.').catch(e=>q('#status').textContent=e.message);
