import { api } from './api.mjs';
import assets from './assets.mjs';
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',mp4:'video/mp4',ttf:'font/ttf',otf:'font/otf',svg:'image/svg+xml',webp:'image/webp'};
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/'))return api(request,env);
  if(['/pms','/pms.html','/manage','/manage.html','/admin-login','/admin-login.html','/billing','/billing.html'].includes(url.pathname))return Response.redirect(new URL('/workspace.html'+(['/pms','/pms.html'].includes(url.pathname)?'#frontdesk':''),url),302);
  if(['/discover','/discover.html'].includes(url.pathname))return Response.redirect(new URL('/'+url.search,url),302);
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
  const name=Object.hasOwn(assets,path)?path:Object.hasOwn(assets,path+'.html')?path+'.html':null;
  if(!name)return new Response('Page not found',{status:404});
  const bytes=Uint8Array.from(atob(assets[name]),c=>c.charCodeAt(0));
  const headers={'Content-Type':types[name.split('.').at(-1)]||'application/octet-stream','Cache-Control':name.startsWith('assets/')?'public, max-age=3600':'no-cache','Accept-Ranges':'bytes'};
  const range=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
  if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;if(start>end||start>=bytes.length)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.length}});headers['Content-Range']='bytes '+start+'-'+end+'/'+bytes.length;headers['Content-Length']=String(end-start+1);return new Response(request.method==='HEAD'?null:bytes.slice(start,end+1),{status:206,headers});}
  headers['Content-Length']=String(bytes.length);return new Response(request.method==='HEAD'?null:bytes,{headers});
 }
};
