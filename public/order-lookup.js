import {savedOrders,lookupUrl} from './guest-orders.js?v=5131';
import {api,esc} from './common.js';
import {statusLabel,cash} from './used-books-ui.js';
const rows=savedOrders(),box=document.querySelector('#saved');
box.innerHTML=rows.map((x,i)=>`<p id="saved-${i}"><a href="${lookupUrl(x.type,x.token)}">${x.type==='physical'?'Đơn sách cũ':'Đơn ebook'} · Xem đơn →</a></p>`).join('')||'<p>Chưa có đơn lưu trên thiết bị này.</p>';
// No automatic requests for all saved keys. Check only when the customer explicitly opens an order.
document.querySelector('#lookup').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);let key=String(f.get('key')).trim(),type=f.get('type');try{if(key.includes('?')){const u=new URL(key,location.origin);if(u.origin!==location.origin||!['/checkout.html','/don-sach-cu.html'].includes(u.pathname))throw Error();type=u.pathname==='/don-sach-cu.html'?'physical':'digital';key=u.searchParams.get('token')||''}if(!/^[a-zA-Z0-9-]{64,80}$/.test(key))throw Error();location.assign(lookupUrl(type,key))}catch{document.querySelector('#message').textContent='Mã hoặc đường dẫn không hợp lệ.'}};
