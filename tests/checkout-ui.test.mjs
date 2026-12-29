import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/master-public.js',import.meta.url),'utf8');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const physical={id:'a',name:'Trà & thảo mộc',kind:'physical',price:89000,image:'/assets/kitchen.webp'};
const digital={id:'b',name:'Sổ tay Mộc',kind:'digital',price:59000,image:''};
async function fixture(rows,{ready=true,role='member',name='Nguyễn Minh Anh'}={}){
 const app={innerHTML:'',querySelectorAll(){return []}},notice={textContent:''},store=new Map(),requests=[],events={};
 const loc={hash:'#checkout',search:'',origin:'https://moc.example',assign(u){this.url=u}};
 const c=vm.createContext({
  window:{MOC_CATALOG:{products:[physical,digital],paymentReady:ready,settings:{}} ,addEventListener(){}},
  $:id=>id==='app'?app:id==='moc-msg'?notice:null,esc:escape,safeUrl:u=>u||'',
  MOC_CART:{rows:()=>rows,persist(v){store.set('cart',v)}},cart:rows.map(r=>r.product.id),
  render(){},location:loc,URLSearchParams,
  document:{addEventListener(n,fn){(events[n]??=[]).push(fn)},querySelector(){return {insertAdjacentHTML(){}}}},
  fetch:async(url,opt)=>{
   if(url==='/api/session')return {ok:true,json:async()=>({role,name})};
   if(url==='/api/orders'){requests.push(JSON.parse(opt.body));if(requests.length===1)return {ok:false,json:async()=>({error:'Lỗi giả lập'})};return {ok:true,json:async()=>({status:'PENDING',checkoutUrl:'https://pay.example/mock'})}}
   throw Error(url);
  },
  load:(k,d)=>store.get(k)??d,save:(k,v)=>store.set(k,v),
  localStorage:{removeItem(k){store.delete(k)}},
  crypto:{randomUUID:()=>String(Math.random())},
  FormData:class {constructor(t){this.data=t.fields}*[Symbol.iterator](){yield*Object.entries(this.data)}}
 });
 vm.runInContext(source,c);
 await new Promise(resolve=>setImmediate(resolve));
 const submit=async fields=>{
  const btn={disabled:false,innerHTML:'original',setAttribute(){},removeAttribute(){}};
  await events.submit[0]({target:{id:'checkout-form',fields},submitter:btn,preventDefault(){}});
  return btn;
 };
 return {app,notice,store,requests,submit,loc};
}
test('mixed checkout: escapes content, shows physical shipping, computes exact total and respects PayOS retry identity',async()=>{
 const f=await fixture([{product:physical,quantity:2},{product:digital,quantity:1}],{name:'A "B" <C>'});
 assert.match(f.app.innerHTML,/Thông tin người nhận/);
 assert.match(f.app.innerHTML,/value="A &quot;B&quot; &lt;C&gt;"/);
 assert.match(f.app.innerHTML,/Trà &amp; thảo mộc/);
 assert.match(f.app.innerHTML,/237\.000 ₫/);
 assert.match(f.app.innerHTML,/Sản phẩm vật lý/);
 assert.match(f.app.innerHTML,/Sản phẩm số/);
 assert.match(f.app.innerHTML,/name="address" required/);
 const fields={name:'Tên khách',phone:'0123456789',address:'Địa chỉ'};
 const btn=await f.submit(fields);
 assert.equal(f.notice.textContent,'Lỗi giả lập');
 assert.equal(btn.disabled,false);
 await f.submit(fields);
 assert.deepEqual(f.requests[0],f.requests[1]);
 assert.deepEqual(f.requests[1].items,[{id:'a',quantity:2},{id:'b',quantity:1}]);
 assert.deepEqual(f.requests[1].shipping,fields);
 assert.equal(f.loc.url,'https://pay.example/mock');
 assert.equal(f.store.get('cart').length,0);
});
test('digital-only uses account name, does not collect shipping and sends empty shipping',async()=>{
 const f=await fixture([{product:digital,quantity:1}]);
 assert.match(f.app.innerHTML,/Thông tin tài khoản/);
 assert.match(f.app.innerHTML,/Nguyễn Minh Anh/);
 assert.match(f.app.innerHTML,/59\.000 ₫/);
 assert.doesNotMatch(f.app.innerHTML,/name="address"|name="phone"/);
 await f.submit({});await f.submit({});
 assert.deepEqual(f.requests[0].shipping,{});
});
test('disabled payment, empty cart and anonymous member never submit orders',async()=>{
 const rows=[{product:physical,quantity:1}];
 const disabled=await fixture(rows,{ready:false});
 assert.match(disabled.app.innerHTML,/type="submit" class="mc-primary" disabled/);
 await disabled.submit({});assert.equal(disabled.requests.length,0);
 const empty=await fixture([]);
 assert.match(empty.app.innerHTML,/Giỏ hàng đang trống/);
 assert.doesNotMatch(empty.app.innerHTML,/id="checkout-form"/);
 await empty.submit({});assert.equal(empty.requests.length,0);
 const guest=await fixture(rows,{role:null});
 assert.match(guest.app.innerHTML,/id="member-form"/);
 await guest.submit({});assert.equal(guest.requests.length,0);
});
