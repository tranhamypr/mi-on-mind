import {artData} from './art-pages.js';
import {artPath} from '../public/art-topics.js';
import {googleHead} from './google-integrations.js';
import {TOPICS,TOPIC_BASE,findTopic,topicPath,topicLabel,topicMatches,topicTiles,normalizeTopic} from '../public/topics.js';
import {saleReadiness,isFree} from './commerce.js';
import {LIB,KIDS,FOLDERS,AGES,GENRES,libraryRows,libraryPath,ageSlug,detailPath,DETAIL_SEGMENTS,normalizeCatalog} from '../public/catalog.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const originOf=(r,e)=>{try{const o=new URL(e.PUBLIC_SITE_URL||r.url);return o.protocol==='https:'||o.hostname==='localhost'||o.hostname==='127.0.0.1'?o.origin:new URL(r.url).origin}catch{return new URL(r.url).origin}};
const safeUrl=(x,origin)=>{if(!x)return '';try{const u=new URL(x,origin);return u.protocol==='https:'||u.origin===origin?esc(u.href):''}catch{return ''}};
const HOME={title:'Mi On Mind — Hiểu mình, thương mình',description:'Mi on Mind: đọc sách, khám phá bản thân, chăm sóc đời sống tinh thần và nuôi dạy con.'};
const collections={ebooks:{title:'Ebook by Mi | Mi on Mind',description:'Khám phá ebook do Mi viết, đọc thử miễn phí và mua bản đầy đủ.'},classics:{title:'Sách Cổ Tinh Hoa | Mi on Mind',description:'Khám phá sách cổ, nguyên tác và bản dịch có ghi nguồn của Mi on Mind.'}};
const pageHeaders={'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=60'};
const privatePaths=['/account.html','/checkout.html','/admin.html','/health.html','/don-sach-cu.html','/tra-cuu-don.html'];
export function metaTags(title,description,canonical,origin,noindex=false){
 return `<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${noindex?'noindex,follow':'index,follow'}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Mi on Mind"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(origin+'/editorial-reading.webp')}"><meta name="twitter:card" content="summary_large_image">`;
}
export function sitemapPaths(){return ['/','/sach-cu-cua-my.html',TOPIC_BASE,libraryPath(),...Object.keys(FOLDERS).map(k=>libraryPath(k)),...AGES.map(a=>libraryPath(KIDS,a)),'/collections.html?kind=ebooks','/collections.html?kind=classics']}
export function robotsText(origin){return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin/\nSitemap: ${origin}/sitemap.xml\n`}
export function sitemapText(origin,extra=[]){return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...sitemapPaths(),...extra].map(p=>`<url><loc>${esc(origin+p)}</loc></url>`).join('')}</urlset>`}
const readRecords=async e=>(await e.DB.prepare("SELECT kind,id,data FROM records WHERE kind IN ('books','products','posts','ebooks','classics','resources')").all()).results.flatMap(row=>{try{const d=JSON.parse(row.data);return d.status==='published'?[{...d,id:row.id,kind:row.kind}]:[]}catch{return []}});
const brand=`<header><div class="nav"><a class="brand" href="/">Mi On Mind<span>.</span><small>THE ART OF BECOMING YOURSELF</small></a><nav aria-label="Menu chính"><a href="${TOPIC_BASE}">Bài viết</a><a href="/#tests">Trắc nghiệm</a><a href="/thu-vien-sach" >Thư viện sách</a><a href="/collections.html?kind=ebooks">Ebook by Mi</a><a href="/nghe-thuat">Nghệ thuật</a><a class="account-link" href="/account.html">Tài khoản</a></nav></div></header>`;
const footer='<footer class="footer">Mi On Mind · Hiểu mình hơn, sống hạnh phúc hơn.</footer>';
const wrap=(meta,content,google='')=>`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${meta}${google}<link rel="stylesheet" href="/library.css?v=51"></head><body>${brand}<main class="wrap">${content}</main>${footer}<script type="module" src="/library.js?v=5"></script><script type="module" src="/detail.js?v=5131"></script></body></html>`;
function bookCard(b,origin){
 const image=safeUrl(b.image,origin),target=safeUrl(b.link||b.shopee||b.tiktok,origin);
 const link=detailPath(b.recordKind||b.kind||'products',b.id);
 const price=b.price==null||b.price===''?'':Number.isFinite(Number(b.price))?Number(b.price).toLocaleString('vi-VN')+' đ':String(b.price);
 return `<article class="book"><a class="cover" href="${esc(link)}" aria-label="Xem ${esc(b.title)}">${image?`<img src="${image}" alt="Bìa sách ${esc(b.title)}" loading="lazy" width="240" height="270">`:`<div class="placeholder">${esc(b.title)}</div>`}</a><div class="details"><small>${esc(b.categorySlug===KIDS&&b.kidAges.length?b.kidAges.join(' · ')+' tuổi':b.category||'Thư viện sách')}</small><h3><a href="${esc(link)}">${esc(b.title)}</a></h3>${b.author?`<p>${esc(b.author)}</p>`:''}${b.description?`<p>${esc(b.description)}</p>`:''}<div class="price">${price?esc(price):''}</div><a class="details-link" href="${esc(link)}">Chi tiết →</a>${target?`<a class="action" data-click="${esc(b.id)}" href="${target}" target="_blank" rel="sponsored noopener noreferrer">Xem nơi mua ↗</a>`:'<small>Chưa có link mua</small>'}</div></article>`
}
export async function renderLibrary(r,e){
 const u=new URL(r.url),origin=originOf(r,e),parts=u.pathname.split('/').filter(Boolean),folder=parts[1]||'',age=AGES.find(a=>ageSlug(a)===parts[2])||'',isKids=folder===KIDS;
 if(parts.length>3||folder&&!FOLDERS[folder]||parts[2]&&(!isKids||!age))return new Response('Không tìm thấy danh mục',{status:404});
 const q=(u.searchParams.get('q')||'').trim().slice(0,120),genre=isKids&&GENRES.includes(u.searchParams.get('genre'))?u.searchParams.get('genre'):'';
 let rows;try{const all=await readRecords(e);rows=libraryRows({books:all.filter(x=>x.kind==='books'),products:all.filter(x=>x.kind==='products')});}catch{return new Response(wrap(metaTags('Thư viện sách | Mi on Mind','Thư viện sách đang được cập nhật.',origin+u.pathname,origin,true),'<h1>Thư viện sách</h1><p>Chưa kết nối được dữ liệu. Vui lòng tải lại trang.</p>'),{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})}
 const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
 const filtered=rows.filter(b=>(!folder||b.categorySlug===folder)&&(!age||b.kidAges.includes(age))&&(!genre||b.kidGenres.includes(genre))&&(!q||normalize([b.title,b.author,b.description,b.category].join(' ')).includes(normalize(q))));
 const size=24,total=Math.max(1,Math.ceil(filtered.length/size)),page=Math.min(total,Math.max(1,Math.floor(Number(u.searchParams.get('page'))||1))),path=libraryPath(folder,age);
 const title=folder?FOLDERS[folder]+(age?' '+age+' tuổi':''):'Thư viện sách';
 const description=isKids?(age?`Gợi ý sách cho trẻ ${age} tuổi theo thể loại, phù hợp từng giai đoạn đọc cùng con.`:'Tìm sách thiếu nhi theo độ tuổi và thể loại, từ những trang sách đầu đời đến những khám phá mới của con.') : folder?`Khám phá sách về ${FOLDERS[folder].toLowerCase()} cùng Mi on Mind.`:'Một thư viện dành cho bạn và gia đình. Khám phá sách về tâm lý, phát triển bản thân, nuôi dạy con, văn học và nhiều chủ đề khác.';
 const linkFor=n=>{const s=new URLSearchParams();if(q)s.set('q',q);if(genre)s.set('genre',genre);if(n>1)s.set('page',n);return path+(s.size?'?'+s:'')};
 const sidebar=`<aside class="sidebar"><h2>Danh mục sách</h2><a href="${libraryPath()}" class="${!folder?'active':''}">Tất cả sách</a>${Object.entries(FOLDERS).map(([slug,label])=>`<a href="${libraryPath(slug)}" class="${folder===slug?'active':''}" ${folder===slug?'aria-current="page"':''}>${esc(label)}</a>`).join('')}<hr><div class="side-heading">Đọc trực tuyến</div><a href="/collections.html?kind=ebooks">Ebook by Mi ↗</a><a href="/collections.html?kind=classics">Sách Cổ Tinh Hoa ↗</a></aside>`;
 const ages=isKids||!folder?`<section class="age-panel"><h2>${isKids?'Chọn độ tuổi của bé':'Sách cho trẻ em theo độ tuổi'}</h2><div class="ages">${AGES.map(a=>`<a href="${libraryPath(KIDS,a)}" class="${age===a?'active':''}" ${age===a?'aria-current="page"':''}><strong>${a}</strong>tuổi</a>`).join('')}</div><a class="all-ages" href="${libraryPath(KIDS)}">Tất cả sách cho trẻ em →</a></section>`:'';
 const html=`<div class="crumb"><a href="/">Trang chủ</a> / <a href="${libraryPath()}">Thư viện sách</a>${folder?' / '+esc(FOLDERS[folder]):''}${age?' / '+esc(age)+' tuổi':''}</div><section class="hero"><div class="hero-copy"><h1>${esc(title)}</h1><p>${esc(description)}</p></div><img src="${isKids?'/editorial-mother.webp':'/editorial-reading.webp'}" alt="" width="500" height="274"></section><div class="layout">${sidebar}<section>${ages}<form class="filterbar" method="get" action="${path}"><div class="searchfield"><label for="q">Tìm sách</label><input id="q" type="search" name="q" placeholder="Tên sách, tác giả…" value="${esc(q)}"></div>${isKids?`<div class="genre"><label for="genre">Thể loại</label><select name="genre" id="genre"><option value="">Mọi thể loại</option>${GENRES.map(g=>`<option ${genre===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>`:''}<button class="primary">Tìm sách</button>${q||genre?`<a href="${path}">Xóa lọc</a>`:''}</form><div class="results-head"><h2>${folder?'Khám phá sách':'Tất cả sách'}</h2><span>${filtered.length} cuốn sách</span></div><div class="cards">${filtered.slice((page-1)*size,page*size).map(b=>bookCard(b,origin)).join('')||`<div class="empty"><h3>${q||genre?'Không tìm thấy sách':'Tủ sách đang được bổ sung'}</h3><p>${q||genre?'Thử từ khóa hoặc bộ lọc khác.':'Mi sẽ cập nhật những cuốn sách phù hợp tại đây.'}</p>${q||genre?`<a class="primary" href="${path}">Xem tất cả</a>`:age?`<a class="primary" href="${libraryPath(KIDS)}">Khám phá nhóm tuổi khác</a>`:''}</div>`}</div>${total>1?`<nav class="pagination" aria-label="Phân trang">${page>1?`<a href="${esc(linkFor(page-1))}">← Trước</a>`:''}<span>Trang ${page}/${total}</span>${page<total?`<a href="${esc(linkFor(page+1))}">Sau →</a>`:''}</nav>`:''}<p class="disclosure">Mi on Mind có thể nhận hoa hồng khi bạn mua qua liên kết tiếp thị. Giá chỉ mang tính tham khảo.</p></section></div>`;
 return new Response(wrap(metaTags(title+' | Mi on Mind',description,origin+path,origin,!!q||!!genre||page>1),html,googleHead(e)),{headers:pageHeaders});
}
export async function renderPostTopics(r,e,slug=''){
 const u=new URL(r.url),origin=originOf(r,e),topic=TOPICS.find(t=>t.slug===slug);
 if(slug&&!topic)return new Response('Không tìm thấy chủ đề bài viết',{status:404});
 const path=topicPath(slug),q=(u.searchParams.get('q')||'').trim().slice(0,120);
 const rows=(await readRecords(e)).filter(x=>x.kind==='posts');
 const scoped=rows.filter(x=>topicMatches(x.category,slug));
 const filtered=scoped.filter(x=>!q||normalizeTopic([x.title,x.description,x.category].join(' ')).includes(normalizeTopic(q)));
 const size=18,pages=Math.max(1,Math.ceil(filtered.length/size)),page=Math.min(pages,Math.max(1,Math.floor(Number(u.searchParams.get('page'))||1)));
 const title=topic?.label||'Bài viết',description=topic?.description||'Khám phá các bài viết của Mi theo chủ đề: làm mẹ, phát triển bản thân, sách, nuôi dạy con và đời sống nội tâm.';
 const tabs='<nav class="topic-tabs" aria-label="Danh mục bài viết"><a href="'+TOPIC_BASE+'" '+(!topic?'aria-current="page"':'')+'>Tất cả bài viết <span>'+rows.length+'</span></a>'+TOPICS.map(t=>`<a href="${topicPath(t.slug)}" ${slug===t.slug?'aria-current="page"':''}>${esc(t.label)} <span>${rows.filter(x=>topicMatches(x.category,t.slug)).length}</span></a>`).join('')+'</nav>';
 const cards=filtered.slice((page-1)*size,page*size).map(x=>{
  const t=findTopic(x.category),href=detailPath('posts',x.id),image=safeUrl(x.image,origin)||'/editorial-'+(t?.image||'reading')+'.webp';
  return `<article class="topic-post"><a class="topic-post-image" href="${esc(href)}"><img src="${image}" alt="${esc(x.title)}" loading="lazy" width="320" height="200"></a><div class="topic-post-copy"><small>${esc(topicLabel(x.category))}</small><h2><a href="${esc(href)}">${esc(x.title)}</a></h2>${x.description?`<p>${esc(String(x.description).slice(0,220))}</p>`:''}<a class="topic-read" href="${esc(href)}">Đọc bài →</a></div></article>`;
 }).join('');
 const linkFor=n=>{const p=new URLSearchParams();if(q)p.set('q',q);if(n>1)p.set('page',n);return path+(p.size?'?'+p:'')};
 const paging=pages>1?`<nav class="topic-pager" aria-label="Phân trang">${page>1?`<a href="${esc(linkFor(page-1))}">← Trang trước</a>`:''}<span>Trang ${page} / ${pages}</span>${page<pages?`<a href="${esc(linkFor(page+1))}">Trang tiếp →</a>`:''}</nav>`:'';
 const html=`<div class="crumb"><a href="/">Trang chủ</a> / <a href="${TOPIC_BASE}">Bài viết</a>${topic?' / '+esc(topic.label):''}</div><section class="topic-hero"><div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><img src="/editorial-${topic?.image||'reading'}.webp" alt="" width="480" height="220"></section><div class="topic-layout">${tabs}<section class="topic-content"><form method="get" action="${path}" class="topic-search"><label for="post-query">Tìm bài viết</label><div><input id="post-query" name="q" type="search" value="${esc(q)}" placeholder="Nhập từ khóa…"><button class="primary" type="submit">Tìm kiếm</button></div></form><p class="topic-count">${filtered.length} bài viết</p><div class="topic-post-grid">${cards||'<div class="topic-empty">'+(q?'Không tìm thấy bài viết phù hợp.':'Chủ đề này đang được Mi chuẩn bị thêm bài viết.')+'</div>'}</div>${paging}</section></div>`;
 const canonical=origin+path+(page>1&&!q?'?page='+page:'');
 return new Response(wrap(metaTags(title+' | Mi on Mind',description,canonical,origin,!!q||!!topic&&!scoped.length),html,googleHead(e)),{headers:pageHeaders});
}
export async function renderArticle(r,e,id){
 const origin=originOf(r,e),path='/bai-viet/'+encodeURIComponent(id);
 if(!/^[\w-]{1,100}$/.test(id))return new Response('Không tìm thấy bài viết',{status:404});
 const all=await readRecords(e),x=all.find(b=>b.kind==='posts'&&b.id===id);
 if(!x)return new Response('Không tìm thấy bài viết',{status:404});
 const title=String(x.seoTitle||x.title+' | Mi on Mind').slice(0,150),desc=String(x.seoDescription||x.description||x.content||'').replace(/\s+/g,' ').slice(0,220);
 const raw=[x.content,x.body,x.bodyHtml,x.html,x.articleContent,x.fullContent,x.text].find(v=>typeof v==='string'&&v.trim()&&v.trim()!==String(x.title).trim());
 const paragraphs=String(raw||'').split(/\n\s*\n|\n/).filter(Boolean);
 const cfg=x.affiliate||{},ids=[...(Array.isArray(cfg.ids)?cfg.ids:[]),...(Array.isArray(x.bookIds)?x.bookIds:[])];
 const eligible=all.filter(b=>['books','products'].includes(b.kind)&&safeUrl(b.link||b.shopee||b.tiktok,origin));
 const topicKey=normalizeTopic(x.category),matches=b=>[b.category,b.subcategory,b.categorySlug].some(v=>topicKey&&(normalizeTopic(v)===topicKey||findTopic(v)?.slug&&findTopic(v)?.slug===findTopic(x.category)?.slug));
 const selected=cfg.enabled===false?[]:[...eligible.filter(b=>ids.includes(b.id)),...eligible.filter(b=>!ids.includes(b.id)&&matches(b)),...eligible.filter(b=>!ids.includes(b.id)&&!matches(b))].slice(0,Math.max(4,eligible.filter(b=>ids.includes(b.id)).length));
 const block=rows=>rows.length?`<section class="related"><h2>Gợi ý từ Mi</h2><div class="cards">${rows.map(b=>bookCard(b,origin)).join('')}</div><p class="disclosure">Mi có thể nhận hoa hồng qua liên kết mua hàng.</p></section>`:'';
 const bottom=selected;
 const image=safeUrl(x.image,origin),text=paragraphs.length?paragraphs.map(p=>`<p>${esc(p)}</p>`).join(''):'<p class="article-pending">Nội dung đầy đủ đang được cập nhật.</p>';
 const topic=findTopic(x.category),topicLink=topic?topicPath(topic.slug):TOPIC_BASE;
 const html=`<div class="crumb"><a href="/">Trang chủ</a> / <a href="${TOPIC_BASE}">Bài viết</a>${topic?` / <a href="${topicLink}">${esc(topic.label)}</a>`:''}</div><article class="editorial-article"><h1>${esc(x.title)}</h1>${x.description&&x.description!==x.content?`<p class="lede">${esc(x.description)}</p>`:''}${image?`<img class="article-cover" src="${image}" alt="${esc(x.title)}">`:''}${text}${bottom.length?block(bottom):''}<p><a href="${topicLink}">← ${topic?'Đọc thêm về '+esc(topic.label):'Đọc thêm bài viết'}</a></p></article>`;
 return new Response(wrap(metaTags(title,desc,origin+path,origin),html,googleHead(e)),{headers:pageHeaders});
}
export async function renderDetail(r,e,kind,id){
 if(!Object.hasOwn(DETAIL_SEGMENTS,kind)||kind==='posts'||!(/^[\w-]{1,100}$/).test(id))return new Response('Không tìm thấy nội dung',{status:404});
 const row=await e.DB.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first();
 const raw=row&&JSON.parse(row.data);if(!raw||raw.status!=='published')return new Response('Không tìm thấy nội dung',{status:404});
 const x=['books','products'].includes(kind)?normalizeCatalog(raw,kind):raw,origin=originOf(r,e),path=detailPath(kind,id),digital=['ebooks','classics','resources'].includes(kind);
 const title=String(x.seoTitle||x.title+' | Mi on Mind').slice(0,150),desc=String(x.seoDescription||x.description||x.content||x.title||'').replace(/\s+/g,' ').slice(0,220);
 const image=safeUrl(x.image,origin),preview=digital&&!isFree(raw)?safeUrl(x.preview,origin):'',external=safeUrl(x.link||x.shopee||x.tiktok,origin);
 const price=x.price!==null&&x.price!==undefined&&x.price!==''&&Number.isFinite(Number(x.price))?Number(x.price).toLocaleString('vi-VN')+' đ':'';
 const dest=digital?(kind==='resources'?'/#resources':'/collections.html?kind='+kind):x.catalogType==='book'?libraryPath(x.categorySlug||''):'/#products',label=digital?(kind==='resources'?'Tài liệu':kind==='ebooks'?'Ebook by Mi':'Sách Cổ Tinh Hoa'):x.catalogType==='book'?'Thư viện sách':'Những món đồ Mi dùng';
 const free=digital&&isFree(raw),freeReady=free&&typeof raw.fullKey==='string'&&!!raw.fullKey;
 const ready=digital&&!free?await saleReadiness(e,raw):null;
 const actions=digital?`<div class="detail-actions">${freeReady?`<button class="primary" type="button" data-detail-free="${esc(id)}" data-kind="${kind}">Đăng nhập Google để tải miễn phí</button>`:ready?.ready?`<button class="primary" type="button" data-detail-buy="${esc(id)}" data-kind="${kind}">${kind==='resources'?'Mua tài liệu':'Mua ebook'} · PayOS</button>`:'<span class="unavailable">Chưa mở bán trực tuyến</span>'}${preview?`<a class="detail-secondary" href="${preview}" target="_blank" rel="noopener noreferrer">Đọc thử ↗</a>`:''}<a class="detail-secondary" href="/tra-cuu-don.html">Tra cứu đơn / tải lại</a></div><p id="detail-notice" role="status">${free?(freeReady?'Tải miễn phí sau khi đăng nhập Google.':'Tài liệu chưa được liên kết file riêng tư.'):ready?.ready?'Thanh toán qua PayOS, không cần đăng nhập. Tải PDF sau khi thanh toán thành công.':esc(ready?.message)}</p>`:`<div class="detail-actions">${external?`<a class="primary" href="${external}" target="_blank" rel="sponsored noopener noreferrer" data-click="${esc(id)}">Xem nơi mua ↗</a>`:'<span class="unavailable">Chưa có liên kết mua</span>'}</div><p class="disclosure">Giá chỉ mang tính tham khảo. Mi có thể nhận hoa hồng qua liên kết tiếp thị.</p>`;
 const content=String(x.content||'').split(/\n+/).filter(Boolean).map(t=>`<p>${esc(t)}</p>`).join('');
 const html=`<div class="crumb"><a href="/">Trang chủ</a> / <a href="${esc(dest)}">${esc(label)}</a> / ${esc(x.title)}</div><article class="detail-page"><div class="detail-grid"><div class="detail-cover">${image?`<img src="${image}" alt="Ảnh ${esc(x.title)}" width="380" height="460">`:`<div class="placeholder">${esc(x.title)}</div>`}</div><section class="detail-copy"><small>${esc(x.category||label)}</small><h1>${esc(x.title)}</h1>${x.author?`<p class="detail-author">Tác giả: ${esc(x.author)}</p>`:''}${x.kidAges?.length?`<p class="detail-age">Độ tuổi: ${esc(x.kidAges.join(', '))} tuổi</p>`:''}${x.kidGenres?.length?`<p>Thể loại: ${esc(x.kidGenres.join(', '))}</p>`:''}${price?`<p class="detail-price">${esc(price)}</p>`:''}${x.description?`<p class="detail-lede">${esc(x.description)}</p>`:''}${actions}</section></div>${content||x.source?`<section class="detail-description"><h2>Giới thiệu</h2>${content}${x.source?`<p><strong>Nguồn:</strong> ${esc(x.source)}</p>`:''}</section>`:''}<a class="detail-secondary" href="${esc(dest)}">← Quay lại ${esc(label)}</a></article>`;
 return new Response(wrap(metaTags(title,desc,origin+path,origin),html,googleHead(e)),{headers:digital?{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}:pageHeaders});
}
async function staticPage(r,e,p,origin){
 const u=new URL(r.url),isPrivate=privatePaths.includes(p),kind=u.searchParams.get('kind')==='classics'?'classics':'ebooks',isCollection=p==='/collections.html',used=p==='/sach-cu-cua-my.html';
 const asset=await e.ASSETS.fetch(new Request(origin+(p==='/'?'/index.html':p),{method:'GET'}));if(!asset.ok)return asset;
 let html=await asset.text();const m=isCollection?collections[kind]:used?{title:"Sách Cũ Của My | Mi on Mind",description:"Tủ sách cũ của My theo thể loại và tình trạng sách."}:HOME;
 const canonical=origin+(isCollection?'/collections.html?kind='+kind:isPrivate||used?p:'/');
 if(p==='/')html=html.replace('<div class="topic-grid" id="topic-grid"></div>',`<div class="topic-grid" id="topic-grid">${topicTiles()}</div>`);
 if(!isPrivate){html=html.replace(/<title>[\s\S]*?<\/title>/i,'').replace(/<meta\s+name="description"[^>]*>/gi,'').replace('</head>',metaTags(m.title,m.description,canonical,origin)+'</head>');if(isCollection)html=html.replace('<h1 id="shelf-title"></h1>',`<h1 id="shelf-title">${kind==='classics'?'Sách Cổ Tinh Hoa':'Ebook by Mi'}</h1>`).replace('<p id="shelf-description"></p>',`<p id="shelf-description">${esc(m.description)}</p>`)}
 else if(!/<meta[^>]+name="robots"/i.test(html))html=html.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
 if(!isPrivate&&!(used&&u.searchParams.has('id')))html=html.replace('</head>',googleHead(e,p==='/')+'</head>');
 return new Response(html,{headers:{...pageHeaders,...(isPrivate?{'Cache-Control':'private,no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}:{})}});
}
export async function publicPages(r,e){
 if(!['GET','HEAD'].includes(r.method))return null;
 const u=new URL(r.url),p=u.pathname,origin=originOf(r,e);
 if(['/account','/checkout','/admin','/collections','/health'].includes(p))return Response.redirect(origin+p+'.html'+u.search,302);
 if(p==='/kids'||p==='/kids.html')return Response.redirect(origin+libraryPath(KIDS),301);
 if(p==='/index.html')return Response.redirect(origin+'/',301);
 if(p===libraryPath()||p.startsWith(libraryPath()+'/'))return renderLibrary(r,e);
 if(p==='/robots.txt')return new Response(robotsText(origin),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public,max-age=300'}});
 if(p===TOPIC_BASE||p.startsWith(TOPIC_BASE+'/')){try{return await renderPostTopics(r,e,p===TOPIC_BASE?'':p.slice(TOPIC_BASE.length+1))}catch{return new Response('Không tải được danh mục bài viết',{status:503})}}
 if(p.startsWith('/bai-viet/')){try{return await renderArticle(r,e,decodeURIComponent(p.slice(10)))}catch{return new Response('Không tải được bài viết',{status:503})}}
 const detail=p.match(/^\/(ebook|sach-co|sach|san-pham|tai-lieu)\/([\w-]{1,100})$/);
 if(detail){try{return await renderDetail(r,e,Object.keys(DETAIL_SEGMENTS).find(k=>DETAIL_SEGMENTS[k]===detail[1]),detail[2])}catch{return new Response('Không tải được nội dung',{status:503})}}
 if(p==='/sitemap.xml'){let records;try{records=await readRecords(e)}catch{return new Response('Không tải được sitemap',{status:503})}const extra=records.filter(x=>Object.hasOwn(DETAIL_SEGMENTS,x.kind)&&/^[\w-]{1,100}$/.test(x.id)).map(x=>detailPath(x.kind,x.id));try{const a=await artData(e);extra.push('/nghe-thuat',...a.cats.map(x=>artPath(x[0])),...a.works.filter(x=>a.cats.some(c=>c[0]===x.category)).map(x=>artPath(x.category,x.id)))}catch{}extra.push(...TOPICS.filter(t=>records.some(x=>x.kind==='posts'&&topicMatches(x.category,t.slug))).map(t=>topicPath(t.slug)));return new Response(sitemapText(origin,extra),{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public,max-age=300'}});}
 if(p==='/'||p==='/collections.html'||p==='/sach-cu-cua-my.html'||privatePaths.includes(p))return staticPage(r,e,p,origin);
 return null;
}
