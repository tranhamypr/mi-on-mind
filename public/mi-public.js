import {api,esc,url} from './common.js';
const nav=document.querySelector('#mi-reader-link');
api('reader/me').then(({user})=>{if(user&&nav)nav.textContent='Tài khoản của tôi';}).catch(()=>{});
const money=n=>Number(n||0).toLocaleString('vi-VN')+' đ';
try{
 const data=await api('public');
 for(const el of document.querySelectorAll('[data-mi-collection]')){
 const k=el.dataset.miCollection, rows=(data[k]||[]).slice(0,6);
 el.innerHTML=rows.map(x=>`<article class="card">${x.image?`<img src="${url(x.image)}" alt="${esc(x.title)}" loading="lazy">`:''}<h3>${esc(x.title)}</h3><p>${esc(x.description)}</p>${k==='health'?'':`<strong>${money(x.price)}</strong><p>${x.preview?`<a href="${url(x.preview)}" target="_blank" rel="noopener">Đọc thử</a>`:''}</p>`}<a class="btn" href="${k==='health'?'/health.html#tools':'/collections.html?kind='+k+'#item-'+encodeURIComponent(x.id)}">${k==='health'?'Đọc tiếp':'Xem sách và mua'}</a></article>`).join('')||'<p>Mi đang chuẩn bị nội dung cho danh mục này.</p>';
 }
}catch{for(const el of document.querySelectorAll('[data-mi-collection]'))el.textContent='Chưa tải được nội dung. Vui lòng thử lại.';}
