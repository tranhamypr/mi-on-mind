import {api,esc,url} from './common.js';
import {detailPath} from './catalog.js';
const money=n=>Number(n).toLocaleString('vi-VN')+' đ';
const isCollection=!!document.querySelector('[data-collection-page]');
const kinds=['ebooks','classics'];
function card(x,k,expanded=false){
 const img=x.image&&url(x.image),preview=!x.free&&x.preview&&url(x.preview),id=encodeURIComponent(x.id),target=detailPath(k,x.id);
 return `<article class="store-card" id="item-${esc(id)}"><a class="store-cover" href="${esc(target)}" aria-label="Xem ${esc(x.title)}">${img?`<img src="${img}" alt="Bìa ${esc(x.title)}" loading="lazy">`:`<span class="store-cover-placeholder">${esc(x.title)}</span>`}</a><h3><a href="${esc(target)}">${esc(x.title)}</a></h3><p class="store-author">${esc(x.author||(k==='ebooks'?'Mi':'Bản dịch AI'))}</p>${expanded&&x.description?`<p>${esc(x.description)}</p>`:''}<span class="store-price">${x.free?'Miễn phí':Number(x.price)>=2000?money(x.price):'Chưa có giá bán'}</span><div class="store-actions">${preview?`<a class="preview" href="${preview}" target="_blank" rel="noopener noreferrer">Đọc thử</a>`:''}<a class="purchase" href="${esc(target)}">${x.free?'Chi tiết &amp; tải':'Chi tiết &amp; mua'}</a></div></article>`;
}
try{const data=await api('public');for(const el of document.querySelectorAll('[data-store]')){const k=el.dataset.store;if(!kinds.includes(k))continue;const records=Array.isArray(data[k])?data[k]:[];const rows=isCollection?records:records.slice(0,8);el.innerHTML=rows.map(x=>card(x,k,isCollection)).join('')||'<p class="store-empty">Chưa có ebook xuất bản trong danh mục này.</p>'}if(isCollection&&location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'})}
catch{for(const el of document.querySelectorAll('[data-store]'))el.innerHTML='<p class="store-empty">Chưa tải được danh sách sách. Vui lòng tải lại trang.</p>'}
