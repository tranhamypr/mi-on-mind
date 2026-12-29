import {api,esc,url} from './common.js';
const money=n=>Number(n).toLocaleString('vi-VN')+' đ';
const isCollection=!!document.querySelector('[data-collection-page]');
const kinds=['ebooks','classics'];
function card(x,k,expanded=false){
 const img=x.image&&url(x.image),preview=x.preview&&url(x.preview),available=x.available===true&&Number(x.price)>=2000;
 const id=encodeURIComponent(x.id), target='/collections.html?kind='+k+'#item-'+id;
 return `<article class="store-card" id="item-${esc(id)}"><a class="store-cover" href="${esc(target)}" aria-label="Xem ${esc(x.title)}">${img?`<img src="${img}" alt="Bìa ${esc(x.title)}" loading="lazy">`:`<span class="store-cover-placeholder">${esc(x.title)}</span>`}</a><h3>${esc(x.title)}</h3><p class="store-author">${esc(x.author|| (k==='ebooks'?'Mi':'Bản dịch AI'))}</p>${expanded?`<details open><summary>Giới thiệu</summary><p>${esc(x.description||'')}</p><p>${esc(x.content||'')}</p>${x.source?`<p><strong>Nguồn:</strong> ${esc(x.source)}</p>`:''}</details>`:''}<span class="store-price">${Number(x.price)>=2000?money(x.price):'Chưa mở bán'}</span><div class="store-actions">${preview?`<a class="preview" href="${preview}" target="_blank" rel="noopener noreferrer">Đọc thử</a>`:`<a class="preview" href="${esc(target)}">Chi tiết</a>`}<button class="purchase" type="button" data-buy="${esc(x.id)}" data-kind="${k}" ${available?'':'disabled'}>${available?'Mua ebook':'Chưa mở bán'}</button></div></article>`;
}
async function buy(e){
 const b=e.target.closest('[data-buy]');if(!b)return;
 const notice=b.closest('.store-shelf')?.querySelector('.store-notice')||document.querySelector('.store-notice');b.disabled=true;
 try{if(notice){notice.hidden=false;notice.textContent='Đang kiểm tra tài khoản…'}
 const {user}=await api('reader/me');
 if(!user){sessionStorage.setItem('mi-return-book','/collections.html?kind='+b.dataset.kind+'#item-'+encodeURIComponent(b.dataset.buy));location.assign('/account.html');return}
 const d=await api('commerce/create',{kind:b.dataset.kind,id:b.dataset.buy});if(d.alreadyPurchased){location.assign('/account.html#library');return}
 const checkout=new URL(d.checkoutUrl);if(checkout.protocol!=='https:')throw Error('Đường dẫn thanh toán không hợp lệ');
 location.assign(checkout.href);
 }catch(err){if(notice){notice.hidden=false;notice.textContent=err.message}b.disabled=false}
}
document.addEventListener('click',buy);
try{const data=await api('public');for(const el of document.querySelectorAll('[data-store]')){const k=el.dataset.store;if(!kinds.includes(k))continue;const records=Array.isArray(data[k])?data[k]:[];const rows=isCollection?records:records.slice(0,8);el.innerHTML=rows.map(x=>card(x,k,isCollection)).join('')||'<p class="store-empty">Chưa có ebook xuất bản trong danh mục này.</p>'}if(isCollection&&location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'})}
catch{for(const el of document.querySelectorAll('[data-store]'))el.innerHTML='<p class="store-empty">Chưa tải được danh sách sách. Vui lòng tải lại trang.</p>'}
