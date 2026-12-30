import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
import {artImageCandidates,normalizeArtImage} from '../public/art-media.js';
import {mediaBytes,mediaMime} from '../src/media.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(sql){const stmt=db.prepare(sql);const wrap=(args=[])=>({bind:(...a)=>wrap(a.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x)),first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return wrap()},batch:async stmts=>Promise.all(stmts.map(x=>x.run()))};
const origin='https://mi-on-mind.tranhamypr.workers.dev',env={DB,ASSETS:{fetch:async()=>new Response('html')},ADMIN_PASSWORD:'sample-password-long'};
const request=(path,opts={})=>worker.fetch(new Request(origin+path,opts),env);
const login=await request('/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({password:env.ADMIN_PASSWORD})});
assert.equal(login.status,200);
const auth={Origin:origin,Cookie:login.headers.get('Set-Cookie').split(';')[0]};
const binary=readFileSync(new URL('../public/editorial-flowers.webp',import.meta.url));
const fd=new FormData();fd.append('file',new File([binary],'art.webp',{type:'image/webp'}));
let result=await request('/api/upload',{method:'POST',headers:auth,body:fd});
assert.equal(result.status,201);const {url}=await result.json();assert.match(url,/^\/media\/[\w-]+$/);
result=await request(url);assert.equal(result.status,200);assert.equal(result.headers.get('Content-Type'),'image/webp');assert.deepEqual(Buffer.from(await result.arrayBuffer()),binary);
result=await request(url+'.webp');assert.equal(result.status,200);assert.deepEqual(Buffer.from(await result.arrayBuffer()),binary);
result=await request(url,{method:'HEAD'});assert.equal(result.status,200);assert.equal(result.headers.get('Content-Length'),String(binary.length));
result=await request('/media/missing');assert.equal(result.status,404);assert.equal(result.headers.get('Cache-Control'),'no-store');
const bad=new FormData();bad.append('file',new File(['<html>not an image</html>'],'bad.png',{type:'image/png'}));
result=await request('/api/upload',{method:'POST',headers:auth,body:bad});assert.equal(result.status,422);
assert.deepEqual(mediaBytes({data:[1,2,3]}),Uint8Array.from([1,2,3]));assert.equal(mediaMime(mediaBytes(binary)),'image/webp');
const bare=url.slice(7);
assert.equal(normalizeArtImage(bare,origin),url);
assert.equal(normalizeArtImage('media/'+bare,origin),url);
assert.equal(normalizeArtImage(origin+url+'.webp',origin),url);
assert.equal(normalizeArtImage('javascript:alert(1)',origin),'');
assert.equal(normalizeArtImage('https://drive.google.com/file/d/abc_123/view',origin),'https://drive.google.com/thumbnail?id=abc_123&sz=w1600');
assert.deepEqual(artImageCandidates({image:'/media/missing',coverUrl:url,thumbnail:url},origin),['/media/missing',url]);
const art={id:'art-demo',patch:{title:'Tác phẩm thử',category:'hoi-hoa',image:'/media/missing',coverUrl:url,status:'published'}};
result=await request('/api/records/art',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify(art)});assert.equal(result.status,201);
result=await request('/nghe-thuat/hoi-hoa');assert.equal(result.status,200);
const html=await result.text();assert.match(html,/art-tone-hoi-hoa/);assert.match(html,/src="\/media\/missing"/);assert.ok(html.includes(url));assert.match(html,/data-art-images/);
result=await request('/nghe-thuat/hoi-hoa/art-demo');assert.equal(result.status,200);const detail=await result.text();assert.match(detail,/data-art-zoom/);assert.ok(detail.includes(url));
const data=JSON.parse(db.prepare("SELECT data FROM records WHERE id='art-demo' AND kind='art'").get().data);
assert.equal(data.image,'/media/missing');assert.equal(data.coverUrl,url); // rendering never rewrites old records
console.log('PASS V5.11: authenticated upload → exact public bytes, HEAD, legacy image paths, MIME check, no-cache errors, art fallback markup, original records intact.');
// V5.12: all default topics have photo cards; a custom category still has an icon.
{
 const {ART_TOPICS}=await import('../public/art-topics.js');
 const {artTile}=await import('../public/art-ui.js');
 assert.equal(ART_TOPICS.length,8);
 for(const topic of ART_TOPICS){const tile=artTile(topic);assert.match(tile,/art-tile-photo/);assert.ok(tile.includes('/nghe-thuat/'+topic[0]));assert.match(tile,/art-tile-label/);}
 const custom=artTile(['custom-gallery','Danh mục mới']);
 assert.match(custom,/art-tile-custom/);assert.doesNotMatch(custom,/art-tile-photo/);
 const sheet=readFileSync(new URL('../public/art-editorial-gallery.webp',import.meta.url));
 assert.equal(mediaMime(mediaBytes(sheet)),'image/webp');
 const css=readFileSync(new URL('../public/art.css',import.meta.url),'utf8');
 assert.match(css,/art-editorial-gallery\.webp\?v=512/);
 assert.match(css,/background-size:400% 200%/);
 console.log('PASS V5.12: eight linked art photo cards, custom category fallback, local WebP sprite.');
}
