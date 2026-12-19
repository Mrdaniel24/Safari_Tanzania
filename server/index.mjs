import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {api} from '../worker/api.mjs';
import {openDatabase} from './db.mjs';
import {authRoute,sessionAccount} from './auth.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url)).replace(/[\\/]$/,'');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.ttf':'font/ttf','.otf':'font/otf','.webp':'image/webp','.svg':'image/svg+xml'};
const aliases=['/pms','/pms.html','/manage','/manage.html','/billing','/billing.html'];
const redirect=(res,location)=>{res.writeHead(302,{Location:location,'Cache-Control':'no-store'});res.end();};
function safeReturn(url){const p=url.searchParams.get('return_to')||'/workspace.html';return p.startsWith('/')&&!p.startsWith('//')&&!p.includes('\\')&&!/[\r\n]/.test(p)?p:'/workspace.html';}
async function send(res,response){res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();}
export function makeServer({db=openDatabase(),publicOrigin=process.env.PUBLIC_ORIGIN}={}){
 const server=createServer(async(req,res)=>{
  try{
   const origin=publicOrigin||'http://'+req.headers.host;
   const url=new URL(req.url,origin);
   if(url.origin!==new URL(origin).origin){res.writeHead(400);return res.end('Invalid URL');}
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
   if(url.pathname==='/signin-with-chatgpt'||url.pathname==='/admin-login'||url.pathname==='/admin-login.html')return redirect(res,'/login.html?return_to='+encodeURIComponent(safeReturn(url)));
   if(url.pathname==='/signout-with-chatgpt')return redirect(res,'/login.html?signout=1');
   if(aliases.includes(url.pathname))return redirect(res,'/workspace.html'+(url.pathname.startsWith('/pms')?'#frontdesk':''));
   if(url.pathname==='/discover'||url.pathname==='/discover.html')return redirect(res,'/'+url.search);
   if(url.pathname.startsWith('/api/')){
    const headers=new Headers(req.headers);
    // Never trust user-supplied hosting proxy identity headers.
    for(const h of ['oai-authenticated-user-id','oai-authenticated-user-email','x-safari-email-verified'])headers.delete(h);
    const options={method:req.method,headers};
    if(!['GET','HEAD'].includes(req.method)){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>25000){res.writeHead(413);return res.end('Request too large');}chunks.push(chunk);}options.body=Buffer.concat(chunks);}
    const request=new Request(url,options);
    if(url.pathname.startsWith('/api/auth/'))return await send(res,await authRoute(request,db,req.socket.remoteAddress||'local'));
    const user=sessionAccount(db,request);
    if(user){headers.set('oai-authenticated-user-id',user.id);headers.set('oai-authenticated-user-email',user.email);headers.set('x-safari-email-verified',String(user.email_verified));}
    return await send(res,await api(new Request(url, {...options,headers}),{DB:db,LOCAL_AUTH:true}));
   }
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end('Method not allowed');}
   const rel=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname).slice(1);
   if(rel.split('/').some(p=>p.startsWith('.')||p==='server'||p==='drizzle')||rel.includes('\\')){res.writeHead(404);return res.end('Not found');}
   const file=resolve(root,rel);if(!file.startsWith(root+sep)){res.writeHead(404);return res.end('Not found');}
   let stat;try{stat=statSync(file);if(!stat.isFile())throw Error();}catch{res.writeHead(404);return res.end('Not found');}
   const type=types[extname(file)];if(!type){res.writeHead(404);return res.end('Not found');}
   res.setHeader('Content-Type',type);res.setHeader('Cache-Control',rel.startsWith('assets/')?'public,max-age=3600':'no-cache');res.setHeader('Accept-Ranges','bytes');
   let start=0,end=stat.size-1,status=200;const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
   if(range){start=Number(range[1]);end=range[2]?Math.min(Number(range[2]),end):end;if(start>end||start>=stat.size){res.writeHead(416,{'Content-Range':'bytes */'+stat.size});return res.end();}status=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${stat.size}`);}
   res.writeHead(status,{'Content-Length':end-start+1});if(req.method==='HEAD')return res.end();createReadStream(file,{start,end}).pipe(res);
  }catch(e){console.error('Server error',e.message);if(!res.headersSent)res.writeHead(500,{'Content-Type':'text/plain'});res.end('Server error');}
 });
 return {server,db};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||3000);
 const {server,db}=makeServer();server.listen(port,host,()=>console.log('Safari Tanzania running at http://'+host+':'+port));
 const stop=()=>server.close(()=>{db.close();process.exit(0);});process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
