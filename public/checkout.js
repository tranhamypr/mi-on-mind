import {forgetToken,paymentUrl} from './guest-orders.js?v=5131';
const t=new URLSearchParams(location.search).get('token')||'',q='?token='+encodeURIComponent(t);
const $=id=>document.getElementById(id),s=$('status'),a=$('download'),b=$('refresh'),c=$('continue'),login=$('login'),note=$('note');
let timer,busy=false,attempts=0;
const statuses={PAID:'Đã thanh toán',PENDING:'Chờ thanh toán',PROCESSING:'Đang xác nhận',CANCELLED:'Đã hủy',EXPIRED:'Hết hạn',FAILED:'Thất bại'};
async function check(){
 if(busy)return;busy=true;clearTimeout(timer);b.disabled=true;a.hidden=c.hidden=login.hidden=true;
 try{
  if(!t)throw Error('Không tìm thấy mã đơn. Mở đơn hàng trong tài khoản.');
  const res=await fetch('/api/commerce/status'+q,{cache:'no-store'}),d=await res.json();
  if(!res.ok){if(res.status===403){login.hidden=false;sessionStorage.setItem('mi-return-book','/checkout.html'+q)}throw Error(d.error||'Chưa kiểm tra được đơn')}
  s.textContent=d.title+' · '+Number(d.amount).toLocaleString('vi-VN')+' đ · '+(statuses[d.status]||'Chưa xác nhận');
  a.hidden=d.status!=='PAID';a.href='/api/commerce/download'+q;
  if(['PENDING','PROCESSING'].includes(d.status)){
    if(paymentUrl(d.checkoutUrl)&&!d.needsReview){c.href=paymentUrl(d.checkoutUrl);c.hidden=false}
    note.textContent=d.needsReview?(d.message||'Chưa xác nhận được PayOS. Không thanh toán lần nữa.'):(c.hidden?'Đơn chưa có link được lưu. Không mua lại; nếu cần, liên hệ Mi để đối soát mã đơn.':'Nếu đã chuyển khoản, không thanh toán lần nữa. Trang sẽ tự kiểm tra.');
    if(!document.hidden&&attempts++<12)timer=setTimeout(check,10000);
  } else if(d.status==='PAID')note.textContent='Bạn có quyền tải file PDF gắn với đơn đã mua, kể cả khi ebook được chỉnh sửa.';
  else if(d.needsReview)note.textContent=d.message||'Đơn cần đối soát.';else {forgetToken(t);note.textContent='Đơn đã kết thúc. Quay lại cửa hàng nếu bạn cần tạo đơn khác.';}
 }catch(e){s.textContent=e.message;note.textContent='Chưa xác nhận được trạng thái. Không thanh toán lại hoặc tạo đơn mới khi chưa đối soát.'}
 finally{b.disabled=false;busy=false}
}
b.onclick=()=>{attempts=0;void check()};window.addEventListener('pagehide',()=>clearTimeout(timer));document.addEventListener('visibilitychange',()=>{if(!document.hidden)void check()});void check();

const copy=$('copy-link');if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/checkout.html'+q);copy.textContent='Đã sao chép'}catch{window.prompt('Sao chép đường dẫn đơn:',location.origin+'/checkout.html'+q)}};
