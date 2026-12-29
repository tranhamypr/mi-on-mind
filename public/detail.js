import {api} from './common.js';
const notice=document.getElementById('detail-notice');
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-detail-buy]');if(!b)return;
 b.disabled=true;try{
  if(notice)notice.textContent='Đang kiểm tra tài khoản và đơn hàng…';
  const {user}=await api('reader/me');
  if(!user){sessionStorage.setItem('mi-return-book',location.pathname);location.assign('/account.html');return}
  const result=await api('commerce/create',{kind:b.dataset.kind,id:b.dataset.detailBuy});
  if(result.alreadyPurchased){location.assign('/account.html#library');return}
  if(result.needsReview){location.assign('/checkout.html?token='+encodeURIComponent(result.token));return}
  const checkout=new URL(result.checkoutUrl);
  if(checkout.protocol!=='https:'||!['pay.payos.vn','payos.vn'].includes(checkout.hostname))throw Error('Đường dẫn payOS không hợp lệ.');
  location.assign(checkout.href);
 }catch(err){if(notice)notice.textContent=err.message;b.disabled=false}
});
