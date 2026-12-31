import {api,esc,url} from './common.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const fail=message=>{$('#msg').textContent=message;$('#msg').hidden=false};
const error=new URLSearchParams(location.search).get('error');if(error)fail(({config:'Đăng nhập Google đang được thiết lập. Vui lòng quay lại sau.',domain:'Tên miền đăng nhập chưa được cấu hình đúng.',service:'Hệ thống tài khoản chưa kết nối được. Vui lòng thử lại sau.'})[error]||'Đăng nhập chưa thành công. Vui lòng thử lại.');
const statuses={PAID:'Đã thanh toán',PENDING:'Chờ thanh toán',PROCESSING:'Đang xử lý',CANCELLED:'Đã hủy',EXPIRED:'Hết hạn',FAILED:'Thất bại'};
const money=n=>Number(n).toLocaleString('vi-VN')+' đ',date=n=>n?new Date(Number(n)).toLocaleDateString('vi-VN'):'—',pay=o=>'/checkout.html?token='+encodeURIComponent(o.token);
const empty=(title,description,link,label)=>`<div class="member-empty"><span class="empty-symbol" aria-hidden="true">▤</span><h3>${title}</h3><p>${description}</p><a class="member-cta" href="${link}">${label} →</a></div>`;
let covers={},rows=[];
function bookShelf(orders){return orders.length?`<div class="member-books">${orders.map(o=>{const book=covers[(o.kind||"")+":"+o.bookid]||covers[o.bookid],img=book?.image&&url(book.image);return `<article class="member-book"><div class="member-book-cover">${img?`<img src="${img}" alt="Bìa ${esc(o.title)}" loading="lazy">`:`<span>${esc(o.title)}</span>`}</div><div class="member-book-body"><h3>${esc(o.title)}</h3><p>Đã mua · ${esc(date(o.created))}</p><a class="member-cta" href="${pay(o)}">Đọc / tải ebook →</a></div></article>`}).join('')}</div>`:empty('Bạn chưa có ebook nào','Những ebook đã thanh toán sẽ tự động xuất hiện trong thư viện của bạn.','/collections.html?kind=ebooks','Khám phá Ebook by Mi')}
function render(){
 const paid=rows.filter(o=>o.status==='PAID'),books=[...new Map(paid.map(o=>[(o.kind||"")+":"+(o.bookid||o.token),o])).values()];
 $('#stat-books').textContent=books.length;$('#stat-orders').textContent=rows.length;$('#stat-pending').textContent=rows.filter(o=>['PENDING','PROCESSING'].includes(o.status)).length;
 $('#overview-books').innerHTML=bookShelf(books.slice(0,3));$('#library-books').innerHTML=bookShelf(books);
 $('#orders-list').innerHTML=rows.length?`<div class="table-scroll"><table class="order-table"><thead><tr><th>Ebook / mã đơn</th><th>Ngày</th><th>Giá trị</th><th>Trạng thái</th><th></th></tr></thead><tbody>${rows.map(o=>`<tr><td><strong>${esc(o.title)}</strong><br><small>${o.code?'#'+esc(o.code):''}</small></td><td>${esc(date(o.created))}</td><td>${esc(money(o.amount))}</td><td><span class="order-status ${o.status==='PAID'?'paid':['PENDING','PROCESSING'].includes(o.status)?'':'closed'}">${esc(statuses[o.status]||'Chưa xác định')}</span></td><td><a href="${pay(o)}">${o.status==='PAID'?'Tải ebook':'Xem đơn'} →</a></td></tr>`).join('')}</tbody></table></div>`:empty('Chưa có đơn hàng','Đơn mua ebook sẽ được hiển thị tại đây.','/collections.html?kind=ebooks','Khám phá ebook');
}
async function loadOrders(){
 const btn=$('#refresh-orders');btn.disabled=true;$('#profile-msg').textContent='';
 try{const [o,p]=await Promise.all([api('reader/orders'),api('public').catch(()=>({}))]);rows=Array.isArray(o)?o:[];covers=Object.fromEntries([...(p.ebooks||[]),...(p.classics||[])].flatMap(x=>[[x.id,x],[(x.recordKind||"")+":"+x.id,x]]));render()}
 catch(e){for(const id of ['overview-books','library-books','orders-list'])$('#'+id).textContent='Chưa tải được dữ liệu. Vui lòng chọn Tải lại trong Đơn hàng.';for(const id of ['stat-books','stat-orders','stat-pending'])$('#'+id).textContent='—';$('#profile-msg').textContent=e.message}
 finally{btn.disabled=false}
}
function selectView(){const key=location.hash.slice(1),view=['overview','library','orders','settings'].includes(key)?key:'overview';$$('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!==view);$$('[data-view]').forEach(x=>{const on=x.dataset.view===view;x.classList.toggle('active',on);if(on)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')})}
try{
 const {user}=await api('reader/me');
 if(user){
  $('#auth-shell').hidden=true;$('#profile').hidden=false;document.body.classList.add('signed-in');
  const name=user.name||user.email;$('#greeting').textContent='Xin chào, '+name;$('#sidebar-name').textContent=name;$('#account-name').textContent=user.name||'—';$('#email').textContent=user.email;
  $('#avatar').textContent=(user.name||user.email).trim().split(/\s+/).slice(0,2).map(w=>w[0]?.toUpperCase()).join('');
  const next=sessionStorage.getItem('mi-return-book');sessionStorage.removeItem('mi-return-book');
  if(next&&(/^(?:\/ebook|\/sach-co|\/tai-lieu)\/[\w-]{1,100}$/.test(next)||/^\/checkout\.html\?token=[\w-]{10,150}$/.test(next)||/^\/collections\.html\?kind=(ebooks|classics)#item-[a-zA-Z0-9_%.-]+$/.test(next)))location.replace(next);
  else{selectView();window.addEventListener('hashchange',selectView);$('#refresh-orders').onclick=loadOrders;await loadOrders()}
 }
}catch(e){fail('Chưa kết nối được hệ thống tài khoản. Vui lòng thử lại sau.')}
$('#logout').onclick=async()=>{try{await api('reader/logout',{});location.assign('/account.html')}catch(e){$('#profile-msg').textContent=e.message}};
