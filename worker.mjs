import {buildPushPayload} from '@block65/webcrypto-web-push';
const MAX=1500, MINUTE=60000;
const allowedHost=h=>h.endsWith('.push.apple.com')||h==='push.apple.com'||h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com';
function validSub(s){try{const u=new URL(s.endpoint);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&allowedHost(u.hostname)&&s.endpoint.length<2048&&/^[\w-]{87}$/.test(s.keys.p256dh)&&/^[\w-]{22}$/.test(s.keys.auth)}catch{return false}}
function validJob(j,now){return j&&Number.isSafeInteger(j.at)&&j.at>now-10000&&j.at<now+91*86400000&&typeof j.title==='string'&&j.title.length<=100&&typeof j.body==='string'&&j.body.length<=180}
class PushFailure extends Error {
 constructor(code){super(code);this.code=code;}
}
const fail=code=>{throw new PushFailure(code)};
function diagnostic(e,stage){const code=e instanceof PushFailure?e.code:stage;console.warn('TimeFlow:',code);return code;}
function decode64(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
function encode64(b){return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
async function validateVapid(env){
 const pub=env.VAPID_PUBLIC_KEY,priv=env.VAPID_PRIVATE_KEY,subject=env.VAPID_SUBJECT;
 if(typeof pub!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(pub))fail('VAPID_PUBLIC_KEY_FORMAT');
 if(typeof priv!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(priv))fail('VAPID_PRIVATE_KEY_FORMAT');
 if(typeof subject!=='string'||!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject))fail('VAPID_SUBJECT_FORMAT');
 try{
  const p=decode64(pub);if(p.length!==65||p[0]!==4)fail('VAPID_PUBLIC_KEY_FORMAT');
  const jwk={kty:'EC',crv:'P-256',x:encode64(p.slice(1,33)),y:encode64(p.slice(33,65))};
  const algo={name:'ECDSA',namedCurve:'P-256'}, signAlgo={name:'ECDSA',hash:'SHA-256'};
  const a=await crypto.subtle.importKey('jwk',{...jwk,d:priv},algo,false,['sign']);
  const b=await crypto.subtle.importKey('jwk',jwk,algo,false,['verify']);
  const data=new TextEncoder().encode('TimeFlow key validation');
  const sig=await crypto.subtle.sign(signAlgo,a,data);
  if(!await crypto.subtle.verify(signAlgo,b,sig,data))fail('VAPID_KEY_PAIR_INVALID');
 }catch(e){if(e instanceof PushFailure)throw e;fail('VAPID_KEY_PAIR_INVALID');}
}
async function send(env,sub,msg){
 if(!validSub(sub))fail('SUBSCRIPTION_INVALID');
 await validateVapid(env);
 let init;
 try{init=await buildPushPayload({data:JSON.stringify(msg),options:{ttl:300,urgency:'high'}},sub,{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY});}
 catch{fail('PUSH_PAYLOAD_FAILED');}
 try{
  const headers=new Headers(init.headers);headers.delete('content-length');
  const r=await fetch(sub.endpoint,{...init,headers,redirect:'error'});
  console.log('TimeFlow push HTTP status:',r.status);
  return r.status;
 }catch{fail('PUSH_FETCH_FAILED');}
}
const row=env=>env.DB.prepare('SELECT * FROM device WHERE id=1').first();
async function handle(req,env){const cors={'Access-Control-Allow-Origin':env.WEB_ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store','Vary':'Origin'};const json=(x,status=200)=>Response.json(x,{status,headers:cors});if(req.headers.get('Origin')!==env.WEB_ORIGIN)return json({error:'Origin không được phép'},403);if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});if(!env.ACCESS_TOKEN||env.ACCESS_TOKEN.length<24||req.headers.get('Authorization')!=='Bearer '+env.ACCESS_TOKEN)return json({error:'Mã kết nối không đúng'},401);const path=new URL(req.url).pathname;try{
 if(path==='/key'&&req.method==='GET'){if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_KEY||!env.VAPID_SUBJECT)return json({error:'Chưa cấu hình VAPID'},503);return json({publicKey:env.VAPID_PUBLIC_KEY});}
 if(req.method!=='POST')return json({error:'Not found'},404);
 if(path==='/sync'){const raw=await req.text();if(raw.length>650000)return json({error:'Dữ liệu quá lớn'},413);const d=JSON.parse(raw),now=Date.now();if(!validSub(d.subscription)||!Array.isArray(d.jobs)||d.jobs.length>MAX||!d.jobs.every(j=>validJob(j,now)))return json({error:'Dữ liệu nhắc giờ không hợp lệ. Đồng bộ lại.'},400);const jobs=d.jobs.filter(j=>j.at>now).sort((a,b)=>a.at-b.at);await env.DB.prepare('INSERT INTO device(id,revision,subscription,jobs) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,subscription=excluded.subscription,jobs=excluded.jobs').bind(crypto.randomUUID(),JSON.stringify(d.subscription),JSON.stringify(jobs)).run();return json({count:jobs.length});}
 if(path==='/off'){await env.DB.prepare('DELETE FROM device WHERE id=1').run();return json({ok:true});}
 if(path==='/test'){const r=await row(env);if(!r)return json({error:'Chưa đăng ký thiết bị'},409);const now=Date.now();const lock=await env.DB.prepare('UPDATE device SET last_test=? WHERE id=1 AND last_test<?').bind(now,now-15000).run();if(!lock.meta.changes)return json({error:'Thử lại sau 15 giây'},429);const code=await send(env,JSON.parse(r.subscription),{title:'TimeFlow · Thông báo thử',body:'Kết nối Web Push đang hoạt động.',tag:'tf-test-'+now});if(code<200||code>=300)return json({error:'Dịch vụ push trả mã '+code},502);return json({ok:true});}
 return json({error:'Not found'},404);
 }catch(e){const code=diagnostic(e,'WORKER_INTERNAL_ERROR');return json({error:'Lỗi máy chủ: '+code},500)}}
async function scheduled(env){const r=await row(env);if(!r)return;const now=Date.now(),jobs=JSON.parse(r.jobs),due=jobs.filter(j=>j.at<=now&&j.at>now-5*MINUTE),future=jobs.filter(j=>j.at>now);if(!due.length&&future.length===jobs.length)return;
 // Claim atomically before sending; a newer schedule cannot be overwritten.
 const revision=crypto.randomUUID();const claim=await env.DB.prepare('UPDATE device SET jobs=?,revision=? WHERE id=1 AND revision=?').bind(JSON.stringify(future),revision,r.revision).run();if(!claim.meta.changes||!due.length)return;
 let code=0;try{const first=due[0];code=await send(env,JSON.parse(r.subscription),{title:due.length===1?first.title:'TimeFlow · '+due.length+' nhắc giờ',body:due.map(j=>j.body).join(' · ').slice(0,500),tag:'tf-'+first.at});}catch(e){diagnostic(e,'SCHEDULED_PUSH_FAILED');}
 if(code===404||code===410){await env.DB.prepare('DELETE FROM device WHERE id=1 AND revision=?').bind(revision).run();return;}
 if(code<200||code>=300){await env.DB.prepare('UPDATE device SET jobs=?,revision=? WHERE id=1 AND revision=?').bind(JSON.stringify([...due,...future]),crypto.randomUUID(),revision).run();}
}
export default {fetch:handle,scheduled(_event,env,ctx){ctx.waitUntil(scheduled(env))}};
