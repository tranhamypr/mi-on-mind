import {configured,pay,payUrl,sign,verifyWebhook,validateCreatedPayment} from './commerce.js';
import {ensurePhysical} from './physical-schema.js';
import {secretToken,tokenHash,limitCheckout} from './checkout-security.js';
import {changed} from './records.js';
import {assertProviderOrder,clearReview,paymentMeta,reviewForError,reviewMessage,setReview} from './payment-meta.js';
export const PHYSICAL_PREFIX=4000000000000000;
const OPEN=['PENDING','PROCESSING'],CLOSED=['CANCELLED','EXPIRED','FAILED'];
const j=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
const validId=x=>typeof x==='string'&&/^[\w-]{1,100}$/.test(x);
const txt=(x,max)=>String(x??'').trim().slice(0,max);
const num=(x,min,max)=>{const n=Number(x);if(x===''||x==null||!Number.isSafeInteger(n)||n<min||n>max)fail('Giá trị số không hợp lệ');return n};
const ship=async e=>Number((await e.DB.prepare('SELECT shipping FROM mi_physical_config WHERE id=1').first())?.shipping||0);
const getBook=(e,id)=>e.DB.prepare('SELECT * FROM mi_physical_books WHERE id=?').bind(id).first();
const getOrder=(e,code)=>e.DB.prepare('SELECT * FROM mi_physical_orders WHERE code=?').bind(code).first();
const getToken=(e,hash)=>e.DB.prepare('SELECT * FROM mi_physical_orders WHERE token_hash=?').bind(hash).first();
const publicOrder=o=>({code:o.code,title:o.title,qty:o.qty,price:o.price,shipping:o.shipping,amount:o.amount,status:o.status,shippingStatus:o.shipping_status,checkoutUrl:OPEN.includes(o.status)&&o.expires>Date.now()?payUrl(o.checkout_url):null,expires:o.expires});
async function orderView(e,o){
 const m=await paymentMeta(e,o.code),v=publicOrder(o),review=m?.review||'';
 return {...v,checkoutUrl:review?null:v.checkoutUrl,needsReview:!!review&&review!=='RELEASED_NO_LINK',message:reviewMessage(review)};
}
const stockColumns="COALESCE((SELECT SUM(qty) FROM mi_physical_orders o WHERE o.book_id=b.id AND o.status IN ('PENDING','PROCESSING')),0) AS reserved,COALESCE((SELECT SUM(qty) FROM mi_physical_orders o WHERE o.book_id=b.id AND o.status='PAID'),0) AS sold";
export async function refreshPhysical(e,o,{inspectClosed=false}={}){
 if(o.status==='PAID'||(CLOSED.includes(o.status)&&!inspectClosed))return o;
 try{
  const d=await pay(e,'/'+o.code),id=await assertProviderOrder(e,o,d,'physical'),status=d.status,received=Number(d.amountPaid);
  if(![...OPEN,...CLOSED,'PAID'].includes(status)||!Number.isSafeInteger(received)||received<0)throw Object.assign(Error('Dữ liệu trạng thái PayOS chưa hợp lệ.'),{status:502,review:'MISMATCH'});
  // Once stock was released, never resurrect the order. Record late money for manual resolution.
  const current=await getOrder(e,o.code);
  if(CLOSED.includes(current.status)){
   if(status==='PAID'||received>0)await setReview(e,o.code,'physical','LATE_PAYMENT');
   else if(OPEN.includes(status))await setReview(e,o.code,'physical','MISMATCH');
   return current;
  }
  if(current.status==='PAID')return current;
  if((status==='PAID'&&received!==Number(o.amount))||(CLOSED.includes(status)&&received!==0)){
   await setReview(e,o.code,'physical','PARTIAL_PAYMENT');
   throw Object.assign(Error('Số tiền nhận cần đối soát; không thay đổi tồn kho.'),{status:409,review:'PARTIAL_PAYMENT'});
  }
  if(OPEN.includes(status)&&received>0){await setReview(e,o.code,'physical','PARTIAL_PAYMENT');return current}
  // Recover only a matching authenticated PayOS link; never overwrite with an unrelated link.
  const recovered=payUrl(d.checkoutUrl)||(id&&/^[a-f0-9]{32}$/i.test(id)?'https://pay.payos.vn/web/'+id:'');
  const validLink=id&&recovered&&new URL(recovered).pathname==='/web/'+id?recovered:'';
  await e.DB.prepare("UPDATE mi_physical_orders SET status=?,checkout_url=CASE WHEN ?!='' THEN ? ELSE checkout_url END,updated=? WHERE code=? AND status IN ('PENDING','PROCESSING')").bind(status,validLink,validLink,Date.now(),o.code).run();
  const updated=await getOrder(e,o.code);
  if(CLOSED.includes(updated.status)&&status==='PAID')await setReview(e,o.code,'physical','LATE_PAYMENT');
  else await clearReview(e,o.code);
  return updated;
 }catch(err){await setReview(e,o.code,'physical',reviewForError(err));throw err}
}
async function create(r,e){
 if(!configured(e))fail('Chưa cấu hình PayOS',503);
 const b=await r.json(),token=b.token;if(!secretToken(token)||!validId(b.id))fail('Mã đơn hoặc sách không hợp lệ');
 const hash=await tokenHash(token),prior=await getToken(e,hash);
 if(prior){if(prior.book_id!==b.id)fail('Mã đơn không khớp sách',409);try{return j({...await orderView(e,await refreshPhysical(e,prior)),reused:true})}catch{return j({...await orderView(e,await getOrder(e,prior.code)),reused:true})}}
 const qty=num(b.qty,1,20),buyer=txt(b.buyer,100),phone=txt(b.phone,30),address=txt(b.address,500);
 if(buyer.length<2||!/^\+?[0-9 .()-]{8,25}$/.test(phone)||phone.replace(/\D/g,'').length<8||address.length<10)fail('Điền tên, số điện thoại và địa chỉ giao hàng đầy đủ');
 const book=await getBook(e,b.id);if(!book||book.status!=='published'||book.stock<qty)fail('Sách không còn đủ tồn kho',409);
 const shipping=await ship(e),amount=book.price*qty+shipping;if(!Number.isSafeInteger(amount)||amount>500000000)fail('Giá trị vượt giới hạn đơn');
 await limitCheckout(r,e,'physical');
 const now=Date.now(),expires=now+15*60*1000,code=PHYSICAL_PREFIX+now*1000+crypto.getRandomValues(new Uint16Array(1))[0]%1000;
 const returnUrl=new URL(r.url).origin+'/don-sach-cu.html?token='+token,cancelUrl=returnUrl,description='SACH'+String(code).slice(-7);
 const signature=await sign(e.PAYOS_CHECKSUM_KEY,'amount='+amount+'&cancelUrl='+cancelUrl+'&description='+description+'&orderCode='+code+'&returnUrl='+returnUrl);
 try{await e.DB.prepare("INSERT INTO mi_physical_orders(code,token_hash,book_id,title,price,qty,shipping,amount,buyer,phone,address,status,created,expires,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,'PENDING',?,?,?)").bind(code,hash,book.id,book.title,book.price,qty,shipping,amount,buyer,phone,address,now,expires,now).run()}
 catch(err){const same=await getToken(e,hash);if(same&&same.book_id===b.id)return j({...await orderView(e,same),needsReview:true,checkoutUrl:null,message:'Đang tạo đơn. Hãy kiểm tra lại cùng mã đơn.'});if(String(err.message).includes('stock_or_price_changed'))fail('Tồn kho, giá hoặc phí giao hàng vừa thay đổi. Tải lại.',409);throw err}
 try{
  const items=[{name:book.title.slice(0,100),quantity:qty,price:book.price}];if(shipping)items.push({name:'Phí giao hàng',quantity:1,price:shipping});
  const result=await pay(e,'',{amount,orderCode:code,description,returnUrl,cancelUrl,signature,expiredAt:Math.floor(expires/1000),items});
  const checkoutUrl=await validateCreatedPayment(e,{code,amount},result,'physical');
  await e.DB.prepare("UPDATE mi_physical_orders SET checkout_url=?,updated=? WHERE code=? AND status IN ('PENDING','PROCESSING')").bind(checkoutUrl,Date.now(),code).run();
  await clearReview(e,code);
  return j(await orderView(e,await getOrder(e,code)),201);
 }catch(err){await setReview(e,code,'physical',err.review||'UNKNOWN_CREATE');return j(await orderView(e,await getOrder(e,code)))}
}
async function admin(r,e,p){
 const method=r.method;
 if(p.endsWith('/books')&&method==='GET')return j((await e.DB.prepare('SELECT b.*,'+stockColumns+' FROM mi_physical_books b ORDER BY b.updated DESC').all()).results);
 if(p.endsWith('/books')&&method==='POST'){
  const b=await r.json(),id=b.id||crypto.randomUUID();if(!validId(id))fail('Mã sách không hợp lệ');
  const fields=[txt(b.title,200),txt(b.author,150),txt(b.category,100),txt(b.condition_label,100),txt(b.description,5000),txt(b.image,1000),num(b.price,2000,25000000),num(b.stock,0,100000),b.status==='published'?'published':'draft'];
  if(!fields[0]||!fields[2]||!fields[3])fail('Nhập tên, thể loại và tình trạng sách');
  if(fields[5]&&!/^\/media\/[\w-]+$/.test(fields[5])&&!/^https:\/\/[^\s]+$/.test(fields[5]))fail('Ảnh phải là URL HTTPS hoặc ảnh đã upload');
  const old=await getBook(e,id),now=Date.now();
  if(old){
   const version=num(b.version,1,Number.MAX_SAFE_INTEGER);
   // Optimistic concurrency plus transaction: stock edits cannot overwrite a simultaneous reservation.
   const statements=[e.DB.prepare("INSERT INTO mi_physical_stock_log(book_id,delta,remaining,reason,created) SELECT id,?-stock,?,'Điều chỉnh tồn',? FROM mi_physical_books WHERE id=? AND version=? AND stock!=?").bind(fields[7],fields[7],now,id,version,fields[7]),e.DB.prepare('UPDATE mi_physical_books SET title=?,author=?,category=?,condition_label=?,description=?,image=?,price=?,stock=?,status=?,updated=?,version=version+1 WHERE id=? AND version=?').bind(...fields,now,id,version)];
   const out=await e.DB.batch(statements);if(!changed(out[1]))fail('Sách hoặc tồn kho vừa thay đổi. Tải lại trước khi lưu.',409);
  }else{
   if(b.version!=null)fail('Không tìm thấy sách cần sửa',404);
   await e.DB.batch([e.DB.prepare('INSERT INTO mi_physical_books(id,title,author,category,condition_label,description,image,price,stock,status,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,...fields,now),e.DB.prepare("INSERT INTO mi_physical_stock_log(book_id,delta,remaining,reason,created) VALUES(?,?,?,'Tạo sách',?)").bind(id,fields[7],fields[7],now)]);
  }
  return j(await getBook(e,id));
 }
 if(p.endsWith('/config')&&method==='GET')return j({shipping:await ship(e),payos:configured(e)});
 if(p.endsWith('/config')&&method==='POST'){const b=await r.json(),shipping=num(b.shipping,0,2000000);await e.DB.prepare('UPDATE mi_physical_config SET shipping=? WHERE id=1').bind(shipping).run();return j({shipping})}
 if(p.endsWith('/orders')&&method==='GET'){
  const rows=(await e.DB.prepare("SELECT o.code,o.book_id,o.title,o.price,o.qty,o.shipping,o.amount,o.buyer,o.phone,o.address,o.status,o.shipping_status,o.created,o.expires,o.updated,m.review,m.link_id,m.released_at,m.release_note,CASE WHEN o.checkout_url='' THEN 1 ELSE 0 END AS no_link FROM mi_physical_orders o LEFT JOIN mi_payment_meta m ON m.code=o.code ORDER BY o.created DESC LIMIT 500").all()).results;
  return j(rows.map(({link_id,no_link,...o})=>({...o,reviewMessage:reviewMessage(o.review),canRelease:OPEN.includes(o.status)&&!!no_link&&!link_id&&o.expires+300000<=Date.now()&&o.review==='MISSING_PROVIDER_ORDER'})));
 }
 if(p.endsWith('/stock')&&method==='GET')return j((await e.DB.prepare('SELECT * FROM mi_physical_stock_log ORDER BY seq DESC LIMIT 500').all()).results);
 if(p.endsWith('/reconcile')&&method==='POST'){const b=await r.json(),o=await getOrder(e,Number(b.code));if(!o)fail('Không tìm thấy đơn',404);return j(await orderView(e,await refreshPhysical(e,o,{inspectClosed:true})))}
 if(p.endsWith('/cancel')&&method==='POST'){
  const b=await r.json(),o=await getOrder(e,Number(b.code));if(!o||!OPEN.includes(o.status))fail('Chỉ hủy đơn đang chờ thanh toán',409);
  const current=await refreshPhysical(e,o),m=await paymentMeta(e,o.code);
  if(!OPEN.includes(current.status))return j(await orderView(e,current));
  if(m?.review==='PARTIAL_PAYMENT')fail('Đơn đã nhận một phần tiền, cần đối soát trước khi hủy',409);
  try{await pay(e,'/'+o.code+'/cancel',{cancellationReason:'Mi on Mind huy don'});}
  catch(err){await setReview(e,o.code,'physical',reviewForError(err));throw err}
  return j(await orderView(e,await refreshPhysical(e,current)));
 }
 if(p.endsWith('/release-uncreated')&&method==='POST'){
  // Explicit administrator confirmation + an independent PayOS lookup after the payment deadline.
  // Not a general manual cancel or "mark paid" switch. Never release a known link or an ambiguous network error.
  const b=await r.json(),o=await getOrder(e,Number(b.code));
  if(!o||!OPEN.includes(o.status)||o.checkout_url||o.expires+300000>Date.now()||b.confirmedNoPayment!==true||String(b.verifyCode)!==String(o.code))fail('Điều kiện giải phóng tồn chưa đủ. Đối soát đúng mã đơn sau hạn thanh toán.',409);
  const m=await paymentMeta(e,o.code);
  if(m?.link_id||m?.review==='PARTIAL_PAYMENT'||m?.review==='LATE_PAYMENT')fail('Đơn đã có mã link hoặc tiền cần đối soát; không giải phóng thủ công.',409);
  try{const data=await pay(e,'/'+o.code);await assertProviderOrder(e,o,data,'physical');fail('PayOS đã có đơn, hãy dùng đối soát hoặc yêu cầu hủy PayOS.',409)}
  catch(err){if(!err.providerMissing){if(err.status!==409)await setReview(e,o.code,'physical',reviewForError(err));throw err}}
  const now=Date.now();
  const update=e.DB.prepare("UPDATE mi_physical_orders SET status='FAILED',updated=? WHERE code=? AND status IN ('PENDING','PROCESSING') AND checkout_url='' AND expires<=? AND NOT EXISTS(SELECT 1 FROM mi_payment_meta m WHERE m.code=mi_physical_orders.code AND (m.link_id!='' OR m.review IN ('LATE_PAYMENT','PARTIAL_PAYMENT')))").bind(now,o.code,now-300000);
  const audit=e.DB.prepare("INSERT INTO mi_payment_meta(code,scope,review,updated,release_note,released_at) SELECT code,'physical','RELEASED_NO_LINK',updated,'Admin đã kiểm tra đúng kênh PayOS, xác nhận không có giao dịch.',updated FROM mi_physical_orders WHERE code=? AND status='FAILED' AND updated=? ON CONFLICT(code) DO UPDATE SET review='RELEASED_NO_LINK',updated=excluded.updated,release_note=excluded.release_note,released_at=excluded.released_at").bind(o.code,now);
  const out=await e.DB.batch([update,audit]);if(!changed(out[0]))fail('Trạng thái đơn vừa thay đổi. Tải lại và đối soát.',409);
  return j(await orderView(e,await getOrder(e,o.code)));
 }
 if(p.endsWith('/shipping')&&method==='POST'){
  const b=await r.json(),o=await getOrder(e,Number(b.code)),steps=['NEW','PACKING','SHIPPED','DELIVERED'];
  if(!o||o.status!=='PAID'||steps.indexOf(b.status)!==steps.indexOf(o.shipping_status)+1)fail('Chỉ cập nhật tuần tự đơn đã thanh toán',409);
  const out=await e.DB.prepare('UPDATE mi_physical_orders SET shipping_status=?,updated=? WHERE code=? AND shipping_status=? AND status=\'PAID\'').bind(b.status,Date.now(),o.code,o.shipping_status).run();if(!changed(out))fail('Đơn vừa được cập nhật',409);return j({ok:true});
 }
 return j({error:'Không tìm thấy'},404);
}
export async function physicalWebhook(r,e){
 try{
  const body=await r.json();if(!await verifyWebhook(e,body))return j({error:'Chữ ký webhook không hợp lệ'},401);
  await ensurePhysical(e.DB);const o=await getOrder(e,Number(body.data.orderCode));if(!o)return j({ok:true,matched:false});
  const current=await refreshPhysical(e,o,{inspectClosed:true}),view=await orderView(e,current);return j({ok:true,status:current.status,needsReview:view.needsReview});
 }catch(err){return j({error:err.status?err.message:'Chưa đối soát được đơn'},err.status||503)}
}
export async function physical(r,e,p,auth){
 try{
  if(p.startsWith('/api/physical/admin/')&&!await auth(r,e))return j({error:'Cần đăng nhập Admin'},401);
  await ensurePhysical(e.DB);
  if(p.startsWith('/api/physical/admin/'))return await admin(r,e,p);
  if(p==='/api/physical/books'&&r.method==='GET'){const rows=(await e.DB.prepare("SELECT b.id,b.title,b.author,b.category,b.condition_label,b.description,b.image,b.price,b.stock,"+stockColumns+" FROM mi_physical_books b WHERE b.status='published' ORDER BY b.updated DESC LIMIT 500").all()).results;return j({books:rows,shipping:await ship(e),payos:configured(e)})}
  if(p==='/api/physical/create'&&r.method==='POST')return await create(r,e);
  if(p==='/api/physical/status'&&r.method==='GET'){const token=new URL(r.url).searchParams.get('token');if(!secretToken(token))fail('Mã truy cập không hợp lệ',404);const o=await getToken(e,await tokenHash(token));if(!o)fail('Không tìm thấy đơn',404);try{return j(await orderView(e,await refreshPhysical(e,o)))}catch{return j(await orderView(e,await getOrder(e,o.code)))}}
  return j({error:'Không tìm thấy'},404);
 }catch(err){return j({error:err.status?err.message:'Không xử lý được yêu cầu sản phẩm vật lý.'},err.status||500)}
}
export async function reconcileExpiredPhysical(e){
 await ensurePhysical(e.DB);if(!configured(e))return;
 const rows=(await e.DB.prepare("SELECT * FROM mi_physical_orders WHERE status IN ('PENDING','PROCESSING') AND expires<=? ORDER BY updated LIMIT 20").bind(Date.now()).all()).results;
 for(const o of rows){
  try{
   const current=await refreshPhysical(e,o),m=await paymentMeta(e,o.code);
   if(OPEN.includes(current.status)&&!m?.review){
    await pay(e,'/'+o.code+'/cancel',{cancellationReason:'Mi on Mind het han giu sach'});
    await refreshPhysical(e,current);
   }
  }catch(err){await setReview(e,o.code,'physical',reviewForError(err));await e.DB.prepare("UPDATE mi_physical_orders SET updated=? WHERE code=? AND status IN ('PENDING','PROCESSING')").bind(Date.now(),o.code).run()}
 }
 await e.DB.prepare('DELETE FROM mi_checkout_rate WHERE expires<?').bind(Date.now()).run();
}
