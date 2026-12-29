import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker from '../worker.js';
import {googleHead,googleConfig} from '../src/google-integrations.js';
import {safePage,safeReferrer,isMeasurementPage} from '../public/analytics.js';
const ga='G-TEST1234AB',verify='test-verification-123456789';
assert.equal(googleHead({}), '');
assert.equal(googleHead({GA4_MEASUREMENT_ID:'"><script>evil</script>',GOOGLE_SITE_VERIFICATION:'<bad>'},true),'');
assert.equal(googleConfig({GA4_MEASUREMENT_ID:'wrong'}).analytics.state,'invalid');
assert.match(googleHead({GA4_MEASUREMENT_ID:ga}),/data-mi-ga="G-TEST1234AB"/);
assert.doesNotMatch(googleHead({GOOGLE_SITE_VERIFICATION:verify}),/google-site-verification/);
assert.match(googleHead({GOOGLE_SITE_VERIFICATION:verify},true),/google-site-verification/);
assert.equal(safePage('https://mi.test/ebook/x?token=SECRET&email=private#journal'),'https://mi.test/ebook/x');
assert.equal(safeReferrer('https://people.test/private?email=private','https://mi.test'),'https://people.test/');
for(const p of ['/admin.html','/account.html','/checkout.html','/health.html','/api/reader/me'])assert.equal(isMeasurementPage(p),false);
for(const p of ['/','/collections.html','/bai-viet/chu-de/dao-phat','/thu-vien-sach','/ebook/abc'])assert.equal(isMeasurementPage(p),true);
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(sql){const stmt=db.prepare(sql);const wrap=(args=[])=>({bind:(...a)=>wrap(a),first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return wrap()},batch:async xs=>{for(const x of xs)await x.run()}};
const env={DB,ADMIN_PASSWORD:'sample-password-long',GA4_MEASUREMENT_ID:ga,GOOGLE_SITE_VERIFICATION:verify,ASSETS:{fetch:async r=>{try{return new Response(readFileSync(new URL('../public'+new URL(r.url).pathname,import.meta.url),'utf8'))}catch{return new Response('missing',{status:404})}}}};
const req=(p,extra={})=>worker.fetch(new Request('https://mi.test'+p,extra),env);
db.prepare('INSERT INTO records(kind,id,data) VALUES (?,?,?)').run('posts','zen',JSON.stringify({title:'Sống chậm',category:'Đạo Phật',status:'published'}));
db.prepare('INSERT INTO records(kind,id,data) VALUES (?,?,?)').run('ebooks','ebook-a',JSON.stringify({title:'Ebook thử',status:'published'}));
const home=await(await req('/')).text();assert.match(home,/google-site-verification" content="test-verification-123456789"/);assert.match(home,/data-mi-ga="G-TEST1234AB"/);assert.doesNotMatch(home,/googletagmanager\.com\/gtag\/js/);
for(const p of ['/bai-viet/zen','/bai-viet/chu-de/dao-phat','/thu-vien-sach','/collections.html','/ebook/ebook-a']){const h=await(await req(p)).text();assert.match(h,/data-mi-ga="G-TEST1234AB"/);assert.doesNotMatch(h,/google-site-verification/);}
for(const p of ['/admin.html','/account.html','/checkout.html','/health.html']){const h=await(await req(p)).text();assert.doesNotMatch(h,/data-mi-ga|google-site-verification|analytics\.js\?v=52/)}
const publicHealth=await(await req('/api/health')).json();assert.equal(publicHealth.googleAnalytics,true);assert.equal(publicHealth.googleSearchConsole,true);
const sha=async t=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))).toString('hex');db.prepare('INSERT INTO sessions VALUES (?,?)').run(await sha('admin'),Date.now()+10000);
const h=await(await req('/api/admin/health',{headers:{Cookie:'mom_admin=admin'}})).json();assert.equal(h.seo.integrations.analytics.tagPresent,true);assert.equal(h.seo.integrations.searchConsole.tagPresent,true);
env.GA4_MEASUREMENT_ID='';env.GOOGLE_SITE_VERIFICATION='';const noConfig=await(await req('/')).text();assert.doesNotMatch(noConfig,/data-mi-ga|google-site-verification/);
const source=readFileSync(new URL('../public/analytics.js',import.meta.url),'utf8').replace(/export const /g,'const ');
function mockConsent(initial,path='/'){
 let stored=initial,notice=null,scripts=[],footer=[],reloads=0;
 const make=tag=>({tag,children:[],dataset:{},append(x){this.children.push(x);if(tag==='head')scripts.push(x)},remove(){this.removed=true},setAttribute(){},querySelector(s){return this[s]??=make('button')}});
 const document={readyState:'complete',referrer:'https://other.test/private?email=example',title:'Public',cookie:'',head:make('head'),body:{append(x){if(x.className==='mi-analytics-notice')notice=x}},createElement:make,querySelector(s){if(s==='script[data-mi-ga]')return {dataset:{miGa:ga}};if(s==='footer')return {append:x=>footer.push(x)};return null}};
 const location={pathname:path,href:'https://mi.test'+path+'?token=secret#journal',origin:'https://mi.test',hostname:'mi.test',reload(){reloads++}};
 const window={},localStorage={getItem:()=>stored,setItem:(k,v)=>{stored=v}};
 vm.runInNewContext(source,{document,location,window,localStorage,URL,Date,encodeURIComponent});
 return {window,scripts,footer,get notice(){return notice},get stored(){return stored},get reloads(){return reloads}};
}
const undecided=mockConsent('');assert.equal(undecided.scripts.length,0);assert.ok(undecided.notice);
undecided.notice.querySelector('[data-yes]').onclick();assert.equal(undecided.stored,'granted');assert.equal(undecided.scripts.length,1);assert.match(undecided.scripts[0].src,/googletagmanager\.com/);const events=undecided.window.dataLayer.map(x=>Array.from(x));assert.ok(events.some(x=>x[0]==='event'&&x[1]==='page_view'&&x[2].page_location==='https://mi.test/'));assert.doesNotMatch(JSON.stringify(events),/token=secret|email=example|#journal/);
undecided.footer[0].onclick();undecided.notice.querySelector('[data-no]').onclick();assert.equal(undecided.stored,'denied');assert.equal(undecided.reloads,1);assert.equal(undecided.window['ga-disable-'+ga],true);
const declined=mockConsent('');declined.notice.querySelector('[data-no]').onclick();assert.equal(declined.scripts.length,0);assert.equal(declined.stored,'denied');
assert.equal(mockConsent('denied').scripts.length,0);assert.equal(mockConsent('granted','/checkout.html').scripts.length,0);
assert.equal(mockConsent('granted').scripts.length,1);
console.log('PASS V5.2: validated GA/GSC values, public HTML only, missing/invalid tags safe, actual tag status, consent opt-in/refusal/revocation, URL query/hash/referrer sanitization, no private-page loader.');
