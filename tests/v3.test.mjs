import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert';import w from '../worker.js';
const s=new DatabaseSync(':memory:');const st=(q,a=[])=>({bind:(...b)=>st(q,b),first:async()=>s.prepare(q).get(...a)??null,all:async()=>({results:s.prepare(q).all(...a)}),run:async()=>s.prepare(q).run(...a)});
const e={DB:{prepare:q=>st(q),batch:async l=>Promise.all(l.map(x=>x.run()))},ADMIN_PASSWORD:'x'.repeat(20),GOOGLE_CLIENT_ID:'i',GOOGLE_CLIENT_SECRET:'s',ASSETS:{fetch:async()=>new Response('ok')}};
const o='https://mi.test',call=(p,i={})=>w.fetch(new Request(o+p,i),e);
const l=await call('/api/reader/login');assert(l.headers.get('Location').includes(encodeURIComponent(o+'/api/reader/callback')));
const a=await call('/api/login',{method:'POST',headers:{Origin:o},body:JSON.stringify({password:e.ADMIN_PASSWORD})});const h={Cookie:a.headers.get('Set-Cookie').split(';')[0],Origin:o};
for(const p of ['/api/commerce/orders','/api/admin/members']){const r=await call(p,{headers:h});assert.equal(r.status,200);assert.deepEqual(await r.json(),[]);assert.equal((await call(p)).status,401);}
const b=await(await call('/api/backup',{headers:h})).json();assert.equal((await call('/api/restore',{method:'POST',headers:h,body:JSON.stringify(b)})).status,200);
const d=await(await call('/api/admin/health',{headers:h})).json();assert.equal(d.checks.schema.state,'ok');assert(d.checks.ebookStorage.detail.includes('EBOOKS'));
console.log('PASS v3');
