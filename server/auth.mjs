import {randomBytes,randomUUID,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt),tokenHash=token=>createHash('sha256').update(token).digest('hex');
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});
const cookieName='safari_session',ttl=12*60*60*1000;
const normalize=email=>typeof email==='string'?email.trim().toLowerCase():'';
const validEmail=email=>email.length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword=p=>typeof p==='string'&&p.length>=12&&p.length<=128;
async function hash(password){const salt=randomBytes(16);return salt.toString('hex')+':'+(await derive(password,salt,64)).toString('hex');}
async function check(password,record){const [salt,value]=record.split(':');const expected=Buffer.from(value,'hex');const actual=await derive(password,Buffer.from(salt,'hex'),expected.length);return timingSafeEqual(actual,expected);}
export async function createAccount(db,email,password,{verified=false,admin=false}={}){
 email=normalize(email);if(!validEmail(email)||!validPassword(password))throw Error('Use a valid email and a password of 12–128 characters.');
 const id=randomUUID(),passwordHash=await hash(password);
 await db.batch([db.prepare('INSERT INTO local_accounts(id,email,password_hash,email_verified) VALUES(?,?,?,?)').bind(id,email,passwordHash,verified?1:0),...(admin?[db.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').bind(id)]:[])]);
 return {id,email};
}
const cookie=(value,secure,maxAge)=>cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');
function readToken(request){return request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';}
export function sessionAccount(db,request){
 const token=readToken(request);if(!/^[a-f0-9]{64}$/.test(token))return null;
 return db.prepare('SELECT a.id,a.email,a.email_verified FROM local_sessions s JOIN local_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?').bind(tokenHash(token),Date.now()).first()||null;
}
const attempts=new Map();
function throttle(ip){const now=Date.now();if(attempts.size>5000)for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);if(attempts.size>10000)return false;let v=attempts.get(ip);if(!v||v.until<now)v={count:0,until:now+600000};v.count++;attempts.set(ip,v);return v.count<=20;}
const dummyHash='00000000000000000000000000000000:'+('00'.repeat(64));
export async function authRoute(request,db,ip){
 const url=new URL(request.url),secure=url.protocol==='https:',path=url.pathname;
 if(path==='/api/auth/me'&&request.method==='GET'){const user=sessionAccount(db,request);return json({user});}
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 if(request.headers.get('origin')!==url.origin)return json({error:'Same-origin request required'},403);
 if(path==='/api/auth/logout'){
  const token=readToken(request);if(token)db.prepare('DELETE FROM local_sessions WHERE token_hash=?').bind(tokenHash(token)).run();
  return json({ok:true},200,{'Set-Cookie':cookie('',secure,0)});
 }
 if(!['/api/auth/register','/api/auth/login'].includes(path))return json({error:'Not found'},404);
 if(!throttle(ip))return json({error:'Too many attempts. Try again later.'},429);
 let b;try{const body=await request.text();if(body.length>5000)throw Error();b=JSON.parse(body);}catch{return json({error:'Invalid request'},400);}
 const email=normalize(b?.email),password=b?.password;
 if(!validEmail(email)||!validPassword(password))return json({error:'Use a valid email and a password of 12–128 characters.'},400);
 let account;
 if(path==='/api/auth/register'){
  try{account=await createAccount(db,email,password);}catch(e){if(/constraint|unique/i.test(e.message))return json({error:'Account could not be created. If registered, sign in.'},409);throw e;}
 }else{
  account=db.prepare('SELECT id,email,password_hash FROM local_accounts WHERE email=?').bind(email).first();
  const valid=await check(password,account?.password_hash||dummyHash);
  if(!account||!valid)return json({error:'Incorrect email or password.'},401);
 }
 const raw=randomBytes(32).toString('hex');
 db.prepare('DELETE FROM local_sessions WHERE expires_at<=?').bind(Date.now()).run();
 db.prepare('INSERT INTO local_sessions(token_hash,account_id,expires_at) VALUES(?,?,?)').bind(tokenHash(raw),account.id,Date.now()+ttl).run();
 return json({user:{id:account.id,email:account.email}},path.endsWith('register')?201:200,{'Set-Cookie':cookie(raw,secure,ttl/1000)});
}
