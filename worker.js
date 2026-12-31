import {launchGate} from './launch-gate.js';
import {physical,physicalWebhook,reconcileExpiredPhysical,PHYSICAL_PREFIX} from './src/physical.js';
import {publicMedia,uploadMedia} from './src/media.js';
import {artPage} from './src/art-pages.js';
import {webHealth} from './src/web-health.js';
import {readers} from './src/readers.js';
import {commerce,saleCandidate,isFree} from './src/commerce.js';
import{ensureSchema}from'./src/db.js';
import{aff}from'./src/aff.js';
import {normalizeCatalog} from './public/catalog.js';
import {publicPages} from './src/public-pages.js';
import {contentAPI,CONTENT_KINDS,cleanObject} from './src/records.js';
const kinds=['ebooks','classics','posts','books','products','tests','resources','categories','menus','sections','modules','journeys','library','planner','settings','videos','art','artcategories'];
const json=(x,status=200,headers={})=>Response.json(x,{status,headers:{'Cache-Control':'no-store',...headers}});
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const cookie=(r,n)=>r.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(n+'='))?.slice(n.length+1);
async function auth(r,e){let t=cookie(r,'mom_admin');return t&&await e.DB.prepare('SELECT token FROM sessions WHERE token=? AND expires>?').bind(await digest(t),Date.now()).first();}
function clean(kind,d){if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Dữ liệu không hợp lệ');if(JSON.stringify(d).length>500000)throw Error('Nội dung quá lớn');return d;}
const originalWorker = {async scheduled(event,e,ctx){ctx.waitUntil(reconcileExpiredPhysical(e));},async fetch(r,e){const u=new URL(r.url),p=u.pathname;try{
if(e.SITE_MODE!=='public'&&!((p==='/api/commerce/webhook'&&r.method==='POST')||p.startsWith('/api/aff/'))){const g=await launchGate(r,e,'Mi on Mind','Đọc sâu hơn – Hiểu mình hơn.','#795687');if(g)return g;}

if(p.startsWith('/media/'))return await publicMedia(r,e);
if(p==='/nghe-thuat'||p.startsWith('/nghe-thuat/'))return await artPage(r,e);
if(!p.startsWith('/api/')){const page=await publicPages(r,e);return page||e.ASSETS.fetch(r);}
if(!['/api/health','/api/admin/health'].includes(p)&&e.DB){try{await ensureSchema(e.DB)}catch(err){console.error('schema',err.message);return json({error:'D1 chưa có cấu trúc an toàn V5; dừng thao tác để bảo vệ dữ liệu. Kiểm tra Web Health.'},503)}}
if(p.startsWith('/api/aff/'))return await aff(r,e,p);
if(p==='/api/commerce/webhook'&&r.method==='POST'){const body=await r.clone().json();if(Number(body?.data?.orderCode)>=PHYSICAL_PREFIX)return await physicalWebhook(r,e);return await commerce(r,e,p,auth);}
if(r.method!=='GET'&&r.headers.get('Origin')!==u.origin)return json({error:'Origin không hợp lệ'},403);
if(p.startsWith('/api/reader/'))return await readers(r,e,p);
if(p==='/api/health'&&r.method==='GET')return await webHealth(r,e);
if(p.startsWith('/api/health/'))return json({error:'Endpoint đã ngừng sử dụng'},410);
if(p.startsWith('/api/physical/'))return await physical(r,e,p,auth);
if(p.startsWith('/api/commerce/'))return await commerce(r,e,p,auth);
if(p==='/api/login'&&r.method==='POST'){const d=await r.json();if(!e.ADMIN_PASSWORD||e.ADMIN_PASSWORD.length<16)return json({error:'Chưa cấu hình ADMIN_PASSWORD tối thiểu 16 ký tự'},503);if(await digest(String(d.password))!==await digest(e.ADMIN_PASSWORD))return json({error:'Sai mật khẩu'},401);const t=random();await e.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(Date.now()).run();await e.DB.prepare('INSERT INTO sessions VALUES (?,?)').bind(await digest(t),Date.now()+86400000).run();return json({ok:true},200,{'Set-Cookie':`mom_admin=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400`});}
if(p==='/api/public'){const rows=(await e.DB.prepare('SELECT kind,id,data FROM records').all()).results;const out={};for(const x of rows){let d=JSON.parse(x.data);if(x.kind==='health')continue;if(x.kind==='products'||x.kind==='books')d=normalizeCatalog(d,x.kind);if(['ebooks','classics','resources'].includes(x.kind)){const source=d;d=Object.fromEntries(['title','description','author','content','image','price','preview','source','status','category'].map(k=>[k,source[k]]));d.available=saleCandidate(e,source);d.free=isFree(source)&&typeof source.fullKey==='string'&&!!source.fullKey;if(d.free)delete d.preview;}if(d.status==='published'&&!(x.kind==='journeys'&&d.premium)&&x.kind!=='planner'&&x.kind!=='settings')(out[x.kind]??=[]).push({...d,id:x.id,recordKind:x.kind});}return Response.json(out,{headers:{'Cache-Control':'public,max-age=60'}});}
if(p==='/api/event'&&r.method==='POST'){const d=await r.json();if(!['click','test','view'].includes(d.kind)||!/^[\w-]{1,100}$/.test(d.id))return json({error:'Invalid'},400);await e.DB.prepare('INSERT INTO metrics VALUES (?,?,?,1) ON CONFLICT(day,kind,id) DO UPDATE SET n=n+1').bind(new Date().toISOString().slice(0,10),d.kind,d.id).run();return json({ok:true});}
if(!await auth(r,e))return json({error:'Cần đăng nhập'},401);
if(p==='/api/admin/health'&&r.method==='GET')return await webHealth(r,e,true);
if(p==='/api/logout'){await e.DB.prepare('DELETE FROM sessions WHERE token=?').bind(await digest(cookie(r,'mom_admin'))).run();return json({ok:true},200,{'Set-Cookie':'mom_admin=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict'});}
if(p==='/api/upload'&&r.method==='POST')return await uploadMedia(r,e);
if(p==='/api/admin/members'&&r.method==='GET')return json((await e.DB.prepare("SELECT u.name,u.email,p.created,p.last_login,COUNT(o.code) orders,COALESCE(SUM(o.amount),0) spent,GROUP_CONCAT(o.title,'; ') books FROM reader_users u LEFT JOIN reader_profiles p ON p.sub=u.sub LEFT JOIN reader_orders a ON a.sub=u.sub LEFT JOIN ebook_orders o ON o.code=a.code AND o.status='PAID' GROUP BY u.sub ORDER BY p.created DESC").all()).results);
if(p==='/api/metrics')return json((await e.DB.prepare('SELECT * FROM metrics ORDER BY day DESC LIMIT 500').all()).results);
if(p==='/api/backup')return json({version:2,records:(await e.DB.prepare('SELECT kind,id,data FROM records').all()).results,revisions:(await e.DB.prepare('SELECT * FROM record_revisions').all()).results,drafts:(await e.DB.prepare('SELECT * FROM record_drafts').all()).results,orders:(await e.DB.prepare('SELECT code,title,amount,filekey,status,created,bookid FROM ebook_orders').all()).results,owners:(await e.DB.prepare('SELECT code,sub FROM reader_orders').all()).results,readers:(await e.DB.prepare('SELECT sub,email,name FROM reader_users').all()).results,orderKinds:(await e.DB.prepare('SELECT * FROM ebook_order_kinds').all()).results});
if(p==='/api/restore'&&r.method==='POST'){
 const b=await r.json();if(![1,2].includes(b.version)||!Array.isArray(b.records)||b.records.length>500)return json({error:'Backup không hợp lệ (tối đa 500 bản ghi nội dung)'},400);
 // Import missing content only. Financial/ownership rows from a user-editable JSON file are never imported.
 const stm=b.records.map(x=>{if((!CONTENT_KINDS.includes(x.kind)&&x.kind!=='health')||!/^\w[\w-]{0,99}$/.test(x.id))throw Error('Invalid record');return e.DB.prepare('INSERT INTO records(kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO NOTHING').bind(x.kind,x.id,JSON.stringify(cleanObject(JSON.parse(x.data))));});
 const results=stm.length?await e.DB.batch(stm):[];
 const inserted=results.reduce((n,x)=>n+Number(x?.meta?.changes??x?.changes??0),0);
 return json({ok:true,inserted,skipped:stm.length-inserted,note:'Chỉ nhập nội dung thiếu. Không ghi đè bản ghi, đơn hàng hay quyền sở hữu. Khôi phục D1/R2 toàn hệ thống bằng bản sao lưu Cloudflare.'});
}
if(p.startsWith('/api/records/')||p.startsWith('/api/admin/content/')){const response=await contentAPI(r,e,p);if(response)return response;}
return json({error:'Không tìm thấy'},404);
}catch(err){console.error(p,err.message);return json({error:'Không xử lý được yêu cầu'},400);}}};

export default {...originalWorker,async fetch(r,e,ctx){const res=await originalWorker.fetch(r,e,ctx);if(e.SITE_MODE==='public')return res;const h=new Headers(res.headers);h.set('Cache-Control','no-store');h.set('X-Robots-Tag','noindex, nofollow');return new Response(res.body,{status:res.status,headers:h});}};
