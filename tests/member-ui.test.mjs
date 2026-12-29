import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/master-public.js',import.meta.url),'utf8');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const wait=()=>new Promise(r=>setImmediate(r));
const paid={code:123,amount:59000,status:'PAID',created:'2026-12-29 01:00:00',items:[{id:'ebook',name:'Sổ tay <Mộc>',quantity:1,download:true}]};
const pending={code:124,amount:89000,status:'PENDING',checkoutUrl:'https://pay.example/mock',items:[{id:'unpaid',name:'Chưa trả tiền',quantity:1,download:true}]};
async function fixture({hash='#account',role='member',name='My <Trần>',rows=[paid,pending],fail=false,delay=null}={}){
 let loggedIn=role,shouldFail=fail,footer='';
 const events={},requests=[],app={innerHTML:''},content={innerHTML:'',querySelectorAll:()=>[]},notice={textContent:''};
 const location={hash,search:'',origin:'https://moc.example'};
 const c=vm.createContext({
  window:{MOC_CATALOG:{products:[],paymentReady:true,settings:{}},addEventListener(){}},
  $:id=>id==='app'?app:id==='ma-content'&&app.innerHTML.includes('id="ma-content"')?content:id==='moc-msg'?notice:null,
  esc:escape,safeUrl:u=>u&&/^https?:/.test(u)?u:'',
  MOC_CART:{rows:()=>[]},cart:[],render(){app.innerHTML='';content.innerHTML=''},location,URLSearchParams,
  document:{addEventListener(n,fn){(events[n]??=[]).push(fn)},querySelector(){return{insertAdjacentHTML(_pos,html){footer=html}}}},
  fetch:async(url,opt)=>{
   requests.push([url,opt?.method||'GET']);
   if(url==='/api/session')return {ok:true,json:async()=>({role:loggedIn,name})};
   if(url==='/api/orders'){if(delay)await delay;return shouldFail?{ok:false,json:async()=>({error:'Lỗi <tạm thời>'})}:{ok:true,json:async()=>rows}}
   if(url==='/api/orders/124')return {ok:true,json:async()=>pending};
   if(url==='/api/logout'){loggedIn=null;return {ok:true,json:async()=>({ok:true})}}
   if(url==='/api/member/login'||url==='/api/member/register'){loggedIn='member';return {ok:true,json:async()=>({ok:true})}}
   throw Error(url);
  },load:(_,d)=>d,save(){},FormData:class{constructor(t){this.fields=t.fields}*[Symbol.iterator](){yield*Object.entries(this.fields)}}
 });
 vm.runInContext(source,c);await wait();await wait();
 async function click(id='',dataset={}){
  const target={id,dataset,disabled:false,textContent:''};
  for(const handler of events.click)await handler({target});await wait();return target;
 }
 async function navigate(hash){location.hash=hash;vm.runInContext('render()',c);await wait()}
 async function login(value){const btn={value,innerHTML:'Đăng nhập',setAttribute(){},removeAttribute(){}};
  await events.submit[0]({target:{id:'member-form',fields:{username:'mytran',password:'password123456'}},submitter:btn,preventDefault(){}});await wait();}
 return {app,content,notice,click,navigate,requests,login,footer,allowOrders(){shouldFail=false}};
}
test('member dashboard renders live counts and recent orders, escapes user and order names, provides working links',async()=>{
 const f=await fixture();
 assert.match(f.app.innerHTML,/Xin chào, My &lt;Trần&gt;!/);
 assert.match(f.app.innerHTML,/href="#purchased"/);
 assert.match(f.app.innerHTML,/href="#daily"/);
 assert.match(f.content.innerHTML,/Đơn hàng<\/span><strong>2<\/strong>/);
 assert.match(f.content.innerHTML,/Chờ xử lý \/ thanh toán<\/span><strong>1<\/strong>/);
 assert.match(f.content.innerHTML,/Học liệu có thể tải<\/span><strong>1<\/strong>/);
 assert.match(f.content.innerHTML,/Sổ tay &lt;Mộc&gt;/);
 assert.match(f.content.innerHTML,/\/api\/orders\/123\/download\/ebook/);
 assert.doesNotMatch(f.content.innerHTML,/\/api\/orders\/124\/download/);
 assert.doesNotMatch(f.footer,/admin\.html/);
});
test('orders show actual payment status, QR and reconciliation; downloads only for paid orders',async()=>{
 const f=await fixture({hash:'#orders'});
 assert.match(f.content.innerHTML,/Đã thanh toán/);
 assert.match(f.content.innerHTML,/Chờ thanh toán/);
 assert.match(f.content.innerHTML,/href="https:\/\/pay.example\/mock"/);
 assert.match(f.content.innerHTML,/data-order-refresh="124"/);
 await f.click('',{orderRefresh:'124'});
 assert.ok(f.requests.some(x=>x[0]==='/api/orders/124'&&x[1]==='POST'));
 await f.navigate('#purchased');
 assert.match(f.content.innerHTML,/Thư viện của bạn/);
 assert.match(f.content.innerHTML,/\/api\/orders\/123\/download\/ebook/);
 assert.doesNotMatch(f.content.innerHTML,/124\/download|Chưa trả tiền/);
});
test('guest login and register preserve routes, Google entry, logout removes access to member content',async()=>{
 const f=await fixture({role:null});
 assert.match(f.app.innerHTML,/\/api\/auth\/google\/start/);
 assert.match(f.app.innerHTML,/id="member-form"/);
 assert.ok(!f.requests.some(x=>x[0]==='/api/orders'));
 await f.click('moc-auth-switch');
 assert.match(f.app.innerHTML,/value="register"/);
 await f.login('register');
 assert.match(f.app.innerHTML,/ma-shell/);
 assert.ok(f.requests.some(x=>x[0]==='/api/member/register'));
 await f.click('member-logout');
 assert.match(f.app.innerHTML,/id="member-form"/);
 assert.ok(f.requests.some(x=>x[0]==='/api/logout'));
 await f.navigate('#purchased');
 assert.match(f.app.innerHTML,/id="member-form"/);
});
test('empty and error states distinguish no orders from connection failure; retry works',async()=>{
 const f=await fixture({rows:[],fail:true});
 assert.match(f.content.innerHTML,/Chưa tải được dữ liệu/);
 assert.match(f.content.innerHTML,/Lỗi &lt;tạm thời&gt;/);
 f.allowOrders();await f.click('ma-retry');
 assert.match(f.content.innerHTML,/Bạn chưa có đơn hàng/);
 assert.match(f.content.innerHTML,/Học liệu có thể tải<\/span><strong>0<\/strong>/);
 await f.navigate('#purchased');assert.match(f.content.innerHTML,/Chưa có học liệu có thể tải/);
});
test('outdated dashboard fetch cannot repaint a different route',async()=>{
 let release;const delay=new Promise(r=>{release=r});
 const f=await fixture({delay});
 await f.navigate('#studio');release();await wait();await wait();
 assert.doesNotMatch(f.content.innerHTML,/Đơn hàng gần đây/);
});
