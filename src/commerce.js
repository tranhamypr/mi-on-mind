import {reader} from './readers.js';
import {changed} from './records.js';
const enc=new TextEncoder(),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const sign=async(key,s)=>hex(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']),enc.encode(s)));
const j=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const problem=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const kinds=['ebooks','classics'],openStatuses=['PENDING','PROCESSING'],closedStatuses=['CANCELLED','EXPIRED','FAILED'];
const validId=id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id);
export function configured(e){return !!(e.PAYOS_CLIENT_ID&&e.PAYOS_API_KEY&&e.PAYOS_CHECKSUM_KEY)}
export function saleCandidate(e,d){return !!(d?.status==='published'&&configured(e)&&e.EBOOKS&&e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET&&typeof d.fullKey==='string'&&d.fullKey.trim()&&Number.isSafeInteger(Number(d.price))&&Number(d.price)>=2000)}
export async function saleReadiness(e,d){
 if(!d||d.status!=='published')return {ready:false,reason:'not-published',message:'Sách chưa được mở bán.'};
 if(!Number.isSafeInteger(Number(d.price))||Number(d.price)<2000)return {ready:false,reason:'price',message:'Giá bán chưa được thiết lập (tối thiểu 2.000 đ).'};
 if(!d.fullKey||typeof d.fullKey!=='string')return {ready:false,reason:'key',message:'Ebook chưa có file PDF đầy đủ.'};
 if(!e.EBOOKS)return {ready:false,reason:'storage',message:'Kho ebook chưa sẵn sàng.'};
 if(!configured(e))return {ready:false,reason:'payment',message:'Thanh toán đang được thiết lập.'};
 if(!e.GOOGLE_CLIENT_ID||!e.GOOGLE_CLIENT_SECRET)return {ready:false,reason:'login',message:'Đăng nhập thành viên chưa sẵn sàng.'};
 try{const h=await e.EBOOKS.head(d.fullKey);if(!h)return {ready:false,reason:'missing-object',message:'File PDF đầy đủ chưa có trong kho. Vui lòng liên hệ Mi.'};if(h.httpMetadata?.contentType&&!['application/pdf','application/octet-stream'].includes(h.httpMetadata.contentType))return {ready:false,reason:'type',message:'File trong kho chưa đúng định dạng PDF.'};return {ready:true,reason:'ok',message:'Sẵn sàng mua ebook.'}}
 catch{return {ready:false,reason:'storage-error',message:'Chưa kiểm tra được kho ebook; vui lòng thử lại.'}}
}
async function pay(e,path,body){
 if(!configured(e))problem('Thanh toán chưa được cấu hình',503);
 let r,d;try{r=await fetch('https://api-merchant.payos.vn/v2/payment-requests'+path,{method:body?'POST':'GET',headers:{'x-client-id':e.PAYOS_CLIENT_ID,'x-api-key':e.PAYOS_API_KEY,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});d=await r.json()}catch{problem('Không kết nối được payOS. Giữ nguyên đơn để đối soát trước khi thử lại.',503)}
 if(!r.ok||d.code!=='00'||!d.data)problem('payOS chưa xác nhận được đơn hàng. Vui lòng đối soát, không thanh toán lại khi chưa rõ trạng thái.',502);
 if(d.signature&&!await verifyWebhook(e,{data:d.data,signature:d.signature}))problem('Chữ ký phản hồi payOS không hợp lệ; chưa xác nhận đơn.',502);
 return d.data;
}
function payUrl(x){try{const u=new URL(x);return u.protocol==='https:'&&['pay.payos.vn','payos.vn'].includes(u.hostname)?u.href:''}catch{return ''}}
export function webhookString(d){
 const sortedObj=o=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]]));
 return Object.keys(d).sort().filter(k=>d[k]!==undefined).map(k=>{let v=d[k];if(Array.isArray(v))v=JSON.stringify(v.map(x=>x&&typeof x==='object'?sortedObj(x):x));if([null,undefined,'undefined','null'].includes(v))v='';return k+'='+v}).join('&');
}
async function verifyWebhook(e,body){
 if(!e.PAYOS_CHECKSUM_KEY||!body?.data||typeof body.data!=='object'||Array.isArray(body.data)||!/^([a-fA-F0-9]{64})$/.test(body.signature||''))return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(e.PAYOS_CHECKSUM_KEY),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const signature=Uint8Array.from(body.signature.match(/../g),x=>parseInt(x,16));
 return crypto.subtle.verify('HMAC',key,signature,enc.encode(webhookString(body.data)));
}
async function refreshStatus(e,o){
 if(o.status==='PAID')return 'PAID';
 const d=await pay(e,'/'+o.code);
 if(d.status==='PAID'){
  if(Number(d.amount)!==Number(o.amount)||Number(d.amountPaid)!==Number(o.amount)||Number(d.orderCode)!==Number(o.code))problem('Thông tin giao dịch không khớp đơn hàng; cần đối soát.',409);
  await e.DB.prepare("UPDATE ebook_orders SET status='PAID' WHERE code=? AND status!='PAID'").bind(o.code).run();return 'PAID';
 }
 if(Number(d.orderCode)!==Number(o.code)||Number(d.amount)!==Number(o.amount))problem('Thông tin đơn không khớp payOS.',409);
 const status=[...openStatuses,...closedStatuses].includes(d.status)?d.status:'PENDING';
 // Recover the checkout URL for a previous order when provider GET returns its payment-link ID.
 if(openStatuses.includes(status)){const recovered=payUrl(d.checkoutUrl)||(/^[a-f0-9]{32}$/i.test(String(d.id||''))?'https://pay.payos.vn/web/'+d.id:'');if(recovered)await e.DB.prepare('INSERT INTO ebook_payment_links(code,checkout_url,created) VALUES (?,?,?) ON CONFLICT(code) DO NOTHING').bind(o.code,recovered,Date.now()).run()}
 await e.DB.prepare("UPDATE ebook_orders SET status=? WHERE code=? AND status!='PAID'").bind(status,o.code).run();
 return (await e.DB.prepare('SELECT status FROM ebook_orders WHERE code=?').bind(o.code).first())?.status||status;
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
 const status=await refreshStatus(e,o);return j({ok:true,status});
}
async function create(r,e){
 const user=await reader(r,e);if(!user)problem('Vui lòng đăng nhập Google trước khi mua ebook',401);
 const {id,kind}=await r.json();if(!validId(id)||!kinds.includes(kind))problem('Sách không hợp lệ');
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
   const status=await refreshStatus(e,o);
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
  let link;
  try{link=await pay(e,'',{amount,orderCode:code,description,returnUrl,cancelUrl,signature,items:[{name:String(d.title||'Ebook').slice(0,100),quantity:1,price:amount}]})}
  catch(err){return j({needsReview:true,token,message:err.message||'Chưa nhận được link payOS. Giữ đơn này để đối soát.'})}
  const checkoutUrl=payUrl(link.checkoutUrl);if(!checkoutUrl)return j({needsReview:true,token,message:'PayOS chưa trả đường dẫn thanh toán hợp lệ. Giữ đơn để đối soát.'});
  await e.DB.prepare('INSERT INTO ebook_payment_links(code,checkout_url,created) VALUES (?,?,?) ON CONFLICT(code) DO NOTHING').bind(code,checkoutUrl,Date.now()).run();
  return j({checkoutUrl,token});
 }finally{await e.DB.prepare('DELETE FROM ebook_purchase_locks WHERE item=? AND holder=?').bind(item,holder).run()}
}
export async function commerce(r,e,p,auth){
 const u=new URL(r.url);try{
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
   return j(await saleReadiness(e,JSON.parse(row.data)));
  }
  if(p==='/api/commerce/upload'&&r.method==='POST'){
   if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);if(!e.EBOOKS)return j({error:'Chưa kết nối R2 EBOOKS'},503);
   const f=(await r.formData()).get('file');if(!f||f.type!=='application/pdf'||f.size>30*1024*1024||new TextDecoder().decode(await f.slice(0,5).arrayBuffer())!=='%PDF-')return j({error:'Chỉ PDF tối đa 30 MB'},400);
   const key=crypto.randomUUID();await e.EBOOKS.put(key,f.stream(),{httpMetadata:{contentType:'application/pdf'}});
   if(!await e.EBOOKS.head(key))problem('Tải file lên nhưng chưa kiểm tra được object. Chưa đổi liên kết ebook.',503);
   return j({key});
  }
  if(p==='/api/commerce/orders'&&r.method==='GET'){if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);return j((await e.DB.prepare('SELECT o.code,o.title,o.amount,o.status,o.created,u.name,u.email FROM ebook_orders o LEFT JOIN reader_orders a ON a.code=o.code LEFT JOIN reader_users u ON u.sub=a.sub ORDER BY o.created DESC').all()).results)}
  if(p==='/api/commerce/reconcile'&&r.method==='POST'){if(!await auth(r,e))return j({error:'Cần đăng nhập'},401);const {code}=await r.json(),o=await e.DB.prepare('SELECT * FROM ebook_orders WHERE code=?').bind(code).first();if(!o)return j({error:'Không tìm thấy đơn'},404);return j({status:await refreshStatus(e,o)})}
  if(p==='/api/commerce/create'&&r.method==='POST')return await create(r,e);
  const token=u.searchParams.get('token');
  if((p==='/api/commerce/status'||p==='/api/commerce/download')&&r.method==='GET'){
   const o=await e.DB.prepare('SELECT * FROM ebook_orders WHERE token=?').bind(token||'').first();if(!o)return j({error:'Không tìm thấy đơn'},404);
   const owner=await e.DB.prepare('SELECT sub FROM reader_orders WHERE code=?').bind(o.code).first();
   // Historical orders without an account owner retain their original unguessable token access; new orders always have an owner.
   if(owner){const user=await reader(r,e);if(!user||user.sub!==owner.sub)return j({error:'Đăng nhập đúng tài khoản mua sách'},403)}
   const status=await refreshStatus(e,o);
   if(p.endsWith('/status')){const link=openStatuses.includes(status)?await e.DB.prepare('SELECT checkout_url FROM ebook_payment_links WHERE code=?').bind(o.code).first():null;return j({title:o.title,amount:o.amount,status,checkoutUrl:payUrl(link?.checkout_url)||null})}
   if(status!=='PAID')return j({error:'Chưa thanh toán'},403);if(!e.EBOOKS)return j({error:'Kho ebook chưa kết nối'},503);
   // Do not read the current content record or current fullKey: paid orders reference the purchased file.
   const f=await e.EBOOKS.get(o.filekey);if(!f)return j({error:'File của đơn đã mua chưa tìm thấy trong kho. Liên hệ Mi để khôi phục file cũ; không mua lại.'},404);
   return new Response(f.body,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="mi-ebook.pdf"','Cache-Control':'private,no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
  }
  return j({error:'Không tìm thấy'},404);
 }catch(err){return j({error:err.status?err.message:'Không xử lý được giao dịch. Vui lòng kiểm tra cấu hình hoặc thử lại.'},err.status||500)}
}
