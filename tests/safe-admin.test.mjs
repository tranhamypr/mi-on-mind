import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
import {CONTENT_KINDS} from '../src/records.js';
import {webhookString} from '../src/commerce.js';
const db=new DatabaseSync(':memory:');const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');db.exec(schema.split('-- Additive only.')[0]); // simulate production V3/V4 before migration
const DB={prepare(sql){const stmt=db.prepare(sql);const wrap=(args=[])=>({bind:(...a)=>wrap(a),first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return wrap()},batch:async stmts=>{db.exec('BEGIN');try{const results=[];for(const s of stmts)results.push(await s.run());db.exec('COMMIT');return results}catch(err){db.exec('ROLLBACK');throw err}}};
const files=new Map([['old-r2-key','%PDF-old-purchase'],['new-r2-key','%PDF-new-version'],['classic-key','%PDF-classic']]);let deleteCalls=0;
const EBOOKS={head:async key=>files.has(key)?{httpMetadata:{contentType:'application/pdf'}}:null,get:async key=>files.has(key)?{body:files.get(key)}:null,list:async()=>({objects:[]}),put:async(key,body)=>{files.set(key,await new Response(body).text())},delete:async()=>{deleteCalls++;throw Error('Never delete') }};
const origin='https://mi.test',env={DB,EBOOKS,ASSETS:{fetch:async r=>{try{return new Response(readFileSync(new URL('../public'+new URL(r.url).pathname,import.meta.url),'utf8'))}catch{return new Response('Not found',{status:404})}}},ADMIN_PASSWORD:'sample-password-long',GOOGLE_CLIENT_ID:'sample',GOOGLE_CLIENT_SECRET:'sample',PAYOS_CLIENT_ID:'test-client',PAYOS_API_KEY:'test-api',PAYOS_CHECKSUM_KEY:'test-checksum',AFF_TOKEN:'test-aff'};
const sha=async x=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))).toString('hex');
for(const id of ['a','b']){db.prepare('INSERT INTO reader_users VALUES (?,?,?)').run(id,id+'@example.test',id);db.prepare('INSERT INTO reader_sessions VALUES (?,?,?)').run(await sha(id),id,Date.now()+1000000)}
db.prepare('INSERT INTO sessions VALUES (?,?)').run(await sha('admin'),Date.now()+1000000);
const ins=db.prepare('INSERT INTO records(kind,id,data) VALUES (?,?,?)');
const original={title:'Ebook original',description:'Mô tả cũ',content:'Nội dung cũ',price:50000,image:'https://test.example/cover.jpg',preview:'/media/old',fullKey:'old-r2-key',status:'published',seoTitle:'Tiêu đề SEO',seoDescription:'Mô tả SEO',author:'Mi',extra:{preserve:true,hidden:'legacy'}};
ins.run('ebooks','ebook-a',JSON.stringify(original));
ins.run('classics','classic-a',JSON.stringify({title:'Sách cổ',content:'Nội dung cổ',status:'published',price:60000,fullKey:'classic-key'}));
ins.run('ebooks','missing',JSON.stringify({title:'Missing PDF',status:'published',price:50000,fullKey:'missing-key'}));
for(const k of CONTENT_KINDS.filter(x=>!['ebooks','classics'].includes(x)))ins.run(k,'type-'+k,JSON.stringify({title:'Original '+k,description:'Giữ nguyên',status:'published',extra:{a:1,b:['x']},...(k==='posts'?{affiliate:{enabled:true,modes:[0,3],ids:['x'],pos:'bottom',legacy:42}}:{}),...(k==='products'?{category:'thu-vien-sach',subcategory:'sach-tre-em',kids:{ages:['3–4'],genres:['Truyện tranh'],featured:true,order:1,legacy:true}}:{})}));
const req=(path,{method='GET',body,cookie='mom_admin=admin',headers={}}={})=>worker.fetch(new Request(origin+path,{method,headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
const read=async(k,id)=>{const r=await req('/api/records/'+k+'/'+id);assert.equal(r.status,200);return r.json()};
const patch=async(k,id,version,patch,draftVersion)=>req('/api/records/'+k+'/'+id,{method:'PATCH',body:{expectedVersion:version,patch,draftVersion}});
let row=await read('ebooks','ebook-a');assert.equal(row._version,0);assert.equal(row.fullKey,original.fullKey);
let r=await req('/api/records/ebooks/ebook-a',{method:'POST',body:{title:'Old stale frontend'}});assert.equal(r.status,409);assert.equal((await read('ebooks','ebook-a')).title,original.title);
for(const [f,v] of [['title','Ebook revised'],['price',75000],['description','Mô tả mới'],['content','Giới thiệu mới'],['preview','/media/new-preview']]){
 row=await read('ebooks','ebook-a');const before={...row};r=await patch('ebooks','ebook-a',row._version,{[f]:v});assert.equal(r.status,200,await r.clone().text());row=await read('ebooks','ebook-a');for(const k of Object.keys(original))if(k!==f)assert.deepEqual(row[k],before[k],k+' must survive '+f);assert.deepEqual(row[f],v);
}
assert.equal(row.fullKey,'old-r2-key');
const staleVersion=row._version;r=await patch('ebooks','ebook-a',staleVersion,{title:'Tab 1'});assert.equal(r.status,200);r=await patch('ebooks','ebook-a',staleVersion,{price:88000});assert.equal(r.status,409);assert.equal((await read('ebooks','ebook-a')).price,75000);
row=await read('ebooks','ebook-a');const concurrent=await Promise.all([patch('ebooks','ebook-a',row._version,{title:'Tab A'}),patch('ebooks','ebook-a',row._version,{title:'Tab B'})]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
for(const k of CONTENT_KINDS.filter(x=>!['ebooks','classics'].includes(x))){const old=await read(k,'type-'+k);assert.equal((await patch(k,old.id,old._version,{title:'New '+k})).status,200);const after=await read(k,old.id);assert.deepEqual(after.extra,old.extra);assert.equal(after.description,old.description);if(k==='posts')assert.deepEqual(after.affiliate,old.affiliate);if(k==='products')assert.deepEqual(after.kids,old.kids)}
row=await read('posts','type-posts');assert.equal((await patch('posts',row.id,row._version,{affiliate:{pos:'middle'}})).status,200);assert.equal((await read('posts',row.id)).affiliate.legacy,42);
row=await read('ebooks','ebook-a');
for(const bad of ['',null,'non-existent-key','https://test.example/private.pdf']){r=await patch('ebooks',row.id,row._version,{fullKey:bad});assert.ok(r.status>=400);assert.equal((await read('ebooks',row.id)).fullKey,'old-r2-key')}
const draftPath='/api/admin/content/drafts/ebooks/'+row.id;
r=await req(draftPath,{method:'POST',body:{baseVersion:row._version,expectedDraftVersion:null,form:{title:'Draft not public',fullKey:'old-r2-key',price:'78000'}}});assert.equal(r.status,200);let draft=await r.json();
assert.notEqual((await read('ebooks',row.id)).title,'Draft not public');assert.doesNotMatch(JSON.stringify(await(await req('/api/public',{cookie:''})).json()),/Draft not public/);
r=await req(draftPath,{method:'POST',body:{baseVersion:row._version,expectedDraftVersion:null,form:{title:'Other tab'}}});assert.equal(r.status,409);
r=await req(draftPath,{method:'POST',body:{baseVersion:row._version,expectedDraftVersion:draft.version,form:{title:'Draft again',fullKey:'old-r2-key'}}});assert.equal(r.status,200);draft=await r.json();
r=await patch('ebooks',row.id,row._version,{title:'Published after draft'},draft.version);assert.equal(r.status,200);assert.equal(await(await req(draftPath)).json(),null);
r=await req('/api/admin/content/drafts/tests/new-test',{method:'POST',body:{baseVersion:null,expectedDraftVersion:null,form:{title:'Draft tests',questions:'[invalid JSON'}}});assert.equal(r.status,200);assert.equal((await req('/api/records/tests/new-test')).status,404);
const newDraft=await(await req('/api/admin/content/drafts/tests/new-test')).json();assert.equal(newDraft.form.questions,'[invalid JSON');
r=await req('/api/admin/content/drafts/books/new-book',{method:'POST',body:{baseVersion:null,expectedDraftVersion:null,form:{title:'New book'}}});const dnew=await r.json();
r=await req('/api/records/books',{method:'POST',body:{id:'new-book',patch:{title:'New book',status:'draft'},draftVersion:dnew.version}});assert.equal(r.status,201);assert.equal((await read('books','new-book')).title,'New book');assert.equal(await(await req('/api/admin/content/drafts/books/new-book')).json(),null);
r=await req('/api/records/books',{method:'POST',body:{id:'new-book',patch:{title:'overwrite'}}});assert.equal(r.status,409);
let current=await read('ebooks','ebook-a'),history=await(await req('/api/records/ebooks/ebook-a/history')).json();assert.ok(history.some(v=>v.data.title===original.title&&v.data.fullKey===original.fullKey));
const baseline=history.find(v=>v.data.title===original.title);
r=await req('/api/records/ebooks/ebook-a/restore-revision',{method:'POST',body:{revision:baseline.revision,expectedVersion:current._version}});assert.equal(r.status,200);current=await read('ebooks','ebook-a');assert.equal(current.title,original.title);assert.equal(current.price,original.price);assert.equal(current.fullKey,original.fullKey);assert.deepEqual(current.extra,original.extra);
// New payment order before full file replacement.
const provider=new Map();let createCalls=0,lookupCalls=0;
const realFetch=globalThis.fetch;globalThis.fetch=async(url,opts)=>{assert.match(String(url),/^https:\/\/api-merchant\.payos\.vn/);if(opts.method==='POST'){const d=JSON.parse(opts.body);createCalls++;const id=d.orderCode.toString(16).padStart(32,'0');provider.set(d.orderCode,{id,orderCode:d.orderCode,status:'PENDING',amount:d.amount,amountPaid:0});return Response.json({code:'00',data:{paymentLinkId:id,orderCode:d.orderCode,amount:d.amount,status:'PENDING',checkoutUrl:'https://pay.payos.vn/web/'+id}})}lookupCalls++;const code=Number(String(url).split('/').at(-1));return Response.json(provider.has(code)?{code:'00',data:provider.get(code)}:{code:'99'})};
const buy=(user,id='ebook-a')=>req('/api/commerce/create',{method:'POST',body:{id,kind:'ebooks',amount:1},cookie:'mi_reader='+user});
let order=await(await buy('a')).json();assert.ok(order.checkoutUrl);const o=db.prepare('SELECT * FROM ebook_orders WHERE token=?').get(order.token);assert.equal(o.filekey,'old-r2-key');assert.equal(o.amount,50000);
const reused=await(await buy('a')).json();assert.equal(reused.token,order.token);assert.equal(reused.reused,true);assert.equal(createCalls,1);
const sig=async d=>Buffer.from(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new TextEncoder().encode(env.PAYOS_CHECKSUM_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(webhookString(d)))).toString('hex');
const hook=async(data,good=true)=>req('/api/commerce/webhook',{method:'POST',cookie:'',headers:{Origin:'https://external.test'},body:{code:'00',success:true,data,signature:good?await sig(data):'0'.repeat(64)}});
r=await hook({orderCode:o.code,amount:o.amount},false);assert.equal(r.status,401);
provider.get(o.code).status='PAID';provider.get(o.code).amountPaid=1;r=await hook({orderCode:o.code,amount:o.amount});assert.equal(r.status,409);assert.equal(db.prepare('SELECT status FROM ebook_orders WHERE code=?').get(o.code).status,'PENDING');
provider.get(o.code).amountPaid=o.amount;r=await hook({orderCode:o.code,amount:o.amount});assert.equal(r.status,200);assert.equal(db.prepare('SELECT status FROM ebook_orders WHERE code=?').get(o.code).status,'PAID');
const dl='/api/commerce/download?token='+order.token;assert.equal(await(await req(dl,{cookie:'mi_reader=a'})).text(),'%PDF-old-purchase');assert.equal((await req(dl,{cookie:'mi_reader=b'})).status,403);
current=await read('ebooks','ebook-a');r=await patch('ebooks','ebook-a',current._version,{fullKey:'new-r2-key',price:88000,title:'Ebook new edition'});assert.equal(r.status,200);
assert.equal((await(await buy('a')).json()).alreadyPurchased,true);assert.equal(createCalls,1);assert.equal(await(await req(dl,{cookie:'mi_reader=a'})).text(),'%PDF-old-purchase');
const bOrder=await(await buy('b')).json();const bSnapshot=db.prepare('SELECT * FROM ebook_orders WHERE token=?').get(bOrder.token);assert.equal(bSnapshot.filekey,'new-r2-key');assert.equal(bSnapshot.amount,88000);assert.equal(createCalls,2);
current=await read('ebooks','ebook-a');r=await req('/api/records/ebooks/ebook-a',{method:'DELETE',body:{expectedVersion:current._version}});assert.equal(r.status,200);assert.equal((await read('ebooks','ebook-a')).status,'trash');
assert.equal((await req('/ebook/ebook-a',{cookie:''})).status,404);assert.doesNotMatch(await(await req('/sitemap.xml',{cookie:''})).text(),/\/ebook\/ebook-a/);assert.equal((await(await req('/api/records/ebooks')).json()).some(x=>x.id==='ebook-a'),false);assert.ok((await(await req('/api/admin/content/trash')).json()).some(x=>x.id==='ebook-a'));
assert.equal(await(await req(dl,{cookie:'mi_reader=a'})).text(),'%PDF-old-purchase');assert.equal((await(await buy('a')).json()).alreadyPurchased,true);
current=await read('ebooks','ebook-a');r=await req('/api/records/ebooks/ebook-a/restore',{method:'POST',body:{expectedVersion:current._version}});assert.equal(r.status,200);assert.equal((await read('ebooks','ebook-a')).status,'published');
let html=await(await req('/ebook/ebook-a',{cookie:''})).text();assert.match(html,/Mua ebook/);assert.doesNotMatch(html,/new-r2-key|old-r2-key/);
html=await(await req('/ebook/missing',{cookie:''})).text();assert.doesNotMatch(html,/data-detail-buy/);assert.match(html,/File PDF đầy đủ chưa có trong kho/);
assert.match(await(await req('/sach-co/classic-a',{cookie:''})).text(),/Sách cổ/);
assert.match(await(await req('/san-pham/type-products',{cookie:''})).text(),/New products/);
assert.equal(deleteCalls,0);assert.ok(files.has('old-r2-key')&&files.has('new-r2-key'));
r=await req('/api/restore',{method:'POST',body:{version:1,records:[{kind:'ebooks',id:'ebook-a',data:JSON.stringify({title:'Clobber'})},{kind:'books',id:'restored-missing',data:JSON.stringify({title:'Imported',status:'draft'})}],orders:[{code:999999,status:'PAID'}]}});const imported=await r.json();assert.equal(imported.inserted,1);assert.equal(imported.skipped,1);assert.equal((await read('ebooks','ebook-a')).title,'Ebook new edition');assert.equal(db.prepare('SELECT COUNT(*) n FROM ebook_orders').get().n,2);
assert.equal((await req('/api/admin/content/trash',{cookie:'mi_reader=a'})).status,401);
globalThis.fetch=realFetch;
console.log('PASS V5: migration on old schema, exact patch all content types, CAS stale/concurrent tabs, draft isolation/recovery/conflict, revision snapshot/restore, invalid R2 links, PayOS webhook and duplicate protection, immutable paid file after replacement/trash, private details, safe backup import.');
