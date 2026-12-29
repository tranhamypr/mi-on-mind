// Diagnostics are admin-only; never create orders, change business data or expose secrets.
import {paymentConfigured,payos,validProviderOrder} from './payos.js';
export const HEALTH_IDS=['website','db','media','admin','google','payos','webhook','aff','backup','shop','studio','bodymap'];
const HOUR=3600000, DAY=24*HOUR;
const result=(status,detail,action='')=>({status,detail,action});
const ok=(detail)=>result('ok',detail);
const warn=(detail,action)=>result('warning',detail,action);
const bad=(detail,action)=>result('error',detail,action);
const pending=(detail,action)=>result('untested',detail,action);
const utc=v=>{if(!v)return null;const s=String(v);const n=Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s)?s.replace(' ','T')+'Z':s);return Number.isFinite(n)?n:null};
const stamp=v=>{const n=utc(v);return n===null?'Chưa ghi nhận':new Date(n).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})};
const age=v=>{const n=utc(v);return n===null?Infinity:Date.now()-n};
const tables=['settings','affiliate_products','content','categories','members','sessions','attempts','products','orders','audit','visits','media_files'];
const schema={
 settings:['id','data','updated'], affiliate_products:['id','data','updated'],
 content:['id','kind','title','category','description','body','method','area','image','url','status','blocks','note','minutes','updated'],
 categories:['id','name','kind'], members:['id','username','name','salt','password_hash','status','created'],
 sessions:['hash','role','member_id','expires'], attempts:['ip','at'],
 products:['id','name','category','description','price','image','kind','file_key','status','featured','created','updated','sku','stock','list_price','gallery','details'],
 orders:['code','member_id','request_id','amount','status','payment_link_id','checkout_url','items','shipping','fulfillment','paid_at','created','updated'],
 audit:['id','actor','action','target','created'], visits:['day','views'], media_files:['key','name','mime','size','created']
};
export async function healthEvent(e,name){
 // Best effort telemetry: an unavailable log must never block authentication, webhooks or AFF synchronization.
 if(!['google','webhook','aff'].includes(name))return;
 try{
  const at=new Date().toISOString();
  if(name==='webhook')await e.DB.prepare("INSERT INTO settings(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=json_set(settings.data,'$.at',?,'$.count',COALESCE(json_extract(settings.data,'$.count'),0)+1),updated=CURRENT_TIMESTAMP").bind('health_event_'+name,JSON.stringify({at,count:1}),at).run();
  else await e.DB.prepare("INSERT INTO settings(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=CURRENT_TIMESTAMP").bind('health_event_'+name,JSON.stringify({at})).run();
 }catch{}

}
export async function healthError500(e){
 if(!e.DB)return;
 try{const at=new Date().toISOString();await e.DB.prepare("INSERT INTO settings(id,data) VALUES('health_event_500',?) ON CONFLICT(id) DO UPDATE SET data=json_set(settings.data,'$.at',?,'$.count',COALESCE(json_extract(settings.data,'$.count'),0)+1),updated=CURRENT_TIMESTAMP").bind(JSON.stringify({at,count:1}),at).run()}catch{}
}
export async function healthHistory(e){
 const {results}=await e.DB.prepare("SELECT target FROM audit WHERE action='health_check' AND actor='system-health' ORDER BY id DESC LIMIT 20").all();
 return results.flatMap(x=>{try{const v=JSON.parse(x.target);return Array.isArray(v.checks)?[v]:[]}catch{return []}});
}
const guidance={
 website:'Kiểm tra lần deploy gần nhất, thư mục public và Worker.',
 db:'Kiểm tra binding DB và các migration đã áp dụng; không chạy lại schema.sql trên D1 thật.',
 media:'Kiểm tra binding MEDIA, quyền R2 và nhật ký Worker.',
 admin:'Kiểm tra ADMIN_PASSWORD và đăng nhập Admin lại.',
 google:'Kiểm tra Google OAuth Client, hai Secrets và URI callback trong Google Cloud.',
 payos:'Kiểm tra kênh payOS, các Secrets và đơn đã tạo.',
 webhook:'Kiểm tra webhook tại payOS: /api/payments/webhook; thử một giao dịch thật giá trị nhỏ khi sẵn sàng.',
 aff:'Kiểm tra MOC_URL, MOC_TOKEN bên AFF MASTER và gửi thử một sản phẩm thật.',
 backup:'Kiểm tra binding BACKUP, Cron và mục Sao lưu.',
 shop:'Kiểm tra API catalog, bảng products/orders và dữ liệu sản phẩm.',
 studio:'Kiểm tra dữ liệu app đã xuất bản và đường dẫn ứng dụng.',
 bodymap:'Kiểm tra nội dung đã xuất bản, vùng cơ thể và sản phẩm liên kết.'
};
export async function runHealth(r,e,idList,d){
 const start=Date.now();
 const q=(sql,...args)=>e.DB.prepare(sql).bind(...args);
 const first=(sql,...args)=>q(sql,...args).first();
 const all=async(sql,...args)=>(await q(sql,...args).all()).results;
 const event=async name=>{try{return JSON.parse((await first('SELECT data FROM settings WHERE id=?','health_event_'+name))?.data||'{}').at}catch{return null}};
 let catalogPromise;
 const catalog=()=>catalogPromise??=d.catalog();
 const asset=async(path,marker)=>{if(!e.ASSETS)throw Error('ASSETS');const res=await e.ASSETS.fetch(new Request(new URL(path,r.url)));if(!res.ok||!(await res.text()).includes(marker))throw Error('Asset')};
 const checks={
 website:async()=>{const res=await d.home();if(!res.ok||!(await res.text()).includes('id="app"'))return bad('Worker không trả trang chủ hợp lệ.',guidance.website);await asset('/bootstrap.js','MOC_CATALOG');return ok('Worker dựng được HTML trang chủ; đọc được bootstrap.js. Chưa đo tốc độ tải toàn trang từ Internet.')},
 db:async()=>{if(!e.DB)return bad('Thiếu DB.',guidance.db);await first('SELECT 1 AS ok');const missing=[];for(const t of tables){const cols=new Set((await all('PRAGMA table_info('+t+')')).map(x=>x.name));for(const col of schema[t])if(!cols.has(col))missing.push(t+'.'+col)}return missing.length?bad('Thiếu: '+missing.join(', '),guidance.db):ok('Đọc D1 thành công; đủ 12 bảng và toàn bộ cột đang sử dụng.')},
 media:async()=>{if(!e.MEDIA)return bad('Thiếu binding MEDIA.',guidance.media);const key='health/'+crypto.randomUUID(), value=crypto.randomUUID();try{await e.MEDIA.put(key,value);const o=await e.MEDIA.get(key);if(!o||await o.text()!==value)throw Error('Mismatch')}finally{await e.MEDIA.delete(key)}if(await e.MEDIA.head(key))throw Error('Delete');return ok('Đã ghi, đọc đúng nội dung và xóa tệp thử trong health/. Không chạm media thật.')},
 admin:async()=>{if(typeof e.ADMIN_PASSWORD!=='string'||e.ADMIN_PASSWORD.length<16)return bad('ADMIN_PASSWORD thiếu hoặc chưa đủ 16 ký tự.',guidance.admin);await asset('/admin.html','id="screen"');await asset('/admin.js','loadPage');return ok('Phiên Admin hiện tại đã được xác thực; đọc được tài nguyên Admin. Không thử mật khẩu.')},
 google:async()=>{if(!e.GOOGLE_CLIENT_ID||!e.GOOGLE_CLIENT_SECRET)return bad('Thiếu cấu hình Google OAuth.',guidance.google);const a=await d.googleStart(),loc=new URL(a.headers.get('Location'));if(a.status!==302||loc.origin!=='https://accounts.google.com'||loc.searchParams.get('redirect_uri')!==d.googleCallback||!loc.searchParams.get('state')||!loc.searchParams.get('code_challenge'))return bad('Luồng khởi tạo OAuth không hợp lệ.',guidance.google);
 const reject=await d.googleReject();if(reject.status!==303||!new URL(reject.headers.get('Location')).searchParams.has('google_error'))return bad('Callback không từ chối yêu cầu thiếu state/code.',guidance.google);const res=await fetch('https://accounts.google.com/.well-known/openid-configuration',{signal:AbortSignal.timeout(8000),redirect:'error'});if(!res.ok)return bad('Google discovery không phản hồi thành công.',guidance.google);const doc=await res.json();if(doc.issuer!=='https://accounts.google.com'||!doc.token_endpoint)return bad('Google discovery trả dữ liệu không hợp lệ.',guidance.google);const last=await event('google');return age(last)<=7*DAY?ok('Google discovery, OAuth start và kiểm tra từ chối callback sai hợp lệ; đăng nhập thành công gần nhất: '+stamp(last)+'.'):warn('Google discovery, OAuth start và kiểm tra từ chối callback sai hợp lệ; chưa có đăng nhập thành công trong 7 ngày được ghi nhận: '+stamp(last)+'. Chưa xác minh Client Secret/redirect đã đăng ký.', 'Mở /#account, thử đăng nhập Google; sau đó kiểm tra lại.')},
 payos:async()=>{if(!paymentConfigured(e))return bad('Thiếu cấu hình payOS.',guidance.payos);const o=await first("SELECT code,amount,payment_link_id FROM orders WHERE payment_link_id IS NOT NULL AND payment_link_id!='' ORDER BY created DESC LIMIT 1");if(!o)return pending('Đã cấu hình. Chưa có đơn có payment_link_id để gọi GET kiểm tra.',guidance.payos);const p=await payos(e,'/'+o.code);if(!validProviderOrder(o,p))return bad('Phản hồi payOS không khớp đơn lưu trong D1.',guidance.payos);return ok('GET đơn có sẵn thành công; chữ ký, mã đơn và số tiền khớp. Không tạo đơn, không đổi trạng thái.')},
 webhook:async()=>{if(!paymentConfigured(e))return bad('Thiếu cấu hình xác thực webhook.',guidance.webhook);const last=await event('webhook');return age(last)<=7*DAY?ok('Ghi nhận webhook đơn thật đã xác thực và đối soát: '+stamp(last)+'.'):pending('Endpoint nhận webhook có trong mã nguồn. Lần xử lý đơn thật ghi nhận: '+stamp(last)+'. Chưa xác minh việc payOS gửi tới endpoint hiện tại.',guidance.webhook)},
 aff:async()=>{if(!e.AFF_TOKEN)return bad('Thiếu AFF_TOKEN.',guidance.aff);const res=await d.affCategories();if(!res.ok||!Array.isArray(await res.json()))return bad('API tiếp nhận danh mục AFF lỗi.',guidance.aff);const c=await catalog(),last=await event('aff');const detail='API nhận danh mục xác thực thành công; '+c.affiliate.length+' sản phẩm AFF công khai. Lần push/ẩn được ghi nhận: '+stamp(last)+'.';return age(last)<=7*DAY?ok(detail):warn(detail+' Chưa xác nhận đồng bộ gần đây từ AFF MASTER.',guidance.aff)},
 backup:async()=>{if(!e.BACKUP)return bad('Thiếu binding BACKUP.',guidance.backup);let cursor,latest=null,truncated=false;for(let i=0;i<4;i++){const list=await e.BACKUP.list({prefix:'snapshots/',limit:500,...(cursor?{cursor}:{})});for(const o of list.objects){if(o.key.endsWith('/manifest.json')&&(!latest||age(o.uploaded)<age(latest.uploaded)))latest=o}truncated=list.truncated;if(!truncated)break;cursor=list.cursor}if(!latest)return warn(truncated?'Chưa tìm thấy manifest trong phạm vi 2.000 tệp đã quét.':'Kho đọc được nhưng chưa có bản sao lưu hoàn chỉnh.',guidance.backup);const manifest=await e.BACKUP.get(latest.key);const m=manifest?JSON.parse(await manifest.text()):null;const db=await e.BACKUP.head(latest.key.replace(/manifest\.json$/,'database.json'));if(!m||m.version!==1||!Array.isArray(m.files)||!db)return bad('Manifest hoặc database.json của bản sao lưu không hợp lệ.',guidance.backup);const detail='Bản sao lưu tìm thấy: '+stamp(latest.uploaded)+'; '+m.files.length+' tệp trong manifest. Chưa diễn tập khôi phục.';return truncated?warn(detail+' Quét giới hạn, có thể chưa phải bản mới nhất.',guidance.backup):age(latest.uploaded)>48*HOUR?warn(detail+' Đã quá 48 giờ.',guidance.backup):ok(detail)},
 shop:async()=>{const c=await catalog();const o=await first('SELECT COUNT(*) AS n FROM orders');return ok('API catalog đọc được '+c.products.length+' sản phẩm đã xuất bản; D1 đọc được '+o.n+' đơn. Chưa kiểm thử mua hàng.')},
 studio:async()=>{const c=await catalog();const apps=c.content.filter(x=>x.kind==='app');await asset('/master-public.js',"h==='apps'");return apps.length?ok('API đọc được '+apps.length+' app đã xuất bản (gồm Mộc Studio và Dưỡng Nhan). Chưa mở/chạy từng app.'):pending('API hoạt động, chưa có app đã xuất bản.',guidance.studio)},
 bodymap:async()=>{const c=await catalog();await asset('/v141.js','bodymap');const names=new Set(['Đầu','Mắt','Mặt','Cổ','Vai gáy','Ngực','Bụng','Lưng','Thắt lưng','Cánh tay','Bàn tay','Đầu gối','Cẳng chân','Bàn chân','Đầu & mặt','Tay','Chân']);const rows=c.content.filter(x=>names.has(x.area));return rows.length?ok('Đọc được mã bản đồ và '+rows.length+' nội dung công khai có vùng cơ thể phù hợp. Chưa kiểm tra tương tác trên trình duyệt.'):pending('Mã bản đồ đọc được; chưa có nội dung công khai khớp vùng cơ thể.',guidance.bodymap)}
 };
 const entries=await Promise.all(idList.map(async id=>{const t=Date.now();let v;try{v=await checks[id]()}catch{v=bad('Không thực hiện được kiểm tra hoặc phản hồi không hợp lệ.',guidance[id])}return {id,...v,ms:Math.max(0,Date.now()-t)}}));
 const report={at:new Date().toISOString(),durationMs:Math.max(0,Date.now()-start),checks:entries};
 let saved=true;
 try{await q("INSERT INTO audit(actor,action,target) VALUES('system-health','health_check',?)",JSON.stringify(report)).run();await q("DELETE FROM audit WHERE actor='system-health' AND action='health_check' AND id NOT IN (SELECT id FROM audit WHERE actor='system-health' AND action='health_check' ORDER BY id DESC LIMIT 20)").run()}catch{saved=false}
 return {...report,saved};
}
