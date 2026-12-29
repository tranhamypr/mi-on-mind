import {googleIntegrationStatus} from './google-integrations.js';
import {findTopic,topicPath,TOPIC_BASE} from '../public/topics.js';
import {detailPath} from '../public/catalog.js';
import {publicPages,sitemapPaths} from './public-pages.js';
const attr=(html,name)=>html.match(new RegExp('<meta[^>]+(?:name|property)="'+name+'"[^>]+content="([^"]+)"','i'))?.[1]||'';
export async function seoHealth(r,e){
 const origin=new URL(r.url).origin;
 const out=[],push=(key,state,detail)=>out.push({key,state,detail});
 const get=async path=>{const a=await publicPages(new Request(origin+path),e);return {status:a?.status||0,text:await a?.text()||'',headers:a?.headers}};
 let home,library,child,collections,robots,sitemap,account,article;
 try{
  [home,library,child,collections,robots,sitemap,account]=await Promise.all(['/','/thu-vien-sach','/thu-vien-sach/sach-tre-em/3-4','/collections.html?kind=ebooks','/robots.txt','/sitemap.xml','/account.html'].map(get));
  const pages=[home,library,child,collections],ok=pages.every(x=>x.status===200);
  push('Trang công khai',ok?'ok':'error',pages.map((x,i)=>['Trang chủ','Thư viện','Sách trẻ 3–4 tuổi','Ebook'][i]+': HTTP '+x.status).join(' · '));
  const titles=pages.map(x=>x.text.match(/<title>([^<]+)<\/title>/i)?.[1]||'');
  push('Title SEO',titles.every(Boolean)&&new Set(titles).size===titles.length?'ok':'missing','Tiêu đề riêng cho 4 trang mẫu.');
  const descs=pages.map(x=>attr(x.text,'description'));
  push('Meta description',descs.every(Boolean)&&new Set(descs).size===descs.length?'ok':'missing','Mô tả riêng cho 4 trang mẫu.');
  const canon=pages.map(x=>x.text.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1]||'');
  push('Canonical URL',canon.every(Boolean)&&new Set(canon).size===canon.length?'ok':'missing','URL chuẩn không trùng trên các trang mẫu.');
  push('Open Graph / chia sẻ',pages.every(x=>['og:title','og:description','og:image','og:url'].every(k=>attr(x.text,k)))?'ok':'missing','Kiểm tra thẻ tiêu đề, mô tả, ảnh và URL.');
  push('H1',pages.every(x=>(x.text.replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<style\b[\s\S]*?<\/style>/gi,'').match(/<h1(?:\s|>)/gi)||[]).length===1)?'ok':'missing','Mỗi trang mẫu cần đúng một H1 trong HTML trả về.');
  push('robots.txt',robots.status===200&&/User-agent:\s*\*/i.test(robots.text)&&/Sitemap:\s*https?:\/\//i.test(robots.text)?'ok':'missing','/robots.txt · chỉ đường cho crawler tới sitemap.');
  const count=(sitemap.text.match(/<loc>/g)||[]).length;
  push('Sitemap XML',sitemap.status===200&&count>=sitemapPaths().length&&sitemap.text.includes('<urlset')?'ok':'missing',count+' URL trong sitemap; chỉ bao gồm trang công khai.');
  push('Chặn index tài khoản',account.headers?.get('X-Robots-Tag')?.includes('noindex')||attr(account.text,'robots').includes('noindex')?'ok':'missing','Tài khoản, checkout và admin dùng noindex; đăng nhập vẫn bảo vệ bằng xác thực.');
  push('Mobile viewport',pages.every(x=>attr(x.text,'viewport').includes('width=device-width'))?'ok':'missing','Khai báo viewport responsive; không thay cho kiểm thử thiết bị thật.');
 }catch{push('Kiểm tra HTML / sitemap','error','Không đọc được phản hồi trang công khai.')}
 try{
  const rows=(await e.DB.prepare("SELECT kind,id,data FROM records WHERE kind IN ('posts','books','products','ebooks','classics')").all()).results.map(x=>({kind:x.kind,id:x.id,...JSON.parse(x.data)})).filter(x=>x.status==='published');
  const posts=rows.filter(x=>x.kind==='posts'),missing=posts.filter(x=>!String(x.seoTitle||'').trim()||!String(x.seoDescription||'').trim()),noImage=rows.filter(x=>!x.image);
  push('SEO bài viết',missing.length?'warning':'ok',`${posts.length} bài xuất bản; ${missing.length} bài chưa nhập đủ SEO title / description (đang dùng phương án tự động).`);
   const unclassified=posts.filter(x=>!findTopic(x.category));
   push('Danh mục bài viết',unclassified.length?'warning':'ok',`${posts.length-unclassified.length}/${posts.length} bài xuất bản thuộc 11 chủ đề; ${unclassified.length} bài chưa phân loại hoặc tên cũ chưa nhận diện.`);
   const grouped=posts.find(x=>findTopic(x.category)),groupPath=grouped?topicPath(findTopic(grouped.category).slug):TOPIC_BASE,groupPage=await get(groupPath);
   push('SEO trang chủ đề',groupPage.status===200&&!!attr(groupPage.text,'description')&&groupPage.text.includes('rel="canonical"')&&!!sitemap?.text.includes(groupPath)?'ok':'error','Trang danh mục có URL riêng, tiêu đề, description, canonical và sitemap; chỉ đưa chủ đề có bài công khai vào sitemap.');

  if(posts.length){article=await get('/bai-viet/'+encodeURIComponent(posts[0].id));push('URL bài viết',article.status===200&&!!attr(article.text,'description')?'ok':'error','Trang bài viết có URL riêng, HTML và meta mô tả.')}
  const detailKinds=[['ebooks','Ebook'],['classics','Sách cổ'],['books','Sách biên tập'],['products','Sản phẩm AFF']];
  for(const [kind,label] of detailKinds){const item=rows.find(x=>x.kind===kind);if(item){const path=detailPath(kind,item.id),page=await get(path);push('URL chi tiết '+label,page.status===200&&!!attr(page.text,'description')&&page.text.includes('rel="canonical"')&&!!sitemap?.text.includes(path)?'ok':'error','Kiểm tra HTTP, meta và URL có trong sitemap của một nội dung đã đăng.')}}
  push('Ảnh nội dung',noImage.length?'warning':'ok',`${noImage.length}/${rows.length} nội dung công khai chưa có ảnh; kiểm tra và bổ sung tại màn hình biên tập.`);
 }catch{push('SEO nội dung','error','Không đọc được dữ liệu đã xuất bản.')}
 const integrations=googleIntegrationStatus(e,home?.text||'');
 for(const [name,x] of [['Google Analytics 4',integrations.analytics],['Google Search Console',integrations.searchConsole]]){
   push(name,x.state==='missing'?'warning':x.state==='invalid'?'error':x.tagPresent?'ok':'error',x.state==='missing'?'Chưa cấu hình '+x.variable+'.':x.state==='invalid'?'Giá trị '+x.variable+' không đúng định dạng.':x.tagPresent?'Đã hiện thẻ trong HTML; chưa xác minh trên dịch vụ Google.':'Đã có cấu hình nhưng không tìm thấy thẻ trên trang chủ.');
 }
 return {checks:out,integrations,notice:'Kiểm tra kỹ thuật nội bộ, không phải dữ liệu Google Search Console, PageSpeed Insights hoặc xác minh website đã được lập chỉ mục.'};
}
