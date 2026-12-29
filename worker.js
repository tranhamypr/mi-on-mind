import {webHealth} from './src/web-health.js';
import {readers} from './src/readers.js';
import {commerce} from './src/commerce.js';
import{aff}from'./src/aff.js';
const kinds=['ebooks','classics','posts','books','products','tests','resources','categories','menus','sections','modules','journeys','library','planner','settings'];
const json=(x,status=200,headers={})=>Response.json(x,{status,headers:{'Cache-Control':'no-store',...headers}});
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const cookie=(r,n)=>r.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(n+'='))?.slice(n.length+1);
async function auth(r,e){let t=cookie(r,'mom_admin');return t&&await e.DB.prepare('SELECT token FROM sessions WHERE token=? AND expires>?').bind(await digest(t),Date.now()).first();}
function clean(kind,d){if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Dữ liệu không hợp lệ');if(JSON.stringify(d).length>500000)throw Error('Nội dung quá lớn');return d;}
export default {async fetch(r,e){const u=new URL(r.url),p=u.pathname;try{
if(p.startsWith('/media/')){const m=await e.DB.prepare('SELECT mime,body FROM media WHERE id=?').bind(p.slice(7)).first();return m?new Response(new Uint8Array(m.body),{headers:{'Content-Type':m.mime,'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400','Content-Disposition':m.mime==='application/pdf'?'attachment':'inline'}}):new Response('Not found',{status:404});}
if(!p.startsWith('/api/'))return e.ASSETS.fetch(r);
if(p.startsWith('/api/aff/'))return await aff(r,e,p);
if(r.method!=='GET'&&r.headers.get('Origin')!==u.origin)return json({error:'Origin không hợp lệ'},403);
if(p.startsWith('/api/reader/'))return await readers(r,e,p);
if(p==='/api/health'&&r.method==='GET')return await webHealth(r,e);
if(p.startsWith('/api/health/'))return json({error:'Endpoint đã ngừng sử dụng'},410);
if(p.startsWith('/api/commerce/'))return await commerce(r,e,p,auth);
if(p==='/api/login'&&r.method==='POST'){const d=await r.json();if(!e.ADMIN_PASSWORD||e.ADMIN_PASSWORD.length<16)return json({error:'Chưa cấu hình ADMIN_PASSWORD tối thiểu 16 ký tự'},503);if(await digest(String(d.password))!==await digest(e.ADMIN_PASSWORD))return json({error:'Sai mật khẩu'},401);const t=random();await e.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(Date.now()).run();await e.DB.prepare('INSERT INTO sessions VALUES (?,?)').bind(await digest(t),Date.now()+86400000).run();return json({ok:true},200,{'Set-Cookie':`mom_admin=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400`});}
if(p==='/api/public'){const rows=(await e.DB.prepare('SELECT kind,id,data FROM records').all()).results;const out={};for(const x of rows){let d=JSON.parse(x.data);if(x.kind==='health')continue;if(['ebooks','classics'].includes(x.kind)){const source=d;d=Object.fromEntries(['title','description','author','content','image','price','preview','source','status','category'].map(k=>[k,source[k]]));d.available=!!(source.fullKey&&e.EBOOKS&&e.PAYOS_CLIENT_ID&&e.PAYOS_API_KEY&&e.PAYOS_CHECKSUM_KEY&&e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET&&e.GOOGLE_REDIRECT_URI);}if(d.status==='published'&&!(x.kind==='journeys'&&d.premium)&&x.kind!=='planner'&&x.kind!=='settings')(out[x.kind]??=[]).push({...d,id:x.id});}return Response.json(out,{headers:{'Cache-Control':'public,max-age=60'}});}
if(p==='/api/event'&&r.method==='POST'){const d=await r.json();if(!['click','test','view'].includes(d.kind)||!/^[\w-]{1,100}$/.test(d.id))return json({error:'Invalid'},400);await e.DB.prepare('INSERT INTO metrics VALUES (?,?,?,1) ON CONFLICT(day,kind,id) DO UPDATE SET n=n+1').bind(new Date().toISOString().slice(0,10),d.kind,d.id).run();return json({ok:true});}
if(!await auth(r,e))return json({error:'Cần đăng nhập'},401);
if(p==='/api/admin/health'&&r.method==='GET')return await webHealth(r,e,true);
if(p==='/api/logout'){await e.DB.prepare('DELETE FROM sessions WHERE token=?').bind(await digest(cookie(r,'mom_admin'))).run();return json({ok:true},200,{'Set-Cookie':'mom_admin=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict'});}
if(p==='/api/upload'&&r.method==='POST'){const f=(await r.formData()).get('file');if(!f||f.size>900000||!['image/png','image/jpeg','image/webp','application/pdf'].includes(f.type))return json({error:'Chỉ PNG/JPG/WebP/PDF dưới 900 KB'},400);const id=crypto.randomUUID();await e.DB.prepare('INSERT INTO media VALUES (?,?,?)').bind(id,f.type,await f.arrayBuffer()).run();return json({url:'/media/'+id});}
if(p==='/api/metrics')return json((await e.DB.prepare('SELECT * FROM metrics ORDER BY day DESC LIMIT 500').all()).results);
if(p==='/api/backup')return json({version:1,records:(await e.DB.prepare('SELECT kind,id,data FROM records').all()).results});
if(p==='/api/restore'&&r.method==='POST'){const b=await r.json();if(b.version!==1||!Array.isArray(b.records)||b.records.length>500)return json({error:'Backup không hợp lệ (tối đa 500 bản ghi)'},400);const stm=b.records.map(x=>{if((!kinds.includes(x.kind)&&x.kind!=='health')||!x.id)throw Error('Invalid record');return e.DB.prepare('INSERT OR REPLACE INTO records(kind,id,data) VALUES (?,?,?)').bind(x.kind,x.id,JSON.stringify(clean(x.kind,JSON.parse(x.data))));});if(stm.length)await e.DB.batch(stm);return json({ok:true});}
const m=p.match(/^\/api\/records\/([a-z]+)(?:\/([\w-]+))?$/);if(m&&kinds.includes(m[1])){const [,k,id]=m;if(r.method==='GET')return json((await e.DB.prepare('SELECT id,data FROM records WHERE kind=? ORDER BY updated DESC').bind(k).all()).results.map(x=>({...JSON.parse(x.data),id:x.id})));if(r.method==='DELETE'&&id){await e.DB.prepare('DELETE FROM records WHERE kind=? AND id=?').bind(k,id).run();return json({ok:true});}if(r.method==='POST'){const d=clean(k,await r.json());const key=id||crypto.randomUUID();await e.DB.prepare('INSERT OR REPLACE INTO records(kind,id,data) VALUES (?,?,?)').bind(k,key,JSON.stringify(d)).run();return json({id:key});}}
return json({error:'Không tìm thấy'},404);
}catch(err){return json({error:'Không xử lý được yêu cầu'},400);}}};
