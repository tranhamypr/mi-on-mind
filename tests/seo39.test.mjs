import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker from '../src/worker.js';
import {healthEvent} from '../src/health.js';
const origin='https://mocduong.tranhamypr.workers.dev';
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 const DB={prepare(query){const stmt=sql.prepare(query);let a=[];return {bind(...v){a=v;return this},async first(){return stmt.get(...a)??null},async all(){return {results:stmt.all(...a)}},async run(){return {meta:{changes:Number(stmt.run(...a).changes)}}}}}};
 const env={DB,ASSETS:{async fetch(r){try{return new Response(readFileSync(new URL('../public'+new URL(r.url).pathname,import.meta.url),'utf8'))}catch{return new Response('',{status:404})}}},ADMIN_PASSWORD:'test-password-123456',AFF_TOKEN:'fake-aff-secret',GOOGLE_CLIENT_ID:'fake-google-id',GOOGLE_CLIENT_SECRET:'fake-google-secret',SITE_URL:origin};
 const req=(path,method='GET',data,cookie)=>worker.fetch(new Request(origin+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)}),env);
 return {sql,env,req};
}
test('SEO audit is admin only, inspects real SEO, tracks published metadata, preserves GA settings and emits correct child URLs',async()=>{
 const {sql,env,req}=fixture();
 try{
 assert.equal((await req('/api/admin/seo-audit')).status,401);
 const login=await req('/api/admin/login','POST',{password:env.ADMIN_PASSWORD});const cookie=login.headers.get('Set-Cookie').split(';')[0];
 const long='Nội dung giới thiệu '.repeat(20);
 sql.prepare("INSERT INTO content(id,kind,title,category,description,body,image,status) VALUES(?,?,?,?,?,?,?,?)").run('post1','article','Dạy trẻ 3 tuổi','Nuôi dạy con',long,'MOC_RICH_V1:<p>PHẦN ĐẦY ĐỦ RIÊNG</p>','/media/test','published');
 sql.exec("INSERT INTO content(id,kind,title,status) VALUES('draft','article','Bài nháp','draft'); INSERT INTO products(id,name,price,kind,status) VALUES('p1','Trà Mộc',1000,'physical','published'); INSERT INTO media_files(key,name,mime,size) VALUES('public/big','Ảnh','image/webp',400000),('private/secret','Ảnh riêng','image/webp',600000)");
 sql.prepare('INSERT INTO affiliate_products(id,data) VALUES(?,?)').run('aff1',JSON.stringify({id:'aff1',title:'Túi chườm',category:'moc-tools',status:'published',url:'https://example.org/aff',description:'Hàng affiliate'}));
 assert.equal((await req('/api/admin/settings','PUT',{title:'Mộc & Dưỡng',description:'Mô tả thử',analytics:'G-OLD',searchConsole:'tag_123',ogImage:'assets/hero.webp',visual:{banner:'assets/hero.webp'}},cookie)).status,200);
 assert.equal((await req('/api/admin/seo-analytics','PUT',{analytics:'BAD'},cookie)).status,400);
 assert.equal((await req('/api/admin/seo-analytics','PUT',{analytics:'G-NEW123'},cookie)).status,200);
 let config=await (await req('/api/admin/settings','GET',undefined,cookie)).json();assert.equal(config.title,'Mộc & Dưỡng');assert.equal(config.searchConsole,'tag_123');assert.equal(config.analytics,'G-NEW123');assert.equal(config.visual.banner,'/assets/hero.webp');
 assert.equal((await req('/api/admin/settings','PUT',{title:'Mộc Dưỡng',description:'Mô tả mới',searchConsole:'tag_123',visual:config.visual,ogImage:'assets/hero.webp'},cookie)).status,200);
 config=await (await req('/api/admin/settings','GET',undefined,cookie)).json();assert.equal(config.analytics,'G-NEW123');
 const home=await (await req('/')).text();
 assert.match(home,/google-site-verification" content="tag_123"/);
 assert.match(home,/href="\/bai\/post1"/);assert.match(home,/href="\/san-pham\/p1"/);assert.match(home,/href="\/moc-select\/aff1"/);
 assert.doesNotMatch(home,/PHẦN ĐẦY ĐỦ RIÊNG|Bài nháp/);
 const list=await req('/bai-viet');assert.equal(list.status,200);assert.match(await list.text(),/href="\/bai\/post1"/);
 for(const [path,title] of [['/bai/post1','Dạy trẻ 3 tuổi'],['/san-pham/p1','Trà Mộc'],['/moc-select/aff1','Túi chườm']]){
  const r=await req(path);assert.equal(r.status,200);const html=await r.text();assert.ok(html.includes('<title>'+title+'</title>'));assert.ok(html.includes('href="'+origin+path+'"'));
  if(path.startsWith('/bai/')){assert.match(html,/PHẦN ĐẦY ĐỦ RIÊNG/);assert.doesNotMatch(html,/MOC_RICH_V1:/);}
 }
 for(const path of ['/bai/draft','/san-pham/missing','/moc-select/missing','/bai/post1/nested'])assert.equal((await req(path)).status,404,path);
 const sitemap=await(await req('/sitemap.xml')).text();
 assert.match(sitemap,/\/bai-viet<\/loc>/);assert.match(sitemap,/\/bai\/post1<\/loc>/);assert.match(sitemap,/\/san-pham\/p1<\/loc>/);assert.match(sitemap,/\/moc-select\/aff1<\/loc>/);assert.doesNotMatch(sitemap,/\/bai\/draft/);
 await healthEvent(env,'webhook');await healthEvent(env,'webhook');
 const report=await req('/api/admin/seo-audit','GET',undefined,cookie);assert.equal(report.status,200);
 const d=await report.json();for(const x of d.checks)assert.equal(x.status,'ok',JSON.stringify(x));
 assert.equal(d.analytics.measurementId,'G-NEW123');assert.equal(d.speed.publicImagesOver300KB,1);assert.equal(d.inventory[0].total,1);assert.equal(d.inventory[1].missingImage,1);assert.equal(d.inventory[2].total,1);
 assert.equal(d.system.webhookCount,2);assert.equal(d.system.errors500.count,0);assert.ok(!JSON.stringify(d).includes('fake-google-secret'));assert.ok(!JSON.stringify(d).includes('private/secret'));
 assert.equal((await req('/admin.html')).headers.get('X-Robots-Tag'),'noindex, nofollow');
 // Force a real Worker 500 without altering business data; verify best-effort error telemetry.
 const assets=env.ASSETS;env.ASSETS={fetch:async()=>{throw Error('fake failure')}};
 assert.equal((await req('/')).status,500);env.ASSETS=assets;
 const after=await(await req('/api/admin/seo-audit','GET',undefined,cookie)).json();assert.equal(after.system.errors500.count,1);
 }finally{sql.close()}
});
test('SEO dashboard escapes diagnostics and labels throughput and log limits accurately',()=>{
 const c=vm.createContext({window:{},document:{getElementById(){return null}},Date,Number});
 vm.runInContext(readFileSync(new URL('../public/seo39.js',import.meta.url),'utf8'),c);
 const html=c.window.MocSEO.view({at:'2026-12-29T00:00:00Z',checks:[{label:'Title',status:'ok',detail:'<bad>'}],analytics:{valid:true,measurementId:'G-TEST'},speed:{viewport:true,cache:'no-cache',publicImagesOver300KB:1,publicImageCount:2},inventory:[],issues:[],system:{bindings:[],secretStates:[],errors500:{count:0}}},{ok:true,ms:87,bytes:1000});
 assert.match(html,/&lt;bad&gt;/);assert.doesNotMatch(html,/<bad>/);assert.match(html,/87 ms/);assert.match(html,/seo-ga-form/);assert.match(html,/Core Web Vitals/);assert.match(html,/không phải số ảnh đã tải trong phiên/);
});
test('category editor always provides useful presets, keeps custom existing category and exposes add button',()=>{
 const c=vm.createContext({window:{},document:{addEventListener(){}},fetch:()=>new Promise(()=>{})});
 vm.runInContext(readFileSync(new URL('../public/admin.js',import.meta.url),'utf8'),c);
 const html=vm.runInContext("page='article';configs={categories:[{name:'Tùy chỉnh',kind:'content'}]};categoryField({category:'Danh mục cũ'},false)",c);
 assert.match(html,/Nuôi dạy con/);assert.match(html,/Tùy chỉnh/);assert.match(html,/value="Danh mục cũ" selected/);assert.match(html,/create-category-inline/);
});
test('public article listing uses real child links, bounded summaries, categories and full body only on detail route',()=>{
 const app={innerHTML:''},results={innerHTML:'',scrollIntoView(){}},category={value:''},search={value:''};
 const list=Array.from({length:13},(_,i)=>({id:'article-'+i,kind:'article',title:'Bài '+i,category:i===0?'Nuôi dạy con':'Dưỡng sinh',description:'Đoạn mô tả dài '.repeat(30),body:'NỘI DUNG TOÀN BÀI '+i,status:'published',blocks:[]}));
 list.push({id:'draft',kind:'article',title:'BẢN NHÁP',description:'nháp',status:'draft',blocks:[]});
 const loc={hash:'#articles'};
 const c=vm.createContext({
  window:{MOC_SHOP:[],MOC_CATALOG:{affiliate:[]},MOC_PAGE:()=>loc.hash.slice(1),MocRich:{render:s=>s}},
  catalog:{shop:[]},data:list,MOC_PAGES:[],location:loc,$:id=>id==='app'?app:id==='moc-articles-results'?results:id==='moc-article-category'?category:id==='moc-article-search'?search:null,
  render(){},esc:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),safeUrl:()=>'',load:(_,d)=>d,document:{addEventListener(){}}
 });
 vm.runInContext(readFileSync(new URL('../public/v142.js',import.meta.url),'utf8'),c);
 assert.match(app.innerHTML,/Nuôi dạy con/);assert.match(results.innerHTML,/href="\/bai\/article-0"/);
 assert.doesNotMatch(results.innerHTML,/NỘI DUNG TOÀN BÀI|BẢN NHÁP/);
 assert.equal((results.innerHTML.match(/class="moc-article-card"/g)||[]).length,12);
 assert.match(results.innerHTML,/Trang 1 \/ 2/);
 category.value='Nuôi dạy con';vm.runInContext('render()',c);assert.equal((results.innerHTML.match(/class="moc-article-card"/g)||[]).length,1);
 loc.hash='#bai-article-0';vm.runInContext('render()',c);assert.match(app.innerHTML,/NỘI DUNG TOÀN BÀI 0/);
 loc.hash='#bai-draft';vm.runInContext('render()',c);assert.doesNotMatch(app.innerHTML,/BẢN NHÁP/);
});
