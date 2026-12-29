import {runSeoAudit} from './seo-audit.js';
import {HEALTH_IDS,healthEvent,healthError500,healthHistory,runHealth} from './health.js';
import {hex,equal,signed,payos,createPayment,paymentConfigured,validProviderOrder} from './payos.js';
const categories=[['moc-tools','Dụng cụ dưỡng sinh'],['moc-kitchen','Trà và thực dưỡng'],['moc-mama','Chăm sóc mẹ'],['moc-face','Dưỡng nhan'],['moc-books','Sách dưỡng sinh']].map(([id,title])=>({id,value:id,title,label:title,name:title,slug:id}));
const J=(v,status=200,headers={})=>Response.json(v,{status,headers:{'Cache-Control':'no-store',...headers}});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const text=(v,max=5000)=>String(v??'').trim().slice(0,max);
const id=v=>{v=text(v,100);if(!/^[a-zA-Z0-9_-]{1,100}$/.test(v))fail('ID không hợp lệ');return v};
const url=v=>{if(!v)return '';try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}return ''};
const image=v=>/^\/(media)\/[a-z0-9-]+$/i.test(v||'')?v:/^\/?assets\/[\w.-]+$/.test(v||'')?'/'+String(v).replace(/^\//,''):url(v);
const requireDB=e=>{if(!e.DB)fail('Chưa gắn D1 DB',503)};
const all=async(e,s,...p)=>(await e.DB.prepare(s).bind(...p).all()).results;
const one=(e,s,...p)=>e.DB.prepare(s).bind(...p).first();
const run=(e,s,...p)=>e.DB.prepare(s).bind(...p).run();
const hash=async v=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
const audit=(e,actor,action,target)=>run(e,'INSERT INTO audit(actor,action,target) VALUES(?,?,?)',actor,action,target);
const cookie=(r)=>r.headers.get('Cookie')?.match(/(?:^|;\s*)moc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
async function session(r,e){const t=cookie(r);if(!t)return null;return one(e,"SELECT s.* FROM sessions s LEFT JOIN members m ON m.id=s.member_id WHERE s.hash=? AND s.expires>? AND (s.role='admin' OR m.status='active')",await hash(t),Date.now())}
async function auth(r,e,role){const s=await session(r,e);if(!s||s.role!==role)fail('Cần đăng nhập',401);return s}
function csrf(r){if(!['GET','HEAD','OPTIONS'].includes(r.method)&&r.headers.get('Origin')!==new URL(r.url).origin)fail('Nguồn yêu cầu không hợp lệ',403)}
const token=(r,s)=>!!s&&equal(r.headers.get('Authorization'),'Bearer '+s);
async function body(r,max=100000){if(Number(r.headers.get('Content-Length'))>max)fail('Dữ liệu quá lớn',413);const raw=await r.text();if(raw.length>max)fail('Dữ liệu quá lớn',413);try{return JSON.parse(raw)}catch{fail('JSON không hợp lệ')}}
async function pwd(password,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
async function login(r,e,role,register=false){
 const b=await body(r),p=String(b.password??'').slice(0,300),ip=(r.headers.get('CF-Connecting-IP')||'local')+':'+role;
 if((await one(e,'SELECT COUNT(*) n FROM attempts WHERE ip=? AND at>?',ip,Date.now()-900000)).n>=10)fail('Thử lại sau 15 phút',429);
 await run(e,'INSERT INTO attempts(ip,at) VALUES(?,?)',ip,Date.now());
 let mid=null;
 if(role==='admin'){if(!e.ADMIN_PASSWORD||e.ADMIN_PASSWORD.length<16)fail('Cần ADMIN_PASSWORD mạnh từ 16 ký tự',503);if(!equal(p,e.ADMIN_PASSWORD))fail('Sai thông tin đăng nhập',401)}
 else {const name=text(b.username,60).toLowerCase();if(!/^[a-z0-9_.-]{3,60}$/.test(name)||p.length<10)fail('Tên đăng nhập 3–60 ký tự, mật khẩu tối thiểu 10 ký tự');
  if(register){if(await one(e,'SELECT id FROM members WHERE username=?',name))fail('Tên đăng nhập đã tồn tại',409);mid=crypto.randomUUID();const salt=crypto.randomUUID();await run(e,'INSERT INTO members(id,username,name,salt,password_hash) VALUES(?,?,?,?,?)',mid,name,text(b.name,100)||name,salt,await pwd(p,salt))}
  else {const m=await one(e,'SELECT * FROM members WHERE username=?',name);if(!m||m.status!=='active'||!equal(await pwd(p,m.salt),m.password_hash))fail('Sai thông tin đăng nhập',401);mid=m.id}
 }
 const t=hex(crypto.getRandomValues(new Uint8Array(32)));const old=cookie(r);if(old)await run(e,'DELETE FROM sessions WHERE hash=?',await hash(old));
 await run(e,'INSERT INTO sessions VALUES(?,?,?,?)',await hash(t),role,mid,Date.now()+43200000);
 await run(e,'DELETE FROM attempts WHERE ip=?',ip);
 return J({ok:true,role},200,{'Set-Cookie':'moc_session='+t+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=43200'});
}
const googleOrigin='https://mocduong.tranhamypr.workers.dev';
const googleCallback=googleOrigin+'/api/auth/google/callback';
const googleReady=e=>!!(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET);
const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const oauthCookie=(v,age)=>'moc_google='+v+'; HttpOnly; Secure; SameSite=Lax; Path=/api/auth/google; Max-Age='+age;
async function googleLogin(r,e,p){
 if(!googleReady(e))fail('Google Login chưa cấu hình',503);
 if(new URL(r.url).origin!==googleOrigin)fail('Sai địa chỉ website',400);
 if(p.endsWith('/start')){
  const state=randomToken(), verifier=randomToken();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
  const challenge=btoa(String.fromCharCode(...digest)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const q=new URLSearchParams({client_id:e.GOOGLE_CLIENT_ID,redirect_uri:googleCallback,response_type:'code',scope:'openid email profile',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});
  return new Response(null,{status:302,headers:{Location:'https://accounts.google.com/o/oauth2/v2/auth?'+q,'Set-Cookie':oauthCookie(state+'.'+verifier,600),'Cache-Control':'no-store'}});
 }
 const h=new Headers({'Cache-Control':'no-store','Set-Cookie':oauthCookie('',0)});
 const finish=(error)=>{h.set('Location',googleOrigin+(error?'/?google_error=1#account':'/#account'));return new Response(null,{status:303,headers:h})};
 const q=new URL(r.url).searchParams, saved=r.headers.get('Cookie')?.match(/(?:^|;\s*)moc_google=([a-f0-9]{64})\.([a-f0-9]{64})(?:;|$)/);
 if(!saved||!q.get('code')||q.get('state')!==saved[1])return finish(true);
 try{
  const t=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code:q.get('code'),client_id:e.GOOGLE_CLIENT_ID,client_secret:e.GOOGLE_CLIENT_SECRET,redirect_uri:googleCallback,grant_type:'authorization_code',code_verifier:saved[2]})});
  if(!t.ok)return finish(true);const tok=await t.json();if(!tok.access_token)return finish(true);
  const u=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+tok.access_token}});
  if(!u.ok)return finish(true);const g=await u.json();if(typeof g.sub!=='string'||!g.sub||g.email_verified!==true||!g.email)return finish(true);
  const mid='google-'+await hash(g.sub), username='g.'+(await hash(g.sub)).slice(0,48), salt=randomToken();
  await run(e,'INSERT OR IGNORE INTO members(id,username,name,salt,password_hash) VALUES(?,?,?,?,?)',mid,username,text(g.name||g.email,100),salt,await pwd(randomToken(),salt));
  const member=await one(e,'SELECT id,status FROM members WHERE id=?',mid);if(!member||member.status!=='active')return finish(true);
  const sessionToken=randomToken(),old=cookie(r);if(old)await run(e,'DELETE FROM sessions WHERE hash=?',await hash(old));
  await run(e,'INSERT INTO sessions VALUES(?,?,?,?)',await hash(sessionToken),'member',mid,Date.now()+43200000);
  await healthEvent(e,'google');
  h.append('Set-Cookie','moc_session='+sessionToken+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=43200');return finish(false);
 }catch{return finish(true)}
}
const published=async e=>{const rows=await all(e,"SELECT * FROM content WHERE status='published' ORDER BY updated DESC");const legacy=await one(e,"SELECT data FROM settings WHERE id='public'");let old=[];try{old=JSON.parse(legacy?.data||'{}').content||[]}catch{};const ids=new Set((await all(e,'SELECT id FROM content')).map(x=>x.id));return [...rows,...old.filter(x=>x.status==='published'&&!ids.has(x.id))].map(x=>({...x,blocks:typeof x.blocks==='string'?JSON.parse(x.blocks):x.blocks||[]}))};
const publicProducts=e=>all(e,"SELECT id,name,category,description,price,image,kind,featured,created,sku,stock,list_price,gallery,details FROM products WHERE status='published' ORDER BY created DESC");
function affRow(x){
 const c=text(x.category||x.category_id,100);if(!categories.some(y=>y.id===c))return null;
 const link=url(x.shopee||x.aff_url||x.affiliate_url||x.external_url||x.url);if(!link||!x.id||!(x.title||x.name))return null;
 return {id:id(x.id),title:text(x.title||x.name,200),category:c,description:text(x.description,5000),image:image(x.image||x.image_url),url:link,status:'published'};
}
async function affList(e){const rows=await all(e,'SELECT data FROM affiliate_products ORDER BY updated DESC');return rows.flatMap(({data})=>{try{const x=JSON.parse(data);return x.status==='published'?[affRow(x)].filter(Boolean):[]}catch{return []}})}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function settings(e){const row=await one(e,"SELECT data FROM settings WHERE id='master'");return row?JSON.parse(row.data):{}}
function siteOrigin(r,e){const origin=e.SITE_URL?url(e.SITE_URL):new URL(r.url).origin;if(!origin)fail('SITE_URL không hợp lệ',503);return new URL(origin).origin}
const safeOrder=o=>({code:o.code,amount:o.amount,status:o.status,checkoutUrl:o.checkout_url,items:JSON.parse(o.items).map(({file_key,...x})=>({...x,download:o.status==='PAID'&&!!file_key})),created:o.created,paidAt:o.paid_at,fulfillment:o.fulfillment});
async function reconcile(e,o){
 if(o.status==='PAID')return o;
 const p=await payos(e,'/'+o.code);
 if(!validProviderOrder(o,p))fail('Đối soát mã hoặc số tiền không khớp',409);
 if(p.status==='PAID'&&Number(p.amountPaid)===o.amount&&Number(p.amountRemaining)===0){
  await run(e,"UPDATE orders SET status='PAID',payment_link_id=COALESCE(payment_link_id,?),paid_at=COALESCE(paid_at,CURRENT_TIMESTAMP),updated=CURRENT_TIMESTAMP WHERE code=? AND status!='PAID'",p.id,o.code);
 }else if(['PENDING','PROCESSING','CANCELLED','EXPIRED'].includes(p.status)){
  const checkout=/^[a-zA-Z0-9_-]{1,100}$/.test(p.id)?'https://pay.payos.vn/web/'+p.id:null;
  await run(e,"UPDATE orders SET status=?,payment_link_id=COALESCE(payment_link_id,?),checkout_url=COALESCE(checkout_url,?),updated=CURRENT_TIMESTAMP WHERE code=? AND status!='PAID'",p.status,p.id,checkout,o.code);
 }
 return one(e,'SELECT * FROM orders WHERE code=?',o.code);
}
async function checkout(r,e,s){
 if(!paymentConfigured(e))fail('Thanh toán chưa được cấu hình',503);
 const b=await body(r),req=id(b.requestId);
 let o=await one(e,'SELECT * FROM orders WHERE member_id=? AND request_id=?',s.member_id,req);
 if(o){if(!o.checkout_url&&o.status!=='PAID'){try{o=await reconcile(e,o)}catch{} }return J(safeOrder(o))}
 if((await one(e,"SELECT COUNT(*) n FROM orders WHERE member_id=? AND created>datetime('now','-1 hour')",s.member_id)).n>=10)fail('Tạo tối đa 10 đơn mỗi giờ',429);
 if(!Array.isArray(b.items)||!b.items.length||b.items.length>30)fail('Giỏ hàng không hợp lệ');
 const items=[],seen=new Set();let amount=0,physical=false;
 for(const entry of b.items){const k=id(entry.id),q=Number(entry.quantity);if(seen.has(k)||!Number.isInteger(q)||q<1||q>20)fail('Số lượng không hợp lệ');seen.add(k);const x=await one(e,"SELECT * FROM products WHERE id=? AND status='published'",k);if(!x)fail('Sản phẩm không còn bán',409);if(x.kind==='digital'&&(!x.file_key||q!==1))fail('Sản phẩm số chỉ mua một bản');if(x.kind==='physical')physical=true;items.push({id:k,name:x.name,price:x.price,quantity:q,kind:x.kind,file_key:x.file_key});amount+=x.price*q}
 if(!Number.isSafeInteger(amount)||amount<1000||amount>100000000)fail('Tổng tiền không hợp lệ');
 const ship=physical?{name:text(b.shipping?.name,100),phone:text(b.shipping?.phone,30),address:text(b.shipping?.address,500)}:{};if(physical&&(!ship.name||!ship.phone||!ship.address))fail('Điền đủ thông tin giao hàng');
 const rand=crypto.getRandomValues(new Uint32Array(2));const code=(rand[0]%100000)*100000000+rand[1]%100000000;
 const ins=await run(e,"INSERT OR IGNORE INTO orders(code,member_id,request_id,amount,items,shipping) VALUES(?,?,?,?,?,?)",code,s.member_id,req,amount,JSON.stringify(items),JSON.stringify(ship));
 if(!ins.meta.changes){o=await one(e,'SELECT * FROM orders WHERE member_id=? AND request_id=?',s.member_id,req);if(o)return J(safeOrder(o));fail('Thử lại tạo đơn',409)}
 try{
  const p=await createPayment(e,{code,amount,items},siteOrigin(r,e));const link=url(p.checkoutUrl);
  if(Number(p.orderCode)!==code||Number(p.amount)!==amount||!p.paymentLinkId||!link||new URL(link).hostname!=='pay.payos.vn')throw Error('Invalid payment response');
  await run(e,"UPDATE orders SET payment_link_id=?,checkout_url=?,status=CASE WHEN status='PAID' THEN status ELSE 'PENDING' END,updated=CURRENT_TIMESTAMP WHERE code=?",p.paymentLinkId,link,code);
 }catch{await run(e,"UPDATE orders SET status='CHECK_REQUIRED' WHERE code=? AND status='CREATING'",code)}
 return J(safeOrder(await one(e,'SELECT * FROM orders WHERE code=?',code)),201);
}
async function webhook(r,e){
 const b=await body(r);
 if(!await signed(e,b.data,b.signature))fail('Chữ ký không hợp lệ',401);
 const code=Number(b.data.orderCode);const o=await one(e,'SELECT * FROM orders WHERE code=?',code);
 if(!o)return J({success:true}); // payOS gửi webhook mẫu khi đăng ký
 if(o.payment_link_id&&b.data.paymentLinkId!==o.payment_link_id)fail('Mã thanh toán không khớp',409);
 if(b.data.code!=='00')return J({success:true});
 await reconcile(e,o);await healthEvent(e,'webhook');return J({success:true});
}
function parseBlocks(v){let a=v||[];if(typeof a==='string'){try{a=JSON.parse(a)}catch{fail('Khối sản phẩm JSON không hợp lệ')}}if(!Array.isArray(a)||a.length>20)fail('Tối đa 20 khối sản phẩm');return a.map(b=>{if(!['link','mid','video','tools','end'].includes(b.pos)||!['single','grid','row','carousel','link'].includes(b.style)||!Array.isArray(b.ids)||b.ids.length>30)fail('Cấu hình khối sản phẩm không hợp lệ');return {pos:b.pos,style:b.style,ids:b.ids.map(id),title:text(b.title,100)}})}
const CRUD={
 content:{fields:['kind','title','category','description','body','method','area','image','url','status','blocks','note','minutes'],defaults:{kind:'article',status:'draft'}},
 products:{fields:['name','category','description','price','image','kind','file_key','status','featured','sku','stock','list_price','gallery','details'],defaults:{kind:'physical',status:'draft',price:1000,featured:0}},
 categories:{fields:['name','kind'],defaults:{kind:'content'}}
};
async function crud(r,e,table,key){
 if(r.method==='GET')return J(await all(e,'SELECT * FROM '+table+' ORDER BY '+(table==='categories'?'name':'updated DESC')));
 if(r.method==='DELETE'&&key){if(table==='products'||table==='content')await run(e,"UPDATE "+table+" SET status='archived',updated=CURRENT_TIMESTAMP WHERE id=?",id(key));else await run(e,'DELETE FROM categories WHERE id=?',id(key));await audit(e,'admin','archive',table+':'+key);return J({ok:true})}
 if(r.method!=='POST'&&r.method!=='PUT')fail('Method',405);
 const b=await body(r,500000),cfg=CRUD[table],k=id(key||b.id||crypto.randomUUID()),x={...cfg.defaults,...b};
 const vals=cfg.fields.map(f=>f==='stock'?(x[f]==null||x[f]===''?null:Number(x[f])):f==='list_price'?Number(x[f]||0):f==='gallery'?String(x[f]||'').split(',').map(image).filter(Boolean).slice(0,12).join(','):f==='blocks'?JSON.stringify(parseBlocks(x[f])):f==='price'||f==='featured'||f==='minutes'?Number(x[f]||0):f==='image'?image(x[f]):f==='url'?url(x[f]):text(x[f],['body','details'].includes(f)?100000:5000));
 const v=Object.fromEntries(cfg.fields.map((f,i)=>[f,vals[i]]));
 if(table==='content'&&(!v.title||!['article','exercise','app','resource'].includes(v.kind)||!Number.isInteger(v.minutes)||v.minutes<0||v.minutes>180))fail('Thiếu tên hoặc loại nội dung không hợp lệ');
 if(table==='products'){
  if((v.stock!==null&&(!Number.isInteger(v.stock)||v.stock<0))||!Number.isInteger(v.list_price)||v.list_price<0)fail('Tồn kho hoặc giá niêm yết không hợp lệ');
  if(!v.name||!Number.isInteger(v.price)||v.price<1000||v.price>100000000||!['digital','physical'].includes(v.kind))fail('Sản phẩm hoặc giá không hợp lệ');
  if(v.status==='published'&&await one(e,"SELECT id FROM products WHERE name=? AND status='published' AND id!=?",v.name,k))fail('Tên sản phẩm đã được xuất bản, hãy chọn tên khác',409);
  if(v.kind==='digital'&&v.status==='published'&&(!/^private\/[\w-]+$/.test(v.file_key)||!(await e.MEDIA?.head(v.file_key))))fail('Cần tải tệp số lên R2 trước khi xuất bản');
  if(v.kind==='physical')vals[cfg.fields.indexOf('file_key')]='';
 }
 if(table==='categories'&&(!v.name||!['content','product','exercise','app','resource','bodymap','faceapp','legacy'].includes(v.kind)))fail('Danh mục không hợp lệ');
 if(table!=='categories'&&!['draft','published','archived'].includes(v.status))fail('Trạng thái không hợp lệ');
 const f=cfg.fields;await run(e,'INSERT INTO '+table+'(id,'+f.join(',')+') VALUES('+Array(f.length+1).fill('?').join(',')+') ON CONFLICT(id) DO UPDATE SET '+f.map(n=>n+'=excluded.'+n).join(',')+(table==='categories'?'':',updated=CURRENT_TIMESTAMP'),k,...vals);
 await audit(e,'admin','save',table+':'+k);return J({ok:true,id:k});
}
async function upload(r,e){
 if(!e.MEDIA)fail('Chưa kết nối R2 MEDIA',503);
 const priv=new URL(r.url).searchParams.get('private')==='1',type=r.headers.get('Content-Type')||'',size=Number(r.headers.get('Content-Length')||0);
 if(size>20*1024*1024)fail('Tối đa 20 MB',413);
 const buf=await r.arrayBuffer();if(!buf.byteLength||buf.byteLength>20*1024*1024)fail('Tệp không hợp lệ',413);
 const a=new Uint8Array(buf),magic=new TextDecoder().decode(a.slice(0,12));
 const mime=magic.startsWith('%PDF-')?'application/pdf':magic.startsWith('RIFF')&&magic.slice(8,12)==='WEBP'?'image/webp':a[0]===255&&a[1]===216?'image/jpeg':a[0]===137&&magic.slice(1,4)==='PNG'?'image/png':magic.startsWith('PK')?'application/zip':magic.slice(4,8)==='ftyp'?'video/mp4':a[0]===26&&a[1]===69&&a[2]===223&&a[3]===163?'video/webm':'';
 if(!mime||(!priv&&!mime.startsWith('image/')&&!mime.startsWith('video/')))fail('Định dạng không được hỗ trợ');
 const key=(priv?'private/':'public/')+crypto.randomUUID(),name=text(new URL(r.url).searchParams.get('name'),200)||'tep';
 await e.MEDIA.put(key,buf,{httpMetadata:{contentType:mime},customMetadata:{name}});
 await run(e,'INSERT INTO media_files(key,name,mime,size) VALUES(?,?,?,?)',key,name,mime,buf.byteLength);
 return J({key,url:priv?null:'/media/'+key.slice(7)},201);
}
async function download(r,e,s,code,pid){
 const o=await one(e,"SELECT * FROM orders WHERE code=? AND member_id=? AND status='PAID'",Number(code),s.member_id);if(!o)fail('Không có quyền tải',403);
 const x=JSON.parse(o.items).find(x=>x.id===pid&&x.kind==='digital'&&/^private\//.test(x.file_key));if(!x||!e.MEDIA)fail('Không có tệp',404);
 const obj=await e.MEDIA.get(x.file_key);if(!obj)fail('Tệp đã không còn trên R2',404);
 return new Response(obj.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(obj.customMetadata?.name||(await one(e,'SELECT name FROM media_files WHERE key=?',x.file_key))?.name||'moc-download'),'Cache-Control':'private,no-store'}});
}
async function admin(r,e,p){
 await auth(r,e,'admin');const m=r.method;
 if(p==='/api/admin/seo-audit'&&m==='GET'){
  const internal=path=>new Request(new URL(path,r.url));
  return J(await runSeoAudit(e,{
   origin:siteOrigin(r,e),page:path=>seo(internal(path),e,path),
   admin:()=>e.ASSETS.fetch(internal('/admin.html')),
   catalog:async()=>({content:await published(e),products:await publicProducts(e),affiliate:await affList(e)}),
   settings:()=>settings(e),history:()=>healthHistory(e),
   media:()=>one(e,"SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN size>307200 THEN 1 ELSE 0 END),0) AS over FROM media_files WHERE key LIKE 'public/%' AND mime LIKE 'image/%'"),
   orders:()=>all(e,'SELECT status, COUNT(*) AS count FROM orders GROUP BY status'),
   event:async name=>{try{return JSON.parse((await one(e,'SELECT data FROM settings WHERE id=?','health_event_'+name))?.data||'{}')}catch{return {}}}
  }));
 }
 if(p==='/api/admin/seo-analytics'&&m==='PUT'){
  const b=await body(r,2000),ga=text(b.analytics,30);if(ga&&!/^G-[A-Z0-9]+$/.test(ga))fail('Measurement ID phải là G-...');
  await run(e,"INSERT INTO settings(id,data) VALUES('master',?) ON CONFLICT(id) DO UPDATE SET data=json_set(settings.data,'$.analytics',?),updated=CURRENT_TIMESTAMP",JSON.stringify({analytics:ga}),ga);
  return J({ok:true,analytics:ga});
 }
 if(p==='/api/admin/health'&&m==='GET')return J({services:HEALTH_IDS,history:await healthHistory(e)});
 if(p==='/api/admin/health'&&m==='POST'){
  const b=await body(r,2000),ids=b.service==='all'?HEALTH_IDS:[b.service];
  if(!ids.every(x=>HEALTH_IDS.includes(x)))fail('Dịch vụ không hợp lệ');
  const internal=(path,headers={})=>new Request(new URL(path,r.url),{headers});
  return J(await runHealth(r,e,ids,{
   home:()=>seo(internal('/'),e,'/'),
   catalog:async()=>{const rr=await route(internal('/api/public/catalog'),e);if(!rr.ok)throw Error('Catalog');const c=await rr.json();if(!Array.isArray(c.products)||!Array.isArray(c.content)||!Array.isArray(c.affiliate))throw Error('Catalog');return c},
   googleStart:()=>googleLogin(internal('/api/auth/google/start'),e,'/api/auth/google/start'),
   googleReject:()=>googleLogin(internal('/api/auth/google/callback'),e,'/api/auth/google/callback'),googleCallback,
   affCategories:()=>route(internal('/api/aff/categories',{Authorization:'Bearer '+e.AFF_TOKEN}),e)
  }));
 }

 const match=p.match(/^\/api\/admin\/(content|products|categories)(?:\/([\w-]+))?$/);if(match)return crud(r,e,match[1],match[2]);
 if(p==='/api/admin/dashboard'&&m==='GET'){
 const [content,products,members,orders,aff,visits]=await Promise.all([one(e,"SELECT COUNT(*) n FROM content WHERE status!='archived'"),one(e,"SELECT COUNT(*) n FROM products WHERE status!='archived'"),one(e,"SELECT COUNT(*) n FROM members WHERE status='active'"),one(e,"SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN status='PAID' THEN amount ELSE 0 END),0) revenue, SUM(CASE WHEN status='PAID' THEN 1 ELSE 0 END) paid FROM orders"),affList(e),all(e,'SELECT * FROM visits ORDER BY day DESC LIMIT 30')]);
 return J({content:content.n,products:products.n,members:members.n,orders:orders.n,paid:orders.paid||0,revenue:orders.revenue,aff:aff.length,visits,bindings:{db:!!e.DB,media:!!e.MEDIA,payos:paymentConfigured(e),aff:!!e.AFF_TOKEN,backup:!!e.BACKUP,google:googleReady(e)}})
 }
 if(p==='/api/admin/import-content'&&m==='POST'){const list=await body(r,1000000);if(!Array.isArray(list)||list.length>200)fail('Nhập tối đa 200 bản ghi JSON');let imported=0,skipped=0;for(const x of list){if(!x||!x.id||!x.title){skipped++;continue}const k=id(x.id);if(await one(e,'SELECT id FROM content WHERE id=?',k)){skipped++;continue}const kind=['article','exercise','app','resource'].includes(x.kind)?x.kind:x.method?'exercise':'article';await run(e,'INSERT INTO content(id,kind,title,category,description,body,method,area,status) VALUES(?,?,?,?,?,?,?,?,?)',k,kind,text(x.title,200),text(x.category,100),text(x.description,5000),text(x.body||x.description,100000),text(x.method,100),text(x.area,100),'draft');imported++}return J({imported,skipped})}
 if(p==='/api/admin/settings'){if(m==='GET')return J(await settings(e));if(m==='PUT'){const b=await body(r),previous=await settings(e),ga=text(b.analytics??previous.analytics,30);if(ga&&!/^G-[A-Z0-9]+$/.test(ga))fail('Measurement ID phải là G-...');const verification=text(b.searchConsole??previous.searchConsole,200);if(verification&&!/^[A-Za-z0-9_-]+$/.test(verification))fail('Mã xác minh Search Console không hợp lệ');const v={...previous,title:text(b.title,160),description:text(b.description,300),analytics:ga,searchConsole:verification,ogImage:image(b.ogImage),visual:{}};for(const k of ['banner','studio','face','mama','tea'])if(image(b.visual?.[k]))v.visual[k]=image(b.visual[k]);await run(e,"INSERT INTO settings(id,data) VALUES('master',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=CURRENT_TIMESTAMP",JSON.stringify(v));return J({ok:true})}}
 if(p==='/api/admin/members'&&m==='GET')return J(await all(e,'SELECT id,username,name,status,created FROM members ORDER BY created DESC'));
 if(p==='/api/admin/members'&&m==='PUT'){const b=await body(r);if(!['active','disabled'].includes(b.status))fail('Trạng thái sai');await run(e,'UPDATE members SET status=? WHERE id=?',b.status,id(b.id));if(b.status==='disabled')await run(e,'DELETE FROM sessions WHERE member_id=?',b.id);return J({ok:true})}
 if(p==='/api/admin/orders'&&m==='GET')return J((await all(e,'SELECT o.*,m.username FROM orders o LEFT JOIN members m ON m.id=o.member_id ORDER BY o.created DESC LIMIT 500')).map(o=>({...safeOrder(o),username:o.username,shipping:JSON.parse(o.shipping)})));
 if(p==='/api/admin/orders'&&m==='PUT'){const b=await body(r),o=await one(e,'SELECT * FROM orders WHERE code=?',Number(b.code));if(!o)fail('Không có đơn',404);if(b.action==='reconcile')return J(safeOrder(await reconcile(e,o)));if(b.action==='fulfill'&&o.status==='PAID'){await run(e,"UPDATE orders SET fulfillment='fulfilled' WHERE code=?",o.code);await audit(e,'admin','fulfill',String(o.code));return J({ok:true})}fail('Không thể cập nhật thanh toán thủ công')}
 if(p==='/api/admin/aff'&&m==='GET')return J(await affList(e));
 if(p==='/api/admin/media-health'&&m==='POST'){if(!e.MEDIA)fail('Chưa kết nối R2',503);const k='health/'+crypto.randomUUID();try{await e.MEDIA.put(k,'moc-health');const o=await e.MEDIA.get(k);if(!o||await o.text()!=='moc-health')fail('R2 đọc thất bại',503);}finally{await e.MEDIA.delete(k)}return J({ok:true})}
 if(p==='/api/admin/media'){if(m==='POST')return upload(r,e);if(m==='GET')return J(await all(e,'SELECT * FROM media_files ORDER BY created DESC'))}
 if(p==='/api/admin/audit'&&m==='GET')return J(await all(e,"SELECT * FROM audit WHERE action!='health_check' ORDER BY id DESC LIMIT 200"));
 if(p==='/api/admin/backup'&&m==='GET'){if(!e.BACKUP)fail('Chưa gắn BACKUP R2',503);return J((await e.BACKUP.list({prefix:'snapshots/',limit:100})).objects.filter(x=>x.key.endsWith('/manifest.json')).map(x=>({key:x.key,uploaded:x.uploaded})))}
 if(p==='/api/admin/backup'&&m==='POST')return J(await backup(e));
 fail('Không tìm thấy',404);
}
const TABLES=['settings','affiliate_products','content','categories','members','products','orders','audit','visits','media_files'];
async function backup(e){
 if(!e.BACKUP||!e.MEDIA)fail('Cần R2 BACKUP riêng và MEDIA',503);
 const prefix='snapshots/'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID()+'/';
 const rows={}; // từng bảng xuất đầy đủ, giới hạn an toàn; không bỏ qua dữ liệu
 for(const t of TABLES){const n=(await one(e,'SELECT COUNT(*) n FROM '+t)).n;if(n>10000)fail('Dữ liệu lớn: dùng sao lưu CLI',409);rows[t]=await all(e,'SELECT * FROM '+t)}
 await e.BACKUP.put(prefix+'database.json',JSON.stringify(rows));
 let cursor,files=[],count=0;
 do{const r=await e.MEDIA.list({cursor,limit:50});for(const o of r.objects){if(o.key.startsWith('health/'))continue;if(++count>100)fail('R2 lớn: dùng sao lưu CLI',409);const obj=await e.MEDIA.get(o.key);if(!obj)throw Error('R2 changed');await e.BACKUP.put(prefix+'media/'+o.key,obj.body,{httpMetadata:obj.httpMetadata,customMetadata:obj.customMetadata});files.push({key:o.key,size:o.size})}cursor=r.truncated?r.cursor:undefined}while(cursor);
 await e.BACKUP.put(prefix+'manifest.json',JSON.stringify({version:1,created:new Date().toISOString(),tables:TABLES,files}));return {ok:true,prefix,files:files.length};
}
async function seo(r,e,p){
 const origin=siteOrigin(r,e),s=e.DB?await settings(e):{};
 if(p==='/robots.txt')return new Response('User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /payment-return\nSitemap: '+origin+'/sitemap.xml\n',{headers:{'Content-Type':'text/plain'}});
 if(p==='/sitemap.xml'){const c=e.DB?await published(e):[],pr=e.DB?await publicProducts(e):[],aff=e.DB?await affList(e):[];const paths=['/','/shop','/select','/studio','/library','/bai-viet','/kitchen','/face',...c.map(x=>'/bai/'+encodeURIComponent(x.id)),...pr.map(x=>'/san-pham/'+encodeURIComponent(x.id)),...aff.map(x=>'/moc-select/'+encodeURIComponent(x.id))];return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(x=>'<url><loc>'+esc(origin+x)+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public,max-age=300'}})}
 const detail=p.match(/^\/(bai|san-pham|moc-select)\/([\w-]+)$/);
 if(/^\/(bai|san-pham|moc-select)\//.test(p)&&!detail)return new Response('Không tìm thấy',{status:404});
 let record=null;if(detail&&e.DB){record=detail[1]==='bai'?(await published(e)).find(x=>x.id===detail[2]):(detail[1]==='san-pham'?await publicProducts(e):await affList(e)).find(x=>x.id===detail[2]);if(!record)return new Response('Không tìm thấy',{status:404})}
 const title=record?.title||record?.name||({ '/shop':'Mộc Shop','/select':'Mộc Select','/studio':'Mộc Studio','/library':'Thư viện Mộc Dưỡng','/bai-viet':'Bài viết Mộc Dưỡng','/kitchen':'Mộc Bếp','/face':'Dưỡng nhan'})[p]||s.title||'Mộc Dưỡng · Hiểu cơ thể – Yêu bản thân';
 const desc=record?.description||s.description||'Khám phá dưỡng sinh, chăm sóc bản thân và sống thuận tự nhiên cùng Mộc.';
 const canonical=origin+p,verification=p==='/'&&/^[A-Za-z0-9_-]{1,200}$/.test(s.searchConsole||'')?'<meta name="google-site-verification" content="'+esc(s.searchConsole)+'">':'',metadata=verification+(p==='/payment-return'?'<meta name="robots" content="noindex,nofollow">':'')+'<meta name="description" content="'+esc(desc)+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:image" content="'+esc(new URL(record?.image||s.ogImage||'/assets/hero.webp',origin).href)+'">';
 const ld=record?{'@context':'https://schema.org','@type':detail[1]==='bai'?'Article':detail[1]==='san-pham'?'Product':'WebPage',name:title,description:desc,url:canonical,...(detail[1]==='san-pham'?{offers:{'@type':'Offer',price:record.price,priceCurrency:'VND'}}:detail[1]==='bai'?{headline:title}:{})}:{'@context':'https://schema.org','@type':'WebSite',name:'Mộc Dưỡng',url:origin};
 const a=await e.ASSETS.fetch(new Request(origin+'/index.html'));if(!a.ok)return new Response('Chưa tải được website',{status:503});let html=await a.text();
 html=html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(title)+'</title>'+metadata+'<script type="application/ld+json">'+JSON.stringify(ld).replace(/</g,'\\u003c')+'</script>');
 const plain=v=>String(v??'').replace(/^MOC_RICH_V1:/,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
 const summary=v=>{const x=plain(v);return x.length>150?x.slice(0,150)+'…':x};
 const linkCard=(x,type)=>'<article><h2><a href="/'+type+'/'+encodeURIComponent(x.id)+'">'+esc(x.title||x.name)+'</a></h2><p>'+esc(summary(x.description))+'</p></article>';
 let initial='';
 if(record){const type=detail[1];initial='<article><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p>'+(type==='san-pham'?'<p>Giá: '+esc(record.price)+' VNĐ</p>':'')+'<p>'+esc(plain(type==='bai'?record.body:record.details))+'</p><p><a href="'+(type==='bai'?'/bai-viet':type==='moc-select'?'/select':'/shop')+'">Xem thêm</a></p></article>'}
 else if(e.DB&&['/','/bai-viet','/library','/shop','/select'].includes(p)){
  const c=!['/shop','/select'].includes(p)?await published(e):[],pr=p==='/'||p==='/shop'?await publicProducts(e):[],articles=c.filter(x=>!x.kind||x.kind==='article');
  initial='<h1>'+esc(title)+'</h1>';
  if(!['/shop','/select'].includes(p))initial+='<section><h2>Bài viết</h2>'+(p==='/'?articles.slice(0,4):p==='/bai-viet'?articles:c).map(x=>linkCard(x,'bai')).join('')+(p==='/'?'<a href="/bai-viet">Xem tất cả bài viết</a>':'')+'</section>';
  if(p==='/'||p==='/shop')initial+='<section><h2>Mộc Shop</h2>'+(p==='/'?pr.slice(0,4):pr).map(x=>linkCard(x,'san-pham')).join('')+(p==='/'?'<a href="/shop">Xem tất cả sản phẩm</a>':'')+'</section>';
  if(p==='/'||p==='/select'){const aff=await affList(e);initial+='<section><h2>Mộc Select</h2>'+(p==='/'?aff.slice(0,4):aff).map(x=>linkCard(x,'moc-select')).join('')+(p==='/'?'<a href="/select">Xem tất cả Mộc Select</a>':'')+'</section>'}
 }
 if(initial)html=html.replace('<main id="app"></main>',()=>'<main id="app">'+initial+'</main>');
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
}
async function route(r,e,ctx){
 const u=new URL(r.url),p=u.pathname,m=r.method;
 if(p==='/api/health')return J({ok:true,db:!!e.DB,media:!!e.MEDIA,admin:!!e.ADMIN_PASSWORD,payos:paymentConfigured(e),aff:!!e.AFF_TOKEN,backup:!!e.BACKUP,google:googleReady(e)});
 if(p.startsWith('/media/')){if(!e.MEDIA)fail('Chưa kết nối R2',503);if(!/^\/media\/[\w-]+$/.test(p))fail('Không tìm thấy',404);const o=await e.MEDIA.get('public/'+p.slice(7));if(!o)fail('Không có ảnh',404);return new Response(o.body,{headers:{'Content-Type':o.httpMetadata?.contentType||'application/octet-stream','Cache-Control':'public,max-age=31536000,immutable'}})}
 if(!p.startsWith('/api/')){if(p==='/admin'){return Response.redirect(u.origin+'/admin.html',302)}if(p==='/'||['/shop','/select','/studio','/library','/bai-viet','/kitchen','/face','/payment-return','/sitemap.xml','/robots.txt'].includes(p)||/^\/(bai|san-pham|moc-select)\//.test(p))return seo(r,e,p);return e.ASSETS.fetch(r)}
 requireDB(e);
 if(m==='GET'&&['/api/auth/google/start','/api/auth/google/callback'].includes(p))return googleLogin(r,e,p);
 if(p==='/api/payments/webhook'&&m==='POST')return webhook(r,e);
 if(p==='/api/aff/categories'&&m==='GET'){if(!token(r,e.AFF_TOKEN))fail('Unauthorized',401);return J(categories)}
 if(p==='/api/aff/products'&&m==='POST'){
 if(!token(r,e.AFF_TOKEN))fail('Unauthorized',401);const b=await body(r),k=id(b.id);
 if(b.hidden||b.status==='hidden'){await run(e,'DELETE FROM affiliate_products WHERE id=?',k);await healthEvent(e,'aff');return J({ok:true})}
 const x=affRow(b);if(!x)fail('Sản phẩm hoặc danh mục Mộc không hợp lệ');await run(e,'INSERT INTO affiliate_products(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=CURRENT_TIMESTAMP',k,JSON.stringify(x));await healthEvent(e,'aff');return J({ok:true})}
 if(p==='/api/public/moc'&&m==='GET')return J(await affList(e));
 if(p==='/api/public/catalog'&&m==='GET'){const s=await settings(e),legacy=await one(e,"SELECT data FROM settings WHERE id='public'");let visual={};try{visual=JSON.parse(legacy?.data||'{}').visual||{}}catch{}return J({content:await published(e),products:await publicProducts(e),affiliate:await affList(e),settings:{...s,visual:{...visual,...s.visual}},categories:await all(e,'SELECT * FROM categories'),paymentReady:paymentConfigured(e)})}
 if(p==='/api/settings'&&m==='GET'){const a=await one(e,"SELECT data FROM settings WHERE id='public'");return J(a?JSON.parse(a.data):{})}
 if(p==='/api/settings'&&m==='PUT'&&token(r,e.ADMIN_PASSWORD)){const b=await body(r,1000000);if(!Array.isArray(b.content)||!b.visual)fail('Không hợp lệ');await run(e,"INSERT INTO settings(id,data) VALUES('public',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=CURRENT_TIMESTAMP",JSON.stringify({content:b.content.filter(x=>x.status==='published'),visual:b.visual}));return J({ok:true})}
 csrf(r);
 if(p==='/api/admin/login'&&m==='POST')return login(r,e,'admin');
 if(p==='/api/member/register'&&m==='POST')return login(r,e,'member',true);
 if(p==='/api/member/login'&&m==='POST')return login(r,e,'member');
 if(p==='/api/logout'&&m==='POST'){if(cookie(r))await run(e,'DELETE FROM sessions WHERE hash=?',await hash(cookie(r)));return J({ok:true},200,{'Set-Cookie':'moc_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'})}
 if(p==='/api/session'&&m==='GET'){const s=await session(r,e);return J(s?{role:s.role,name:s.member_id?(await one(e,'SELECT name FROM members WHERE id=?',s.member_id))?.name:'Admin'}:{role:null})}
 if(p.startsWith('/api/admin/'))return admin(r,e,p);
 if(p==='/api/visits'&&m==='POST'){await run(e,'INSERT INTO visits(day,views) VALUES(date(\'now\'),1) ON CONFLICT(day) DO UPDATE SET views=views+1');return J({ok:true})}
 if(p==='/api/orders'&&m==='POST')return checkout(r,e,await auth(r,e,'member'));
 if(p==='/api/orders'&&m==='GET'){const s=await auth(r,e,'member');return J((await all(e,'SELECT * FROM orders WHERE member_id=? ORDER BY created DESC LIMIT 100',s.member_id)).map(safeOrder))}
 const order=p.match(/^\/api\/orders\/(\d+)(?:\/download\/([\w-]+))?$/);if(order){const s=await auth(r,e,'member');if(order[2]&&m==='GET')return download(r,e,s,order[1],order[2]);if(m==='GET'||m==='POST'){let o=await one(e,'SELECT * FROM orders WHERE code=? AND member_id=?',Number(order[1]),s.member_id);if(!o)fail('Không có đơn',404);if(m==='POST'&&paymentConfigured(e))o=await reconcile(e,o);return J(safeOrder(o))}}
 fail('Không tìm thấy',404);
}
export default {async fetch(r,e,ctx){let res;try{res=await route(r,e,ctx)}catch(x){if(!x.status)console.error('Moc API:',x.name);res=J({error:x.status?x.message:'Lỗi hệ thống; kiểm tra DB, R2 hoặc kết nối'},x.status||500)}
 if(res.status===500)await healthError500(e);
 const h=new Headers(res.headers);if(/^\/(?:admin(?:\.html)?(?:\/|$)|api\/|payment-return(?:\/|$))/.test(new URL(r.url).pathname))h.set('X-Robots-Tag','noindex, nofollow');h.set('X-Content-Type-Options','nosniff');h.set('X-Frame-Options','DENY');h.set('Referrer-Policy','strict-origin-when-cross-origin');h.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');h.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h})},
 async scheduled(event,e,ctx){ctx.waitUntil((async()=>{if(e.DB){await run(e,'DELETE FROM sessions WHERE expires<?',Date.now());await run(e,'DELETE FROM attempts WHERE at<?',Date.now()-86400000)}if(e.BACKUP&&e.MEDIA)await backup(e)})())}}
