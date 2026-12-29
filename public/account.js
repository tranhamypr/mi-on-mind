import {api,esc} from './common.js';
const $=s=>document.querySelector(s);
function fail(message){$('#msg').textContent=message;$('#msg').hidden=false}
const error=new URLSearchParams(location.search).get('error');if(error)fail(({config:'Đăng nhập Google đang được thiết lập. Vui lòng quay lại sau.',domain:'Tên miền đăng nhập chưa được cấu hình đúng.',service:'Hệ thống tài khoản chưa kết nối được. Vui lòng thử lại sau.'})[error]||'Đăng nhập chưa thành công. Vui lòng thử lại.');
try{
 const {user}=await api('reader/me');
 if(user){
  $('#auth-shell').hidden=true;$('#profile').hidden=false;
  $('#greeting').textContent='Xin chào, '+(user.name||user.email);$('#email').textContent=user.email;
  const next=sessionStorage.getItem('mi-return-book');sessionStorage.removeItem('mi-return-book');
  if(next&&/^\/collections\.html\?kind=(ebooks|classics)#item-[a-zA-Z0-9_%.-]+$/.test(next)){location.replace(next)}
  else{try{const rows=await api('reader/orders');$('#orders').innerHTML=rows.map(o=>`<div class="order"><div><strong>${esc(o.title)}</strong><p>${Number(o.amount).toLocaleString('vi-VN')} đ · ${o.status==='PAID'?'Đã thanh toán':esc(o.status==='CANCELLED'?'Đã hủy':'Chờ xác nhận')}</p></div><a href="/checkout.html?token=${encodeURIComponent(o.token)}">${o.status==='PAID'?'Tải ebook':'Xem đơn hàng'} →</a></div>`).join('')||'<p>Bạn chưa mua ebook nào.</p>'}catch(e){$('#orders').textContent=e.message}}
 }
}catch(e){fail('Chưa kết nối được hệ thống tài khoản. Vui lòng thử lại sau.')}
$('#logout').onclick=async()=>{try{await api('reader/logout',{});location.assign('/account.html')}catch(e){$('#profile-msg').textContent=e.message}};
