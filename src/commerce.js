import {reader} from './readers.js';
import {changed} from './records.js';
import {limitCheckout,secretToken} from './checkout-security.js';
import {ensurePhysical} from './physical-schema.js';
import {assertProviderOrder,reviewForError,reviewMessage,setReview,clearReview,paymentMeta} from './payment-meta.js';
const enc=new TextEncoder(),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export const sign=async(key,s)=>hex(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']),enc.encode(s)));
const j=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const problem=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const kinds=['ebooks','classics','resources'],openStatuses=['PENDING','PROCESSING'],closedStatuses=['CANCELLED','EXPIRED','FAILED'];
const validId=id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id);
export function configured(e){return !!(e.PAYOS_CLIENT_ID&&e.PAYOS_API_KEY&&e.PAYOS_CHECKSUM_KEY)}
export function saleCandidate(e,d){return !!(d?.status==='published'&&configured(e)&&e.EBOOKS&&typeof d.fullKey==='string'&&d.fullKey.trim()&&Number.isSafeInteger(Number(d.price))&&Number(d.price)>=2000)}
export async function saleReadiness(e,d){
 if(!d||d.status!=='published')return {ready:false,reason:'not-published',message:'Sách chưa được mở bán.'};
 if(!Number.isSafeInteger(Number(d.price))||Number(d.price)<2000)return {ready:false,reason:'price',message:'Giá bán chưa được thiết lập (tối thiểu 2.000 đ).'};
 if(!d.fullKey||typeof d.fullKey!=='string')return {ready:false,reason:'key',message:'Ebook chưa có file PDF đầy đủ.'};
 if(!e.EBOOKS)return {ready:false,reason:'storage',message:'Kho ebook chưa sẵn sàng.'};
 if(!configured(e))return {ready:false,reason:'payment',message:'Thanh toán đang được thiết lập.'};
 try{const h=await e.EBOOKS.head(d.fullKey);if(!h)return {ready:false,reason:'missing-object',message:'File PDF đầy đủ chưa có trong kho. Vui lòng liên hệ Mi.'};if(h.httpMetadata?.contentType&&!['application/pdf','application/octet-stream'].includes(h.httpMetadata.contentType))return {ready:false,reason:'type',message:'File trong kho chưa đúng định dạng PDF.'};return {ready:true,reason:'ok',message:'Sẵn sàng mua ebook.'}}
 catch{return {ready:false,reason:'storage-error',message:'Chưa kiểm tra được kho ebook; vui lòng thử lại.'}}
}
export async function pay(e,path,body){
 if(!configured(e))problem('Thanh toán chưa được cấu hình',503);
 let r,d;try{r=await fetch('https://api-merchant.payos.vn/v2/payment-requests'+path,{method:body?'POST':'GET',headers:{'x-client-id':e.PAYOS_CLIENT_ID,'x-api-key':e.PAYOS_API_KEY,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});d=await r.json()}catch{throw Object.assign(Error('Không kết nối được PayOS. Giữ nguyên đơn để đối soát.'),{status:503,review:'PROVIDER_UNAVAILABLE'})}
 if(!r.ok||d?.code!=='00'||!d?.data){
  // Only an explicit provider "not found" result is eligible for manual review; never assume every API error means no payment.
  const desc=String(d?.desc||'').trim().toLowerCase();
  const absent=(!body||path.endsWith('/cancel'))&&r.status!==401&&r.status!==403&&r.status!==429&&(r.status===404||/^(?:not found|(?:payment link|payment request|order) (?:was )?not found|(?:không tìm thấy|không tồn tại) (?:link thanh toán|đơn hàng|yêu cầu thanh toán)(?: này)?|(?:link thanh toán|đơn hàng|yêu cầu thanh toán) không tồn tại)[.!]?$/.test(desc));
  throw Object.assign(Error(absent?'PayOS báo không tìm thấy đơn. Kiểm tra đúng kênh PayOS trước khi xử lý.':'PayOS chưa xác nhận được đơn hàng. Vui lòng đối soát, không thanh toán lại.'),{status:502,review:absent?'MISSING_PROVIDER_ORDER':'PROVIDER_UNAVAILABLE',providerMissing:absent});
 }
 if(d.signature&&!await verifyWebhook(e,{data:d.data,signature:d.signature}))throw Object.assign(Error('Chữ ký phản hồi PayOS không hợp lệ; chưa xác nhận đơn.'),{status:502,review:'MISMATCH'});
 return d.data;
}
export function payUrl(x){try{const u=new URL(x);return u.protocol==='https:'&&['pay.payos.vn','payos.vn'].includes(u.hostname)?u.href:''}catch{return ''}}
export async function validateCreatedPayment(e,o,d,scope){
 const id=await assertProviderOrder(e,o,d,scope),link=payUrl(d.checkoutUrl);
 if(!id||!link||!['PENDING','PROCESSING'].includes(d.status)||new URL(link).pathname!=='/web/'+id){
  await setReview(e,o.code,scope,'MISMATCH');
  throw Object.assign(Error('PayOS trả link không khớp thông tin đơn hàng.'),{status:502,review:'MISMATCH'});
 }
 return link;
}
export function webhookString(d){
 const sortedObj=o=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]]));
 return Object.keys(d).sort().filter(k=>d[k]!==undefined).map(k=>{let v=d[k];if(Array.isArray(v))v=JSON.stringify(v.map(x=>x&&typeof x==='object'?sortedObj(x):x));if([null,undefined,'undefined','null'].includes(v))v='';return k+'='+v}).join('&');
}
export async function verifyWebhook(e,body){
 if(!e.PAYOS_CHECKSUM_KEY||!body?.data||typeof body.data!=='object'||Array.isArray(body.data)||!/^([a-fA-F0-9]{64})$/.test(body.signature||''))return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(e.PAYOS_CHECKSUM_KEY),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const signature=Uint8Array.from(body.signature.match(/../g),x=>parseInt(x,16));
 return crypto.subtle.verify('HMAC',key,signature,enc.encode(webhookString(body.data)));
}
async function refreshStatus(e,o,{inspectReleased=false}={}){
 if(o.status==='PAID')return 'PAID';
 if(closedStatuses.includes(o.status)&&!inspectReleased&&(await paymentMeta(e,o.code))?.released_at)return o.status;
 try{
  const d=await pay(e,'/'+o.code),id=await assertProviderOrder(e,o,d,'digital');
  const received=Number(d.amountPaid);
  if(d.status==='PAID'){
   if(received!==Number(o.amount)){
    await setReview(e,o.code,'digital','PARTIAL_PAYMENT');
    throw Object.assign(Error('Số tiền đã nhận không khớp đơn hàng; cần đối soát.'),{status:409,review:'PARTIAL_PAYMENT'});
   }
   await e.DB.prepare("UPDATE ebook_orders SET status='PAID' WHERE code=? AND status!='PAID'").bind(o.code).run();
   if((await paymentMeta(e,o.code))?.released_at)await setReview(e,o.code,'digital','LATE_PAYMENT');
   else await clearReview(e,o.code);
   return 'PAID';
  }
  if(![...openStatuses,...closedStatuses].includes(d.status)||!Number.isSafeInteger(received)||received<0)throw Object.assign(Error('Chưa nhận được trạng thái PayOS hợp lệ.'),{status:502,review:'PROVIDER_UNAVAILABLE'});
  if(received>0){
   await setReview(e,o.code,'digital','PARTIAL_PAYMENT');
   throw Object.assign(Error('Số tiền đã nhận cần đối soát, không yêu cầu thanh toán lại.'),{status:409,review:'PARTIAL_PAYMENT'});
  }
  if(openStatuses.includes(d.status)){
   const recovered=payUrl(d.checkoutUrl)||(id&&/^[a-f0-9]{32}$/i.test(id)?'https://pay.payos.vn/web/'+id:'');
   if(recovered&&id&&new URL(recovered).pathname==='/web/'+id)await e.DB.prepare('INSERT INTO ebook_payment_links(code,checkout_url,created) VALUES (?,?,?) ON CONFLICT(code) DO UPDATE SET checkout_url=excluded.checkout_url').bind(o.code,recovered,Date.now()).run();
  }
  await e.DB.prepare("UPDATE ebook_orders SET status=? WHERE code=? AND status!='PAID'").bind(d.status,o.code).run();
  await clearReview(e,o.code);
  return (await e.DB.prepare('SELECT status FROM ebook_orders WHERE code=?').bind(o.code).first())?.status||d.status;
 }catch(err){await setReview(e,o.code,'digital',reviewForError(err));throw err}
}
async function findOrders(e,sub,id,kind,statuses){
 const placeholders=statuses.map(()=>'?').join(',');
 return (await e.DB.prepare("SELECT o.* FROM ebook_orders o JOIN reader_orders a ON a.code=o.code LEFT JOIN ebook_order_kinds k ON k.code=o.code WHERE a.sub=? AND o.bookid=? AND (k.kind=? OR k.kind IS NULL) AND o.status IN ("+placeholders+") ORDER BY o.created DESC").bind(sub,id,kind,...statuses).all()).results;
}
async function webhook(r,e){
 const body=await r.json();
 if(!await verifyWebhook(e,body))return j({error:'Chữ ký webhook không hợp lệ'},401);
 const code=Number(body.data.orderCode);if(!Number.isSafeInteger(code)||code<=0)return j({error:'Mã đơn không hợp lệ'},400);
 const o=await e.DB.prepare('SELECT * FROM ebook_orders WHERE code=?').bind(code).first();
 // Provider uses a signed sample on registration; unknown signed orders cannot grant access.
 if(!o)return j({ok:true,matched:false});
 if(o.status==='PAID')return j({ok:true,status:'PAID'});
 // Webhook is only a signal. Never unlock using fields supplied by the browser or webhook alone.
 const status=await refreshStatus(e,o,{inspectReleased:true});return j({ok:true,status});
}
async function create(r,e){
 await ensurePhysical(e.DB);
 const user=await reader(r,e);
 const {id,kind,guestToken}=await r.json();if(!validId(id)||!kinds.includes(kind))problem('Sách không hợp lệ');
 if(!user){if(!secretToken(guestToken))problem('Mã truy cập đơn khách không hợp lệ',401);return createGuest(r,e,{id,kind,guestToken});}
 // Lock purchase creation per account + book. A second tab cannot create another payment while the first is running.
 const item=JSON.stringify([user.sub,kind,id]),holder=crypto.randomUUID(),now=Date.now();
 const lock=await e.DB.prepare('INSERT INTO ebook_purchase_locks(item,holder,expires) VALUES (?,?,?) ON CONFLICT(item) DO UPDATE SET holder=excluded.holder,expires=excluded.expires WHERE ebook_purchase_locks.expires<?').bind(item,holder,now+120000,now).run();
 if(!changed(lock))problem('Đang tạo đơn cho sách này ở tab khác. Vui lòng đợi rồi kiểm tra thư viện.',409);
 try{
  // Ownership is by stable book ID and reader, not current price or file key.
  const owned=(await findOrders(e,user.sub,id,kind,['PAID']))[0];if(owned)return j({alreadyPurchased:true,token:owned.token});
  // Resolve any existing unpaid order first (including the pre-edit file/price). Never make a duplicate blindly.
  const pending=await findOrders(e,user.sub,id,kind,openStatuses);
  for(const o of pending){
   let status;try{status=await refreshStatus(e,o)}catch(err){return j({token:o.token,needsReview:true,status:o.status,message:reviewMessage(reviewForError(err))})}
   if(status==='PAID')return j({alreadyPurchased:true,token:o.token});
   if(openStatuses.includes(status)){
    const link=await e.DB.prepare('SELECT checkout_url FROM ebook_payment_links WHERE code=?').bind(o.code).first();
    const checkoutUrl=payUrl(link?.checkout_url);
    if(checkoutUrl)return j({checkoutUrl,token:o.token,reused:true});
    return j({needsReview:true,token:o.token,message:'Đơn cũ chưa có đường dẫn thanh toán lưu lại. Kiểm tra trạng thái tại trang đơn hàng trước khi thử tạo đơn mới.'});
   }
  }
  const row=await e.DB.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first(),d=row&&JSON.parse(row.data);
  const ready=await saleReadiness(e,d);if(!ready.ready)problem(ready.message,422);
  const amount=Number(d.price),code=Date.now()*1000+crypto.getRandomValues(new Uint16Array(1))[0]%1000,token=crypto.randomUUID()+crypto.randomUUID();
  const u=new URL(r.url),returnUrl=u.origin+'/checkout.html?token='+encodeURIComponent(token),cancelUrl=returnUrl,description='MI'+String(code).slice(-7);
  const signature=await sign(e.PAYOS_CHECKSUM_KEY,'amount='+amount+'&cancelUrl='+cancelUrl+'&description='+description+'&orderCode='+code+'&returnUrl='+returnUrl);
  // Order stores an immutable price/title/file snapshot and its owner before contacting the payment provider.
  await e.DB.batch([e.DB.prepare('INSERT INTO ebook_orders VALUES (?,?,?,?,?,?,?,?)').bind(code,token,String(d.title||'Ebook'),amount,d.fullKey,'PENDING',Date.now(),id),e.DB.prepare('INSERT INTO reader_orders VALUES (?,?)').bind(code,user.sub),e.DB.prepare('INSERT INTO ebook_order_kinds VALUES (?,?)').bind(code,kind)]);
  let checkoutUrl;
  try{const link=await pay(e,'',{amount,orderCode:code,description,returnUrl,cancelUrl,signature,expiredAt:Math.floor(now/1000)+1800,items:[{name:String(d.title||'Ebook').slice(0,100),quantity:1,price:amount}]});checkoutUrl=await validateCreatedPayment(e,{code,amount},link,'digital');await clearReview(e,code)}
  catch(err){await setReview(e,code,'digital',err.review||'UNKNOWN_CREATE');return j({needsReview:true,token,message:reviewMessage(err.review||'UNKNOWN_CREATE')})}
  await e.DB.prepare('INSERT INTO ebook_payment_links(code,checkout_url,created) VALUES (?,?,?) ON CONFLICT(code) DO NOTHING').bind(code,checkoutUrl,Date.now()).run();
  return j({checkoutUrl,token});
 }finally{await e.DB.prepare('DELETE FROM ebook_purchase_locks WHERE item=? AND holder=?').bind(item,holder).run()}
}
export const isFree=d=>(typeof d?.price==='number'||typeof d?.price==='string')&&String(d.price).trim()!==''&&Number(d.price)===0;
async function createGuest(r,e,{id,kind,guestToken}){
 const item=JSON.stringify(['guest',guestToken]),holder=crypto.randomUUID(),now=Date.now();
 const lock=await e.DB.prepare('INSERT INTO ebook_purchase_locks(item,holder,expires) VALUES (?,?,?) ON CONFLICT(item) DO UPDATE SET holder=excluded.holder,expires=excluded.expires WHERE ebook_purchase_locks.expires<?').bind(item,holder,now+120000,now).run();
 if(!changed(lock))problem('Đang tạo đơn. Vui lòng chờ.',409);
 try{
  const o=await e.DB.prepare('SELECT o.*,k.kind FROM ebook_orders o LEFT JOIN ebook_order_kinds k ON k.code=o.code WHERE o.token=?').bind(guestToken).first();
  if(o){
   if(o.bookid!==id||o.kind!==kind||await e.DB.prepare('SELECT sub FROM reader_orders WHERE code=?').bind(o.code).first())problem('Mã đơn không hợp lệ',409);
   let status;try{status=await refreshStatus(e,o)}catch(err){return j({token:o.token,needsReview:true,status:o.status,message:reviewMessage(reviewForError(err))})}
   if(status==='PAID')return j({alreadyPurchased:true,token:o.token});
   const link=openStatuses.includes(status)&&await e.DB.prepare('SELECT checkout_url FROM ebook_payment_links WHERE code=?').bind(o.code).first();
   const checkoutUrl=payUrl(link?.checkout_url);return j({token:o.token,checkoutUrl:checkoutUrl||null,needsReview:!checkoutUrl,reused:true,status});
  }
  const row=await e.DB.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first(),d=row&&JSON.parse(row.data);
  const ready=await saleReadiness(e,d);if(!ready.ready)problem(ready.message,422);
  await limitCheckout(r,e,'digital');
  const amount=Number(d.price),code=Date.now()*1000+crypto.getRandomValues(new Uint16Array(1))[0]%1000,token=guestToken;
  const returnUrl=new URL(r.url).origin+'/checkout.html?token='+encodeURIComponent(token),cancelUrl=returnUrl,description='MI'+String(code).slice(-7);
  const signature=await sign(e.PAYOS_CHECKSUM_KEY,'amount='+amount+'&cancelUrl='+cancelUrl+'&description='+description+'&orderCode='+code+'&returnUrl='+returnUrl);
  await e.DB.batch([e.DB.prepare('INSERT INTO ebook_orders VALUES (?,?,?,?,?,?,?,?)').bind(code,token,String(d.title||'Ebook'),amount,d.fullKey,'PENDING',Date.now(),id),e.DB.prepare('INSERT INTO ebook_order_kinds VALUES (?,?)').bind(code,kind)]);
  try{
   const link=await pay(e,'',{amount,orderCode:code,description,returnUrl,cancelUrl,signature,expiredAt:Math.floor(now/1000)+1800,items:[{name:String(d.title||'Ebook').slice(0,100),quantity:1,price:amount}]});
   const checkoutUrl=await validateCreatedPayment(e,{code,amount},link,'digital');await clearReview(e,code);
   await e.DB.prepare('INSERT INTO ebook_payment_links(code,checkout_url,created) VALUES (?,?,?) ON CONFLICT(code) DO NOTHING').bind(code,checkoutUrl,Date.now()).run();
   return j({checkoutUrl,token});
  }catch(err){await setReview(e,code,'digital',err.review||'UNKNOWN_CREATE');return j({needsReview:true,token,message:reviewMessage(err.review||'UNKNOWN_CREATE')})}
 }finally{await e.DB.prepare('DELETE FROM ebook_purchase_locks WHERE item=? AND holder=?').bind(item,holder).run()}
}
async function freeDownload(r,e,u){
 if(!await reader(r,e))return j({error:'Đăng nhập Google để tải tài liệu miễn phí'},401);
 const kind=u.searchParams.get('kind'),id=u.searchParams.get('id');if(!kinds.includes(kind)||!validId(id))problem('Tài liệu không hợp lệ');
 const row=await e.DB.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first(),d=row&&JSON.parse(row.data);
 if(!d||d.status!=='published'||!isFree(d)||typeof d.fullKey!=='string'||!d.fullKey||!e.EBOOKS)problem('Tài liệu miễn phí chưa sẵn sàng',404);
 const f=await e.EBOOKS.get(d.fullKey);if(!f)problem('File chưa có trong kho',404);
 return new Response(f.body,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="mi-tai-lieu.pdf"','Cache-Control':'private,no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
}
export async function commerce(r,e,p,auth){
 const u=new URL(r.url);try{
  if(p==='/api/commerce/free'&&r.method==='GET')return await freeDownload(r,e,u);
  if(p==='/api/commerce/webhook'&&r.method==='POST')return await webhook(r,e);
  if(p==='/api/commerce/availability'&&r.method==='GET'){
   const kind=u.searchParams.get('kind'),id=u.searchParams.get('id');
   if(!kinds.includes(kind)||!validId(id))problem('Sách không hợp lệ');
   const row=await e.DB.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first();
   const data=row&&JSON.parse(row.data);if(!data||data.status!=='published')return j({error:'Không tìm thấy sách'},404);
   const ready=await saleReadiness(e,data);return j({ready:ready.ready,message:ready.message});
  }
  if(p==='/api/commerce/admin-readiness'&&r.method==='GET'){
   if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);
   const kind=u.searchParams.get('kind'),id=u.searchParams.get('id');if(!kinds.includes(kind)||!validId(id))problem('Sách không hợp lệ');
   const row=await e.DB.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first();if(!row)return j({error:'Không tìm thấy sách'},404);
   const d=JSON.parse(row.data);if(isFree(d)){let ok=false;try{ok=!!(d.status==='published'&&d.fullKey&&e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET&&await e.EBOOKS.head(d.fullKey))}catch{}return j({ready:ok,reason:'free-google',message:ok?'Sẵn sàng tải miễn phí bằng Google.':'Kiểm tra trạng thái xuất bản, PDF riêng tư R2 và Google OAuth.'})}return j(await saleReadiness(e,d));
  }
  if(p==='/api/commerce/upload'&&r.method==='POST'){
   if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);if(!e.EBOOKS)return j({error:'Chưa kết nối R2 EBOOKS'},503);
   const f=(await r.formData()).get('file');if(!f||f.type!=='application/pdf'||f.size>30*1024*1024||new TextDecoder().decode(await f.slice(0,5).arrayBuffer())!=='%PDF-')return j({error:'Chỉ PDF tối đa 30 MB'},400);
   const key=crypto.randomUUID();await e.EBOOKS.put(key,f.stream(),{httpMetadata:{contentType:'application/pdf'}});
   if(!await e.EBOOKS.head(key))problem('Tải file lên nhưng chưa kiểm tra được object. Chưa đổi liên kết ebook.',503);
   return j({key});
  }
  if(p==='/api/commerce/orders'&&r.method==='GET'){if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);await ensurePhysical(e.DB);const rows=(await e.DB.prepare("SELECT o.code,o.title,o.amount,o.status,o.created,u.name,u.email,m.review,m.link_id,m.release_note,CASE WHEN l.code IS NULL THEN 1 ELSE 0 END AS no_link FROM ebook_orders o LEFT JOIN reader_orders a ON a.code=o.code LEFT JOIN reader_users u ON u.sub=a.sub LEFT JOIN mi_payment_meta m ON m.code=o.code LEFT JOIN ebook_payment_links l ON l.code=o.code ORDER BY o.created DESC").all()).results;return j(rows.map(({link_id,no_link,...x})=>({...x,reviewMessage:reviewMessage(x.review),canRelease:openStatuses.includes(x.status)&&x.created+2100000<=Date.now()&&!!no_link&&!link_id&&x.review==='MISSING_PROVIDER_ORDER'})))}
  if(p==='/api/commerce/release-uncreated'&&r.method==='POST'){
   if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);
   await ensurePhysical(e.DB);const b=await r.json(),o=await e.DB.prepare('SELECT * FROM ebook_orders WHERE code=?').bind(Number(b.code)).first();
   if(!o||!openStatuses.includes(o.status)||o.created+2100000>Date.now()||b.confirmedNoPayment!==true||String(b.verifyCode)!==String(o.code))problem('Chưa đủ điều kiện đóng đơn không tạo được link.',409);
   const m=await paymentMeta(e,o.code),link=await e.DB.prepare('SELECT code FROM ebook_payment_links WHERE code=?').bind(o.code).first();
   if(link||m?.link_id||['PARTIAL_PAYMENT','LATE_PAYMENT'].includes(m?.review))problem('Đã có link hoặc giao dịch cần đối soát; không được đóng thủ công.',409);
   try{const data=await pay(e,'/'+o.code);await assertProviderOrder(e,o,data,'digital');problem('PayOS đã có đơn, hãy đối soát đơn đó.',409)}
   catch(err){if(!err.providerMissing){if(err.status!==409)await setReview(e,o.code,'digital',reviewForError(err));throw err}}
   const now=Date.now(),res=await e.DB.batch([
    e.DB.prepare("UPDATE ebook_orders SET status='FAILED' WHERE code=? AND status IN ('PENDING','PROCESSING') AND created<=? AND NOT EXISTS(SELECT 1 FROM ebook_payment_links WHERE code=ebook_orders.code) AND NOT EXISTS(SELECT 1 FROM mi_payment_meta m WHERE m.code=ebook_orders.code AND (m.link_id!='' OR m.review IN ('PARTIAL_PAYMENT','LATE_PAYMENT')))").bind(o.code,now-2100000),
    e.DB.prepare("INSERT INTO mi_payment_meta(code,scope,review,updated,release_note,released_at) SELECT code,'digital','RELEASED_NO_LINK',?,'Admin đã kiểm tra đúng kênh PayOS, xác nhận không có giao dịch.',? FROM ebook_orders WHERE code=? AND status='FAILED' ON CONFLICT(code) DO UPDATE SET review='RELEASED_NO_LINK',updated=excluded.updated,release_note=excluded.release_note,released_at=excluded.released_at WHERE mi_payment_meta.link_id='' AND mi_payment_meta.released_at=0").bind(now,now,o.code)
   ]);
   if(!changed(res[0]))problem('Đơn vừa thay đổi. Đối soát lại.',409);return j({ok:true,status:'FAILED'});
  }
  if(p==='/api/commerce/reconcile'&&r.method==='POST'){if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);const {code}=await r.json(),o=await e.DB.prepare('SELECT * FROM ebook_orders WHERE code=?').bind(code).first();if(!o)return j({error:'Không tìm thấy đơn'},404);return j({status:await refreshStatus(e,o,{inspectReleased:true})})}
  if(p==='/api/commerce/create'&&r.method==='POST')return await create(r,e);
  const token=u.searchParams.get('token');
  if((p==='/api/commerce/status'||p==='/api/commerce/download')&&r.method==='GET'){
   const o=await e.DB.prepare('SELECT * FROM ebook_orders WHERE token=?').bind(token||'').first();if(!o)return j({error:'Không tìm thấy đơn'},404);
   const owner=await e.DB.prepare('SELECT sub FROM reader_orders WHERE code=?').bind(o.code).first();
   // Historical orders without an account owner retain their original unguessable token access; new orders always have an owner.
   if(owner){const user=await reader(r,e);if(!user||user.sub!==owner.sub)return j({error:'Đăng nhập đúng tài khoản mua sách'},403)}
   let status;try{status=await refreshStatus(e,o)}catch(err){if(p.endsWith('/status'))return j({title:o.title,amount:o.amount,status:o.status,checkoutUrl:null,needsReview:true,message:reviewMessage(reviewForError(err))});throw err}
   if(p.endsWith('/status')){const link=openStatuses.includes(status)?await e.DB.prepare('SELECT checkout_url FROM ebook_payment_links WHERE code=?').bind(o.code).first():null;return j({title:o.title,amount:o.amount,status,checkoutUrl:payUrl(link?.checkout_url)||null})}
   if(status!=='PAID')return j({error:'Chưa thanh toán'},403);if(!e.EBOOKS)return j({error:'Kho ebook chưa kết nối'},503);
   // Do not read the current content record or current fullKey: paid orders reference the purchased file.
   const f=await e.EBOOKS.get(o.filekey);if(!f)return j({error:'File của đơn đã mua chưa tìm thấy trong kho. Liên hệ Mi để khôi phục file cũ; không mua lại.'},404);
   return new Response(f.body,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="mi-ebook.pdf"','Cache-Control':'private,no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
  }
  return j({error:'Không tìm thấy'},404);
 }catch(err){return j({error:err.status?err.message:'Không xử lý được giao dịch. Vui lòng kiểm tra cấu hình hoặc thử lại.'},err.status||500)}
}
