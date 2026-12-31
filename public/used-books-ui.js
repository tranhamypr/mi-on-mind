import {esc,url} from './common.js';
export const cash=n=>Number(n||0).toLocaleString('vi-VN')+' đ';
export const genres=['Văn học','Triết học & nhân sinh','Tâm lý học','Phát triển bản thân','Nuôi dạy con','Lịch sử & văn hóa','Kinh tế & kinh doanh','Khoa học','Nghệ thuật','Ngoại văn','Khác'];
export const statusLabel=s=>({PENDING:'Chờ thanh toán',PROCESSING:'Đang xác nhận',PAID:'Đã thanh toán',CANCELLED:'Đã hủy',EXPIRED:'Hết hạn',FAILED:'Thất bại',NEW:'Chờ xử lý',PACKING:'Đang đóng gói',SHIPPED:'Đang giao',DELIVERED:'Đã giao',draft:'Đang ẩn',published:'Đang công khai'})[s]||'Chưa xác định';
export const stockLabel=b=>Number(b.stock)>0?'Còn '+b.stock+' cuốn'+(Number(b.reserved)>0?' · đang giữ '+b.reserved:''):Number(b.reserved)>0?'Đang giữ hàng':Number(b.sold)>0?'Đã bán':'Hết sách';
export const bookLink=id=>'/sach-cu-cua-my.html?id='+encodeURIComponent(id);
export const image=b=>b.image&&url(b.image)?`<img src="${url(b.image)}" alt="Bìa ${esc(b.title)}" loading="lazy">`:`<div class="used-placeholder">${esc(b.title)}</div>`;
export const card=b=>`<article class="used-card"><a href="${bookLink(b.id)}">${image(b)}</a><small>${esc(b.category)} · ${esc(b.condition_label)}</small><h3><a href="${bookLink(b.id)}">${esc(b.title)}</a></h3><p>${esc(b.author)}</p><strong>${cash(b.price)}</strong><small>${stockLabel(b)}</small><a class="used-cta secondary" href="${bookLink(b.id)}">Xem chi tiết</a></article>`;
export const filterBooks=(rows,genre,q)=>{const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();return rows.filter(b=>(!genre||b.category===genre)&&(!q||fold(b.title+' '+b.author+' '+b.description).includes(fold(q))))};
