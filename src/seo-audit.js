// Admin-only, read-only diagnostics over actual Worker-rendered responses.
// Never request external URLs or return secret values.
const check=(id,label,status,detail)=>({id,label,status,detail});
const tri=(id,label,pass,detail)=>check(id,label,pass?'ok':'warning',detail);
const blank=v=>!String(v??'').trim();
const decode=s=>String(s??'').replace(/&(?:amp|lt|gt|quot|apos|#39);/g,m=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"}[m]));
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),decode(m[2]??m[3]??m[4])]));
const tags=(head,tag)=>[...head.matchAll(new RegExp('<'+tag+'\\b[^>]*>','gi'))].map(m=>attrs(m[0]));
const validTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?v:null;
const read=async fn=>{try{const r=await fn();return {ok:r.ok,status:r.status,body:await r.text(),cache:r.headers.get('Cache-Control')||'',type:r.headers.get('Content-Type')||''}}catch{return {ok:false,status:null,body:'',cache:'',type:''}}};
export async function runSeoAudit(e,d){
 const [home,robots,sitemap,admin,catalog,config,history,media,orderRows,webhook,errors]=await Promise.all([
  read(()=>d.page('/')),read(()=>d.page('/robots.txt')),read(()=>d.page('/sitemap.xml')),read(()=>d.admin()),d.catalog(),d.settings(),d.history(),d.media(),d.orders(),d.event('webhook'),d.event('500')
 ]);
 const origin=d.origin,canon=origin+'/';
 const head=home.body.split(/<\/?(?:body|header|main)\b/i)[0];
 const metas=tags(head,'meta'),links=tags(head,'link');
 const meta=name=>metas.find(m=>m.name?.toLowerCase()===name)?.content||'';
 const og=name=>metas.find(m=>m.property===name)?.content||'';
 const title=decode(head.match(/<title\b[^>]*>([^<]*)<\/title>/i)?.[1]||'').trim();
 const desc=meta('description').trim(),canonical=links.find(l=>l.rel?.toLowerCase()==='canonical')?.href||'';
 const viewport=meta('viewport'),robotsMeta=meta('robots').toLowerCase();
 const locs=[...sitemap.body.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map(m=>decode(m[1]));
 const unique=new Set(locs);
 const paths=['/','/shop','/select','/studio','/library','/bai-viet','/kitchen','/face',...catalog.content.map(x=>'/bai/'+encodeURIComponent(x.id)),...catalog.products.map(x=>'/san-pham/'+encodeURIComponent(x.id)),...catalog.affiliate.map(x=>'/moc-select/'+encodeURIComponent(x.id))];
 const expected=new Set(paths.map(p=>origin+p));
 const missing=[...expected].filter(p=>!unique.has(p));
 const unexpected=[...unique].filter(p=>!expected.has(p));
 const robotsLines=robots.body.split(/\r?\n/).map(x=>x.trim());
 const sitemapDeclared=robotsLines.some(x=>x.toLowerCase().startsWith('sitemap:')&&x.slice(8).trim()===origin+'/sitemap.xml');
 const denyAll=robotsLines.some(x=>/^disallow:\s*\/\s*(?:#.*)?$/i.test(x));
 const adminGuard=robotsLines.some(x=>/^disallow:\s*\/admin\/?\s*$/i.test(x));
 const adminMeta=tags(admin.body.split(/<body\b/i)[0],'meta').find(m=>m.name==='robots')?.content||'';
 let ldValid=false;try{ldValid=[...head.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].some(m=>{const v=JSON.parse(m[1]);return !!v['@type']&&!!v['@context']})}catch{}
 const checkList=[
  check('home','Trang chủ HTTP',home.ok?'ok':'error',home.status?'HTTP '+home.status:'Không nhận được phản hồi'),
  tri('title','Thẻ title',home.ok&&!!title,title?title+' · '+title.length+' ký tự':'Thiếu title'),
  tri('description','Meta description',home.ok&&!!desc,desc?desc+' · '+desc.length+' ký tự':'Thiếu mô tả trang'),
  tri('canonical','Canonical',home.ok&&canonical===canon,canonical||'Thiếu canonical'),
  tri('index','Cho phép lập chỉ mục trang chủ',home.ok&&!/\b(?:noindex|none)\b/.test(robotsMeta),robotsMeta||'Không có chỉ thị noindex trong HTML trang chủ'),
  tri('robots','robots.txt',robots.ok&&sitemapDeclared&&!denyAll&&adminGuard,robots.ok?(sitemapDeclared?'Có khai báo sitemap. ':'Thiếu khai báo sitemap đúng địa chỉ. ')+(denyAll?'Đang chặn toàn bộ. ':'')+(adminGuard?'Có chặn đường dẫn admin.':'Thiếu chặn admin.'):'Không tải được robots.txt'),
  tri('sitemap','Sitemap XML',sitemap.ok&&/<urlset\b/i.test(sitemap.body)&&/<\/urlset>/i.test(sitemap.body)&&locs.length===unique.size&&!missing.length&&!unexpected.length, sitemap.ok?locs.length+' URL · '+missing.length+' thiếu · '+unexpected.length+' ngoài danh sách · '+(locs.length-unique.size)+' trùng':'Không tải được sitemap'),
  tri('og','Open Graph',home.ok&&['og:title','og:description','og:url','og:image'].every(k=>!!og(k)),'Thẻ chia sẻ mạng xã hội: '+['og:title','og:description','og:url','og:image'].filter(k=>!!og(k)).length+'/4'),
  tri('jsonld','Dữ liệu cấu trúc JSON-LD',home.ok&&ldValid,ldValid?'Đọc được JSON-LD trang chủ; chưa xác minh rich results.':'Thiếu hoặc lỗi JSON-LD'),
  tri('admin','Admin noindex',admin.ok&&/\bnoindex\b/i.test(adminMeta),admin.ok?adminMeta||'Thiếu noindex':'Không đọc được admin.html'),
  check('gsc','Google Search Console',config.searchConsole?(meta('google-site-verification')===config.searchConsole?'ok':'warning'):'untested',config.searchConsole?(meta('google-site-verification')===config.searchConsole?'Thẻ xác minh có trong HTML; chưa xác minh quyền sở hữu trên Google.':'Chưa thấy thẻ xác minh trong HTML.'):'Chưa đặt mã HTML tag (có thể đã xác minh bằng DNS).')
 ];
 const inventory=[['Bài viết / ứng dụng / tài nguyên',catalog.content],['Sản phẩm trực tiếp (Mộc Shop)',catalog.products],['Sản phẩm affiliate (Mộc Select)',catalog.affiliate]].map(([label,rows])=>({label,total:rows.length,missingTitle:rows.filter(x=>blank(x.title||x.name)).length,missingImage:rows.filter(x=>blank(x.image)).length,missingDescription:rows.filter(x=>blank(x.description)).length}));
 const issues=[...catalog.content.map(x=>({...x,group:'Nội dung'})),...catalog.products.map(x=>({...x,group:'Mộc Shop'})),...catalog.affiliate.map(x=>({...x,group:'Mộc Select'}))].flatMap(x=>{const missing=[blank(x.title||x.name)&&'Tiêu đề',blank(x.image)&&'Ảnh bìa',blank(x.description)&&'Mô tả'].filter(Boolean);return missing.length?[{id:String(x.id),name:String(x.title||x.name||'(Chưa có tên)'),group:x.group,missing}]:[]});
 const requiredSecrets=['ADMIN_PASSWORD','AFF_TOKEN','PAYOS_CLIENT_ID','PAYOS_API_KEY','PAYOS_CHECKSUM_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET'];
 const bindings=[['Cloudflare D1 (DB)',!!e.DB],['Cloudflare R2 (MEDIA)',!!e.MEDIA],['R2 sao lưu (BACKUP)',!!e.BACKUP]];
 const secretStates=requiredSecrets.map(name=>({name,configured:name==='ADMIN_PASSWORD'?typeof e[name]==='string'&&e[name].length>=16:typeof e[name]==='string'&&!!e[name].trim()}));
 const latest=id=>{for(const h of history||[]){const x=h.checks?.find(y=>y.id===id);if(x)return {status:x.status,at:h.at,detail:x.detail}}return {status:'untested',at:null,detail:'Chưa chạy phép kiểm tra trong Website Health.'}};
 const ga=String(config.analytics||'');
 return {at:new Date().toISOString(),origin,checks:checkList,analytics:{measurementId:ga,valid:/^G-[A-Z0-9]+$/.test(ga)},speed:{viewport:home.ok&&/width\s*=\s*device-width/i.test(viewport),cache:home.cache,htmlBytes:new TextEncoder().encode(home.body).length,publicImagesOver300KB:media.over,publicImageCount:media.total},inventory,issues:issues.slice(0,40),issueCount:issues.length,system:{bindings,secretStates,db:latest('db'),media:latest('media'),payos:latest('payos'),webhookHealth:latest('webhook'),orderStates:orderRows,webhookAt:validTime(webhook?.at),webhookCount:Number.isInteger(webhook?.count)?webhook.count:0,errors500:{count:Number.isInteger(errors?.count)?errors.count:0,at:validTime(errors?.at)}}};
}
