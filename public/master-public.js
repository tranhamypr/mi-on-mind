(()=>{
 const catalogLive=window.MOC_CATALOG,items=catalogLive.products,app=$('app'),cash=n=>Number(n).toLocaleString('vi-VN')+' ₫';
 let role=null,sessionName='',busy=false,memberViewToken=0;
 const api=async(path,method='GET',b)=>{const r=await fetch('/api/'+path,{method,headers:b?{'Content-Type':'application/json'}:{},body:b?JSON.stringify(b):undefined});const j=await r.json();if(!r.ok)throw Error(j.error||'Lỗi kết nối');return j};
 const msg=t=>{let el=$('moc-msg');if(el)el.textContent=t};
 const link=u=>safeUrl(u)||'';
 let registerMode=false;
 const loginForm=()=>`<section class="moc-auth" aria-label="Tài khoản Mộc Dưỡng"><div class="ma-auth-art"><div class="ma-auth-copy"><p class="ma-auth-brand">Mộc Dưỡng</p><h2>Thuận tự nhiên.<br>An yên mỗi ngày.</h2><p>Không gian chăm sóc thân, tâm và dưỡng nhan của riêng bạn.</p></div><img src="/assets/hero.webp" alt="" width="1200" height="520"><div class="ma-auth-bottom"><span>Thực hành dưỡng sinh</span><span>Thư viện Mộc</span><span>Mộc Shop</span></div></div><div class="moc-auth-card"><div class="moc-auth-brand"><span class="ma-auth-mark" aria-hidden="true">木</span><strong>Mộc Dưỡng</strong></div><h1>${registerMode?'Bắt đầu hành trình cùng Mộc':'Chào mừng bạn trở lại'}</h1><p class="moc-auth-sub">Đăng nhập hoặc tạo tài khoản để quản lý đơn hàng và học liệu đã mua.</p><a class="moc-google" href="/api/auth/google/start"><svg aria-hidden="true" viewBox="0 0 48 48" width="22" height="22"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.24 5.48-4.76 7.18l7.73 6C44.42 38.03 46.98 31.87 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.77-4.59l-7.98-6.19A24 24 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.93 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>Tiếp tục với Google</a><div class="moc-auth-divider">hoặc sử dụng tài khoản Mộc</div><form id="member-form">${registerMode?'<label>Tên hiển thị<input name="name" maxlength="100" autocomplete="name" placeholder="Họ và tên"></label>':''}<label>Tên đăng nhập<input name="username" required autocomplete="username" pattern="[A-Za-z0-9_.-]{3,60}" placeholder="Tên đăng nhập (không dùng email)"></label><label for="moc-password">Mật khẩu</label><div class="moc-password"><input id="moc-password" aria-label="Mật khẩu" name="password" type="password" required minlength="10" autocomplete="${registerMode?'new-password':'current-password'}" placeholder="Tối thiểu 10 ký tự"><button type="button" id="moc-show-password" aria-pressed="false">Hiện</button></div><button class="moc-auth-submit" name="action" value="${registerMode?'register':'login'}">${registerMode?'Tạo tài khoản':'Đăng nhập'}</button></form><p id="moc-msg" role="status">${new URLSearchParams(location.search).has('google_error')?'Đăng nhập Google chưa thành công. Vui lòng thử lại.':''}</p><div class="moc-auth-switch">${registerMode?'Đã có tài khoản?':'Bạn chưa có tài khoản?'} <button type="button" id="moc-auth-switch">${registerMode?'Đăng nhập':'Đăng ký ngay'}</button></div><a class="ma-auth-home" href="#home">← Về trang chủ Mộc Dưỡng</a></div></section>`;
 document.addEventListener('click',e=>{if(e.target.id==='moc-auth-switch'&&!busy){registerMode=!registerMode;app.innerHTML=loginForm()}if(e.target.id==='moc-show-password'){const p=$('moc-password');if(p){const visible=p.type==='password';p.type=visible?'text':'password';e.target.textContent=visible?'Ẩn':'Hiện';e.target.setAttribute('aria-pressed',String(visible))}}});

 const currentCart=()=>MOC_CART.rows(cart);
 const statuses={PAID:['Đã thanh toán','paid'],PENDING:['Chờ thanh toán','pending'],PROCESSING:['Đang xử lý','pending'],CHECK_REQUIRED:['Cần đối soát','pending'],CREATING:['Đang tạo','pending'],CANCELLED:['Đã hủy','closed'],EXPIRED:['Hết hạn','closed']};
 const openStatuses=['PENDING','PROCESSING','CHECK_REQUIRED','CREATING'];
 const memberName=()=>sessionName||'Bạn';
 const memberInitial=()=>Array.from(memberName().trim()||'Mộc')[0].toLocaleUpperCase('vi');
 const dateLabel=value=>{
  if(!value)return '';
  const raw=String(value).replace(' ','T');
  const d=new Date(raw+(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw)?'Z':''));
  return Number.isNaN(d.getTime())?'':d.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
 };
 const memberNav=page=>`<aside class="ma-sidebar"><div class="ma-profile"><span class="ma-avatar" aria-hidden="true">${esc(memberInitial())}</span><div><strong>${esc(memberName())}</strong><small>Thành viên Mộc Dưỡng</small></div></div><nav class="ma-nav" aria-label="Tài khoản thành viên">${[
  ['account','⌂','Tổng quan'],['orders','▤','Đơn hàng của tôi'],['purchased','↓','Học liệu đã mua'],['cart','◇','Giỏ hàng'],['studio','✧','Mộc Studio'],['daily','▧','Nhật ký dưỡng sinh']
 ].map(([id,icon,label])=>`<a href="#${id}" ${page===id?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</a>`).join('')}</nav><button type="button" class="ma-logout" id="member-logout">Đăng xuất <span aria-hidden="true">↗</span></button></aside>`;
 const badge=o=>{const v=statuses[o.status]||[String(o.status||'Chưa xác định'),'closed'];return `<span class="ma-status ma-${v[1]}">${esc(v[0])}</span>`};
 const downloadLink=(o,i)=>`/api/orders/${encodeURIComponent(o.code)}/download/${encodeURIComponent(i.id)}`;
 const purchasedItems=rows=>{
  const unique=new Map();
  for(const o of rows)if(o.status==='PAID')for(const i of o.items||[])if(i.download&&i.id&&!unique.has(i.id))unique.set(i.id,{o,i});
  return [...unique.values()];
 };
 const productImage=i=>esc(link(items.find(p=>String(p.id)===String(i.id))?.image)||'/assets/library.webp');
 const orderCard=(o,compact=false)=>`<article class="ma-order"><div class="ma-order-head"><div><strong>Đơn #${esc(o.code)}</strong><small>${esc(dateLabel(o.created))}</small></div>${badge(o)}</div><div class="ma-order-items">${(o.items||[]).map(i=>`<div class="ma-order-item"><div class="ma-item-name"><strong>${esc(i.name)}</strong><small>Số lượng: ${esc(i.quantity)}</small></div>${!compact&&o.status==='PAID'&&i.download?`<a class="ma-download" href="${downloadLink(o,i)}">Tải sản phẩm ↓</a>`:''}</div>`).join('')}</div><div class="ma-order-foot"><span>Tổng tiền <strong>${cash(o.amount)}</strong></span>${!compact&&o.status!=='PAID'? `<div class="ma-order-actions"><button type="button" data-order-refresh="${esc(o.code)}">Kiểm tra thanh toán</button>${o.checkoutUrl&&link(o.checkoutUrl)&&['PENDING','PROCESSING'].includes(o.status)?`<a class="ma-primary" href="${esc(link(o.checkoutUrl))}">Mở mã QR PayOS</a>`:''}</div>`:''}</div></article>`;
 const memberEmpty=(title,description,href='#shop',label='Khám phá Mộc Shop')=>`<div class="ma-empty"><strong>${title}</strong><p>${description}</p><a class="ma-primary" href="${href}">${label} →</a></div>`;
 const explore=()=>`<section class="ma-explore"><h2>Chăm sóc bản thân cùng Mộc</h2><div class="ma-explore-grid">${[
  ['studio','studio.webp','Mộc Studio','Bài tập dưỡng sinh'],['face','face.webp','Dưỡng nhan','Yoga mặt & chăm sóc da'],['library','library.webp','Thư viện Mộc','Kiến thức dưỡng sinh'],['kitchen','kitchen.webp','Mộc Bếp','Ẩm thực thuận tự nhiên']
 ].map(([id,img,title,desc])=>`<a class="ma-explore-card" href="#${id}"><img src="/assets/${img}" alt="" width="900" height="600" loading="lazy"><div><strong>${title}</strong><small>${desc}</small></div><span aria-hidden="true">→</span></a>`).join('')}</div></section>`;
 const memberDashboard=rows=>{
  const downloads=purchasedItems(rows),pending=rows.filter(o=>openStatuses.includes(o.status)).length;
  return `<div class="ma-stats"><a href="#orders" class="ma-stat"><span>Đơn hàng</span><strong>${rows.length}</strong><small>Xem tất cả →</small></a><a href="#orders" class="ma-stat"><span>Chờ xử lý / thanh toán</span><strong>${pending}</strong><small>Theo dõi đơn →</small></a><a href="#purchased" class="ma-stat"><span>Học liệu có thể tải</span><strong>${downloads.length}</strong><small>Mở thư viện của bạn →</small></a></div>${rows.length===100?'<p class="ma-limit">Thống kê dựa trên 100 đơn gần nhất.</p>':''}
  <section class="ma-panel"><div class="ma-panel-head"><h2>Đơn hàng gần đây</h2><a href="#orders">Xem tất cả →</a></div>${rows.length?rows.slice(0,2).map(o=>orderCard(o,true)).join(''):memberEmpty('Bạn chưa có đơn hàng','Khám phá những sản phẩm được Mộc chọn lọc dành cho bạn.')}</section>
  ${downloads.length?`<section class="ma-panel"><div class="ma-panel-head"><h2>Học liệu của bạn</h2><a href="#purchased">Xem tất cả →</a></div><div class="ma-download-list">${downloads.slice(0,3).map(({o,i})=>downloadCard(o,i)).join('')}</div></section>`:''}`;
 };
 const downloadCard=(o,i)=>`<article class="ma-library-card"><img src="${productImage(i)}" alt="" width="72" height="72"><div><strong>${esc(i.name)}</strong><small>Đơn #${esc(o.code)}</small></div><a class="ma-download" href="${downloadLink(o,i)}">Tải xuống ↓</a></article>`;
 async function memberPage(page,token){
  if(role!=='member'){app.innerHTML=loginForm();return}
  const title=page==='orders'?'Đơn hàng của tôi':page==='purchased'?'Học liệu đã mua':'Tài khoản của tôi';
  const intro=page==='orders'?'Theo dõi đơn hàng và kiểm tra trạng thái thanh toán.':page==='purchased'?'Tải lại các sản phẩm số đã được xác nhận thanh toán.':'';
  app.innerHTML=`<section class="ma-shell" aria-label="${title}">${memberNav(page)}<div class="ma-main">${page==='account'?`<div class="ma-welcome"><div><p>Góc riêng của bạn</p><h1>Xin chào, ${esc(memberName())}!</h1><span>Quản lý đơn hàng, học liệu và tiếp tục hành trình chăm sóc bản thân.</span><a href="#studio">Khám phá Mộc Studio →</a></div><img src="/assets/hero.webp" alt="" width="1200" height="520"></div>`:`<div class="ma-page-heading"><a href="#account">← Tài khoản</a><h1>${title}</h1><p>${intro}</p></div>`}<p id="moc-msg" class="ma-feedback" role="status" aria-live="polite"></p><div id="ma-content" aria-live="polite"><div class="ma-loading">Đang tải ${page==='purchased'?'học liệu':'đơn hàng'}…</div></div>${page==='account'?explore():''}</div></section>`;
  try{
   if(page==='orders'&&window.MOC_RETURN_CODE){const code=window.MOC_RETURN_CODE;window.MOC_RETURN_CODE=null;try{await api('orders/'+encodeURIComponent(code),'POST',{})}catch{}}
   const rows=await api('orders');
   if(token!==memberViewToken||role!=='member')return;
   const target=$('ma-content');if(!target)return;
   if(!Array.isArray(rows))throw Error('Dữ liệu đơn hàng không hợp lệ');
   if(page==='account')target.innerHTML=memberDashboard(rows);
   else if(page==='orders')target.innerHTML=rows.length?`<div class="ma-panel"><div class="ma-panel-head"><h2>Tất cả đơn hàng</h2><span>${rows.length===100?'100 đơn gần nhất':rows.length+' đơn'}</span></div>${rows.map(o=>orderCard(o)).join('')}</div>`:memberEmpty('Bạn chưa có đơn hàng','Mua sắm tại Mộc Shop để bắt đầu.');
   else{const downloads=purchasedItems(rows);target.innerHTML=downloads.length?`<div class="ma-panel"><div class="ma-panel-head"><h2>Thư viện của bạn</h2><span>${downloads.length} học liệu</span></div><div class="ma-download-list">${downloads.map(({o,i})=>downloadCard(o,i)).join('')}</div></div>`:memberEmpty('Chưa có học liệu có thể tải','Học liệu số sẽ xuất hiện sau khi đơn hàng được xác nhận thanh toán.','#orders','Xem đơn hàng');}
   target.querySelectorAll('.ma-library-card img').forEach(img=>img.addEventListener('error',()=>{img.src='/assets/library.webp'},{once:true}));
  }catch(e){if(token===memberViewToken&&$('ma-content'))$('ma-content').innerHTML=`<div class="ma-empty ma-error"><strong>Chưa tải được dữ liệu</strong><p>${esc(e.message)}</p><button type="button" id="ma-retry" class="ma-primary">Thử lại</button></div>`;}
 }
 function checkout(){
  if(role!=='member'){app.innerHTML=loginForm();return}
  const rows=currentCart(),physical=rows.some(x=>x.product.kind==='physical');
  const digital=rows.some(x=>x.product.kind==='digital');
  const total=rows.reduce((sum,{product,quantity})=>sum+product.price*quantity,0);
  const ready=rows.length>0&&catalogLive.paymentReady;
  app.innerHTML=`<section class="moc-checkout" aria-labelledby="checkout-title">
   <div class="mc-heading">
    <div><div class="mc-brand">MỘC DƯỠNG <span>·</span> MỘC SHOP</div>
     <h1 id="checkout-title">Thanh toán đơn hàng</h1>
     <p>Hoàn tất thông tin để nhận sản phẩm từ Mộc Dưỡng.</p>
    </div>
    <ol class="mc-steps" aria-label="Tiến trình mua hàng"><li class="mc-done"><a href="#cart"><span>✓</span> Giỏ hàng</a></li><li class="mc-current" aria-current="step"><span>2</span> Thanh toán</li><li><span>3</span> Hoàn tất</li></ol>
   </div>
   ${!rows.length?`<div class="mc-card mc-empty"><h2>${catalogLive.error?'Chưa tải được giỏ hàng':'Giỏ hàng đang trống'}</h2><p>${catalogLive.error?'Vui lòng tải lại trang để kiểm tra kết nối.':'Hãy chọn sản phẩm bạn yêu thích tại Mộc Shop.'}</p><a class="mc-primary" href="#shop">Khám phá Mộc Shop →</a><a class="mc-back" href="#orders">Đơn hàng của tôi</a></div>`:`
   <form id="checkout-form" class="mc-layout">
    <section class="mc-card mc-recipient" aria-labelledby="mc-recipient-title">
     <h2 class="mc-ribbon" id="mc-recipient-title">${physical?'Thông tin người nhận':'Thông tin tài khoản'}</h2>
     ${physical?`
      <div class="mc-fields">
       <label for="mc-name">Họ và tên <span class="mc-required">*</span></label>
       <input id="mc-name" name="name" required maxlength="100" autocomplete="name" value="${esc(sessionName||'')}" placeholder="Nhập họ và tên người nhận">
       <label for="mc-phone">Số điện thoại <span class="mc-required">*</span></label>
       <input id="mc-phone" name="phone" required maxlength="30" type="tel" autocomplete="tel" placeholder="Nhập số điện thoại nhận hàng">
       <label for="mc-address">Địa chỉ nhận hàng <span class="mc-required">*</span></label>
       <textarea id="mc-address" name="address" required maxlength="500" autocomplete="street-address" rows="3" placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố"></textarea>
      </div>
      <div class="mc-notice"><span aria-hidden="true">ⓘ</span><p>Giá thanh toán là tổng giá sản phẩm. Mộc Dưỡng sẽ liên hệ xác nhận giao hàng.</p></div>`:`
      <div class="mc-member"><span class="mc-avatar" aria-hidden="true">${esc(Array.from((sessionName||'Mộc').trim()||'Mộc')[0].toLocaleUpperCase('vi'))}</span><div><small>Thành viên Mộc Dưỡng</small><strong>${esc(sessionName||'Tài khoản của bạn')}</strong><a href="#account">Xem tài khoản →</a></div></div>
      <div class="mc-notice"><span aria-hidden="true">ⓘ</span><p>Đây là sản phẩm số, không cần địa chỉ giao hàng. Sau khi thanh toán được xác nhận, bạn có thể tải sản phẩm trong mục Đơn hàng của tôi.</p></div>`}
      ${physical&&digital?'<div class="mc-notice"><span aria-hidden="true">↓</span><p>Sản phẩm số trong đơn sẽ có thể tải tại Đơn hàng của tôi sau khi thanh toán được xác nhận.</p></div>':''}
      <a class="mc-back" href="#cart">← Quay lại giỏ hàng</a>
    </section>
    <div class="mc-side">
     <section class="mc-card mc-summary" aria-labelledby="mc-summary-title">
      <h2 class="mc-ribbon" id="mc-summary-title">Đơn hàng của bạn</h2>
      <ul class="mc-products">${rows.map(({product:p,quantity:q})=>`<li class="mc-product"><img src="${esc(link(p.image)||'/assets/shop.webp')}" alt="" width="92" height="92" class="mc-product-image"><div class="mc-product-info"><a href="/san-pham/${encodeURIComponent(p.id)}">${esc(p.name)}</a><span class="mc-kind">${p.kind==='digital'?'Sản phẩm số':'Sản phẩm vật lý'}</span><small>SL: ${q} × ${cash(p.price)}</small></div><strong>${cash(p.price*q)}</strong></li>`).join('')}</ul>
      <div class="mc-subtotal"><span>Tạm tính</span><span>${cash(total)}</span></div>
      <div class="mc-total"><h3>Tổng thanh toán</h3><strong>${cash(total)}</strong></div>
     </section>
     <section class="mc-card mc-payment" aria-labelledby="mc-payment-title">
      <h2 id="mc-payment-title">Phương thức thanh toán</h2>
      <div class="mc-method"><span class="mc-radio" aria-hidden="true"></span><strong class="mc-payos">PayOS</strong><div><b>Thanh toán bằng mã QR</b><small>Quét mã bằng ứng dụng ngân hàng.</small></div></div>
      <button type="submit" class="mc-primary" ${ready?'':'disabled'}>Tạo mã QR thanh toán với PayOS <span aria-hidden="true">→</span></button>
      <p id="moc-msg" class="mc-status" role="status" aria-live="polite">${catalogLive.paymentReady?'':'Thanh toán chưa được mở. Vui lòng thử lại sau.'}</p>
      <div class="mc-benefits"><div><span aria-hidden="true">✓</span>Thanh toán qua PayOS</div><div><span aria-hidden="true">↻</span>Theo dõi đơn hàng</div><div><span aria-hidden="true">${physical?'◇':'↓'}</span>${physical?'Xác nhận giao hàng':'Tải sau xác nhận'}</div></div>
     </section>
     <a class="mc-orders" href="#orders">Đơn hàng của tôi →</a>
    </div>
   </form>`}
  </section>`;
  app.querySelectorAll('.mc-product-image').forEach(img=>img.addEventListener('error',()=>{img.src='/assets/shop.webp'},{once:true}));
 }
 const prior=render;render=function(){
 const token=++memberViewToken;const h=window.MOC_PAGE?.()||location.hash.slice(1)||'home';if(h==='admin'){location.replace('/admin.html');return}
 prior();
 if(['account','orders','purchased'].includes(h)){void memberPage(h,token)}
 else if(h==='checkout'){checkout()}
 else if(h==='cart'){if(currentCart().length){const a=app.querySelector('a[href="#checkout"]');if(a)a.className='buy-link'}else {app.querySelector('a[href="#checkout"]')?.remove()}}
 else if(h.startsWith('product-')){const p=items.find(x=>x.id===h.slice(8));app.innerHTML=p?`<div class="detail"><img loading="lazy" src="${esc(link(p.image)||'/assets/shop.webp')}" alt="${esc(p.name)}"><div><h1>${esc(p.name)}</h1><h2>${cash(p.price)}</h2><p>${esc(p.description)}</p>${p.list_price>p.price?`<del>${cash(p.list_price)}</del>`:''}${(p.gallery||'').split(',').filter(Boolean).map(u=>`<img loading="lazy" src="${esc(link(u))}" alt="">`).join('')}${p.details&&window.MocRich?MocRich.render(p.details):''}<button data-n="buy" data-v="${esc(p.id)}">Mua ngay</button> <button data-n="add" data-v="${esc(p.id)}">Thêm vào giỏ</button><p><a href="/shop">Về cửa hàng</a></p></div></div>`:'<h1>Không tìm thấy sản phẩm</h1>'}
 else if(h.startsWith('aff-product-')){const p=catalogLive.affiliate.find(x=>x.id===h.slice(12));app.innerHTML=p?`<div class="detail"><img loading="lazy" src="${esc(link(p.image)||'/assets/shop.webp')}" alt="${esc(p.title)}"><div><p><a href="/select">← Mộc Select</a></p><h1>${esc(p.title)}</h1><p>${esc(p.description||'')}</p><p class="muted">Sản phẩm tiếp thị liên kết. Giá, tồn kho và giao hàng được xác nhận tại nơi bán.</p><a class="buy-link" href="${esc(link(p.url))}" target="_blank" rel="noopener noreferrer sponsored">Xem nơi mua ↗</a></div></div>`:'<h1>Không tìm thấy sản phẩm</h1>'}
 else if(h==='select'){const rows=catalogLive.affiliate;app.innerHTML='<h1>Mộc Select</h1><p>Mộc có thể nhận hoa hồng từ các liên kết tiếp thị.</p><input id="aff-search" placeholder="Tìm sản phẩm"><select id="aff-filter"><option value="">Tất cả danh mục</option>'+[...new Set(rows.map(x=>x.category))].map(c=>`<option value="${esc(c)}">${esc(({'moc-tools':'Dụng cụ dưỡng sinh','moc-kitchen':'Trà và thực dưỡng','moc-mama':'Chăm sóc mẹ','moc-face':'Dưỡng nhan','moc-books':'Sách dưỡng sinh'})[c]||c)}</option>`).join('')+'</select><div class="product-grid" id="aff-list"></div><p id="moc-msg"></p>';drawAff()}
 else if(h==='apps'){app.innerHTML='<h1>Ứng dụng Mộc</h1>'+data.filter(x=>x.kind==='app').map(x=>`<article><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p><a href="${esc(link(x.url)||('#bai-'+x.id))}">Mở ứng dụng</a></article>`).join('')}
 if(h==='home'&&catalogLive.error)app.insertAdjacentHTML('afterbegin','<p role="status">Chưa kết nối được nội dung trực tuyến. Vui lòng tải lại sau.</p>');
 };
 function drawAff(){const el=$('aff-list');if(!el)return;const q=$('aff-search').value.toLocaleLowerCase('vi'),c=$('aff-filter').value;el.innerHTML=catalogLive.affiliate.filter(x=>(!c||x.category===c)&&x.title.toLocaleLowerCase('vi').includes(q)).map(x=>`<article class="product"><a href="/moc-select/${encodeURIComponent(x.id)}"><img loading="lazy" src="${esc(link(x.image)||'/assets/shop.webp')}" alt="${esc(x.title)}"></a><h3><a href="/moc-select/${encodeURIComponent(x.id)}">${esc(x.title)}</a></h3><p>${esc(String(x.description||'').slice(0,150))}${String(x.description||'').length>150?'…':''}</p><a class="shop-detail-link" href="/moc-select/${encodeURIComponent(x.id)}">Xem chi tiết →</a><a href="${esc(link(x.url))}" target="_blank" rel="noopener noreferrer sponsored">Xem nơi mua</a></article>`).join('')||'<p>Chưa có sản phẩm phù hợp.</p>'}
 document.addEventListener('input',e=>{if(['aff-search','aff-filter'].includes(e.target.id))drawAff()});document.addEventListener('change',e=>{if(e.target.id==='aff-filter')drawAff()});
 document.addEventListener('submit',async e=>{
 if(!['member-form','checkout-form'].includes(e.target.id))return;e.preventDefault();if(busy)return;
 const isCheckout=e.target.id==='checkout-form';
 if(isCheckout&&(role!=='member'||!catalogLive.paymentReady||!currentCart().length))return;
 busy=true;let btn=e.submitter;const original=btn?.innerHTML;
 if(btn){btn.disabled=true;btn.textContent=isCheckout?'Đang tạo mã QR…':(btn.value==='register'?'Đang tạo tài khoản…':'Đang đăng nhập…');btn.setAttribute('aria-busy','true')}
 try{const b=Object.fromEntries(new FormData(e.target));if(e.target.id==='member-form'){await api('member/'+(btn?.value==='register'?'register':'login'),'POST',b);const s=await api('session');role=s.role;sessionName=s.name;render()}
 else{const rows=currentCart();const payload=rows.map(x=>({id:x.product.id,quantity:x.quantity}));const fingerprint=JSON.stringify({payload,shipping:b});let saved=load('moc-payment-request',{});if(saved.fingerprint!==fingerprint)saved={fingerprint,id:crypto.randomUUID()};save('moc-payment-request',saved);msg('Đang tạo đơn...');const o=await api('orders','POST',{requestId:saved.id,items:payload,shipping:b});if(o.checkoutUrl&&['PENDING','PROCESSING'].includes(o.status)){cart=[];MOC_CART.persist(cart);localStorage.removeItem('moc-payment-request');location.assign(o.checkoutUrl)}else{msg('Đơn #'+o.code+' đã ghi nhận. Mở đơn hàng để đối soát.');location.hash='orders'}}
 }catch(x){msg(x.message)}finally{busy=false;if(btn){btn.disabled=false;btn.innerHTML=original;btn.removeAttribute('aria-busy')}}
 });
 document.addEventListener('click',async e=>{
  if(e.target.id==='ma-retry'){render();return}
  if(e.target.id==='member-logout'){
   if(busy)return;busy=true;e.target.disabled=true;
   try{await api('logout','POST',{});role=null;sessionName='';registerMode=false;location.hash='#account';render()}catch(x){msg(x.message);e.target.disabled=false}finally{busy=false}return;
  }
  const code=e.target.dataset.orderRefresh;
  if(code){
   const token=memberViewToken;e.target.disabled=true;e.target.textContent='Đang kiểm tra…';
   try{await api('orders/'+encodeURIComponent(code),'POST',{});if(token===memberViewToken)render()}
   catch(x){if(token===memberViewToken){msg(x.message);e.target.disabled=false;e.target.textContent='Kiểm tra thanh toán'}}
  }
 });
 document.querySelector('footer').insertAdjacentHTML('beforeend',' · <a href="#account">Tài khoản</a> · <a href="#orders">Đơn hàng</a> · <a href="#apps">Ứng dụng</a>');
 const ga=catalogLive.settings?.analytics;
 function track(){if(!['account','orders','purchased','checkout','cart','admin'].includes(window.MOC_PAGE?.()||location.hash.slice(1)||'home')){fetch('/api/visits',{method:'POST',keepalive:true}).catch(()=>{});if(window.gtag&&load('moc-analytics-consent',false))window.gtag('event','page_view',{page_location:location.origin+(location.pathname||'/')+location.hash,page_title:document.title})}}
 const enableGA=()=>{if(window.gtag)return;const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+ga;document.head.append(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config',ga,{send_page_view:false})};
 if(/^G-[A-Z0-9]+$/.test(ga||'')){const preference=load('moc-analytics-consent',null);if(preference===true)enableGA();const f=document.querySelector('footer');f.insertAdjacentHTML('beforeend',' · <button class="ghost" id="analytics-pref">Tùy chọn thống kê</button>');const showPreference=()=>{document.getElementById('analytics-consent')?.remove();f.insertAdjacentHTML('beforebegin','<section class="section" id="analytics-consent"><p>Cho phép Google Analytics đo lượt truy cập để Mộc cải thiện website? Không gửi thông tin tài khoản hoặc đơn hàng.</p><button data-analytics="yes">Đồng ý</button> <button data-analytics="no" class="ghost">Không đồng ý</button></section>')};if(preference===null)showPreference();document.addEventListener('click',e=>{if(e.target.id==='analytics-pref')showPreference();if(e.target.dataset.analytics){const allow=e.target.dataset.analytics==='yes';save('moc-analytics-consent',allow);if(allow){window['ga-disable-'+ga]=false;enableGA();window.gtag?.('event','page_view',{page_location:location.origin,page_title:'Mộc Dưỡng'})}else{window['ga-disable-'+ga]=true}document.getElementById('analytics-consent')?.remove()}})}
 window.addEventListener('hashchange',track);
 api('session').then(s=>{role=s.role;sessionName=s.name;render();track()}).catch(()=>{render()});
})();
