import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
import {physicalSchemaGaps} from '../src/physical-schema.js';
import {sign,webhookString} from '../src/commerce.js';
import {checkoutDestination,orderToken,savedOrders} from '../public/guest-orders.js';
import {stockLabel} from '../public/used-books-ui.js';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(sql){const stmt=db.prepare(sql);const wrap=(args=[])=>({bind:(...a)=>wrap(a),first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return wrap()},batch:async stmts=>{db.exec('BEGIN');try{const res=await Promise.all(stmts.map(x=>x.run()));db.exec('COMMIT');return res}catch(e){db.exec('ROLLBACK');throw e}}};
const origin='https://mi.test',env={DB,EBOOKS:{head:async()=>({httpMetadata:{contentType:'application/pdf'}}),get:async k=>({body:'%PDF-'+k})},PAYOS_CLIENT_ID:'test',PAYOS_API_KEY:'test',PAYOS_CHECKSUM_KEY:'test',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',ADMIN_PASSWORD:'test-admin-123456'};
const hash=async t=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))).toString('hex');
db.prepare('INSERT INTO sessions VALUES (?,?)').run(await hash('admin'),Date.now()+1000000);
const req=(path,body,cookie='')=>worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.8'},...(body?{body:JSON.stringify(body)}:{})}),env);
const admin='mom_admin=admin',providers=new Map();
const {PHYSICAL_SQL}=await import('../src/physical-schema.js');
db.exec('DROP TABLE mi_payment_meta');
let gaps=await physicalSchemaGaps(DB);assert.ok(gaps.includes('bảng mi_payment_meta'));
await req('/api/physical/books');assert.deepEqual(await physicalSchemaGaps(DB),[]);
for(let i=0;i<2;i++)db.exec(readFileSync(new URL('../migration-v5.13.1-commerce.sql',import.meta.url),'utf8'));
let mode='normal',offline=false,createCalls=0;
const pack=async data=>Response.json({code:'00',data,signature:await sign('test',webhookString(data))});
const missing=()=>Response.json({code:'01',desc:'not found'});
globalThis.fetch=async(u,opts)=>{
 const parts=new URL(u).pathname.split('/').filter(Boolean);
 if(offline)throw Error('network unavailable');
 if(parts.at(-1)==='cancel'){const o=providers.get(Number(parts.at(-2)));if(!o)return missing();o.status='CANCELLED';return pack(o)}
 if(opts.method==='POST'){
  const b=JSON.parse(opts.body);createCalls++;
  assert.ok(Number.isSafeInteger(b.orderCode));
  assert.ok(Number.isSafeInteger(b.expiredAt),'Both digital and physical request actual expiry.');
  if(mode==='no-order')return Response.json({code:'01',desc:'test rejection'});
  const id=b.orderCode.toString(16).padStart(32,'0'),data={id,orderCode:b.orderCode,amount:b.amount,amountPaid:0,status:'PENDING',checkoutUrl:'https://pay.payos.vn/web/'+id};
  providers.set(b.orderCode,data);
  if(mode==='wrong-link')return pack({...data,orderCode:b.orderCode+1,amount:1});
  return pack({...data,paymentLinkId:id});
 }
 const data=providers.get(Number(parts.at(-1)));return data?pack(data):missing();
};
const insert=(id)=>db.prepare("INSERT INTO records(kind,id,data) VALUES('resources',?,?)").run(id,JSON.stringify({title:'PDF '+id,price:5000,fullKey:'pdf',status:'published'}));
insert('file');insert('other');
const token=c=>c.repeat(64);
const digital=(t,id='file')=>req('/api/commerce/create',{kind:'resources',id,guestToken:token(t)});
const signedHook=async code=>{const data={orderCode:code};return req('/api/commerce/webhook',{data,signature:await sign('test',webhookString(data))})};
const cron=async()=>{let job;await worker.scheduled({},env,{waitUntil:p=>{job=p}});await job};
const review=code=>db.prepare('SELECT * FROM mi_payment_meta WHERE code=?').get(code)?.review;
const ecode=t=>db.prepare('SELECT code FROM ebook_orders WHERE token=?').get(token(t)).code;
const rate=()=>db.prepare('SELECT COALESCE(SUM(n),0) n FROM mi_checkout_rate').get().n;
// Invalid or unavailable products do not consume the valid-order quota.
assert.equal((await digital('a','missing')).status,422);assert.equal(rate(),0);
mode='wrong-link';
let r=await digital('a');let d=await r.json();assert.equal(d.needsReview,true);assert.equal(d.checkoutUrl,undefined);assert.equal(review(ecode('a')),'MISMATCH');
const book=await(await req('/api/physical/admin/books',{title:'Book',category:'Test',condition_label:'Good',price:5000,stock:3,status:'published'},admin)).json();
const form=t=>({id:book.id,qty:1,buyer:'Test Buyer',phone:'0900000000',address:'Testing address',token:token(t)});
const stock=()=>db.prepare('SELECT stock FROM mi_physical_books WHERE id=?').get(book.id).stock;
const before=rate();assert.equal((await req('/api/physical/create',{...form('b'),qty:50})).status,400);assert.equal(rate(),before);
d=await(await req('/api/physical/create',form('b'))).json();assert.equal(d.needsReview,true);assert.equal(d.checkoutUrl,null);assert.equal(review(d.code),'MISMATCH');assert.equal(stock(),2);
mode='normal';
const valid=await(await req('/api/physical/create',form('c'))).json();assert.match(valid.checkoutUrl,/^https:\/\/pay.payos.vn\/web\//);assert.equal(stock(),1);
const validProvider=providers.get(valid.code);
validProvider.status='PAID';validProvider.amountPaid=1;assert.equal((await signedHook(valid.code)).status,409);assert.equal(review(valid.code),'PARTIAL_PAYMENT');
validProvider.amountPaid=5000;assert.equal((await signedHook(valid.code)).status,200);assert.equal(review(valid.code),'');assert.equal(stock(),1);
mode='no-order';
const unavailable=await(await req('/api/physical/create',form('d'))).json();assert.equal(unavailable.needsReview,true);assert.equal(stock(),0);
const pub=(await(await req('/api/physical/books')).json()).books[0];assert.equal(pub.stock,0);assert.equal(pub.reserved,2);assert.equal(pub.sold,1);assert.equal(stockLabel(pub),'Đang giữ hàng');
const requestRelease=(code,confirmed=true,cookie=admin)=>req('/api/physical/admin/release-uncreated',{code,verifyCode:String(code),confirmedNoPayment:confirmed},cookie);
assert.equal((await requestRelease(unavailable.code,true,'')).status,401);
assert.equal((await requestRelease(unavailable.code)).status,409);
db.prepare('UPDATE mi_physical_orders SET expires=? WHERE code=?').run(Date.now()-600000,unavailable.code);
await cron();assert.equal(review(unavailable.code),'MISSING_PROVIDER_ORDER');
assert.equal((await requestRelease(unavailable.code,false)).status,409);
offline=true;assert.equal((await requestRelease(unavailable.code)).status,503);assert.equal(stock(),0);offline=false;
assert.equal((await requestRelease(unavailable.code)).status,200);assert.equal(review(unavailable.code),'RELEASED_NO_LINK');assert.equal(stock(),1);
assert.equal((await requestRelease(unavailable.code)).status,409);assert.equal(stock(),1);
// A late payment on the released order must never consume stock or silently disappear.
const lateId=unavailable.code.toString(16).padStart(32,'0');
providers.set(unavailable.code,{id:lateId,orderCode:unavailable.code,amount:5000,amountPaid:5000,status:'PAID'});
const late=await(await signedHook(unavailable.code)).json();assert.equal(late.status,'FAILED');assert.equal(late.needsReview,true);assert.equal(review(unavailable.code),'LATE_PAYMENT');assert.equal(stock(),1);
assert.equal((await req('/api/physical/admin/shipping',{code:unavailable.code,status:'PACKING'},admin)).status,409);
// Digital failed creation can be closed only after the deadline and a confirmed explicit missing provider response.
const missed=await(await digital('e','other')).json();assert.equal(missed.needsReview,true);const ec=ecode('e');
db.prepare('UPDATE ebook_orders SET created=? WHERE code=?').run(Date.now()-2200000,ec);
r=await req('/api/commerce/release-uncreated',{code:ec,verifyCode:String(ec),confirmedNoPayment:true},admin);assert.equal(r.status,200);
const digitalClosed=await(await req('/api/commerce/status?token='+token('e'))).json();assert.equal(digitalClosed.status,'FAILED');assert.equal(digitalClosed.needsReview,undefined);
mode='normal';const good=await(await digital('f','other')).json();assert.match(good.checkoutUrl,/^https:\/\/pay.payos.vn\/web\//);const gc=ecode('f');
providers.get(gc).status='PAID';providers.get(gc).amountPaid=5000;assert.equal((await signedHook(gc)).status,200);assert.equal(await(await req('/api/commerce/download?token='+token('f'))).text(),'%PDF-pdf');
// A mismatching GET link id cannot grant access, even for an otherwise plausible paid response.
const another=await(await digital('1')).json();assert.ok(another.checkoutUrl);const ac=ecode('1');providers.get(ac).status='PAID';providers.get(ac).amountPaid=5000;providers.get(ac).id='0'.repeat(32);
assert.equal((await signedHook(ac)).status,409);assert.equal(review(ac),'MISMATCH');
// Recovery persistence and explicit fallback when storage is unavailable.
const local=new Map();globalThis.localStorage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k),key:i=>[...local.keys()][i],get length(){return local.size}};
const dest=checkoutDestination('digital',token('f'),good);assert.equal(dest,good.checkoutUrl);assert.ok(savedOrders().some(o=>o.token===token('f')));
assert.equal(checkoutDestination('physical',token('c'),{...valid,needsReview:true}),'/don-sach-cu.html?token='+token('c'));
globalThis.localStorage={getItem(){throw Error('denied')},setItem(){throw Error('denied')}};
assert.equal(checkoutDestination('digital',token('a'),good),'/checkout.html?token='+token('a'));
assert.equal(orderToken('physical','retry'),orderToken('physical','retry'));
console.log('PASS V5.13.1: schema review, strict PayOS create/status, invalid-order quota, reservation labels, safe manual release, late/partial payment review, PDF entitlement, direct checkout and storage fallback');
