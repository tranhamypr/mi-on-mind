import {api} from './common.js';
import {orderToken,forgetToken,checkoutDestination} from './guest-orders.js?v=5131';
const notice=document.getElementById('detail-notice');
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-detail-buy],[data-detail-free]');if(!b)return;
 b.disabled=true;try{
  if(b.dataset.detailFree){
   const {user}=await api('reader/me');
   if(!user){sessionStorage.setItem('mi-return-book',location.pathname);location.assign('/account.html');return}
   const q=new URLSearchParams({kind:b.dataset.kind,id:b.dataset.detailFree});
   // Fetch with the authenticated cookie; surface expired-session/errors without opening a JSON page.
   const r=await fetch('/api/commerce/free?'+q,{cache:'no-store'});if(!r.ok)throw Error((await r.json()).error||'Chưa tải được');
   const href=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=href;a.download='mi-tai-lieu.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(href),60000);if(notice)notice.textContent='Đã chuẩn bị tải tài liệu.';b.disabled=false;return;
  }
  if(notice)notice.textContent='Đang tạo đơn PayOS…';
  const token=orderToken('digital',b.dataset.kind+':'+b.dataset.detailBuy);
  const result=await api('commerce/create',{kind:b.dataset.kind,id:b.dataset.detailBuy,guestToken:token});
  if(!result.token)throw Error('Chưa nhận được mã đơn. Không tạo đơn mới khi chưa đối soát.');
  if(result.token!==token)forgetToken(token);
  // Persist the recovery key before opening validated PayOS directly.
  location.assign(checkoutDestination('digital',result.token,result));
 }catch(err){if(notice)notice.textContent=err.message;b.disabled=false}
});
