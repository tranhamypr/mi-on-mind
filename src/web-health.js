import {googleConfig} from './google-integrations.js';
import {schemaGaps} from './db.js';
import {physicalSchemaGaps} from './physical-schema.js';
import {saleReadiness} from './commerce.js';
import {seoHealth} from './seo-health.js';
export const VERSION='2026.12.31-mi-commerce-stability-v5.13.1';
export async function webHealth(r,e,detail=false){
 const start=Date.now(),checks={};
 const probe=async(key,fn)=>{try{checks[key]={state:await fn()?'ok':'missing'}}catch{checks[key]={state:'error'}}};
 await Promise.all([
  probe('database',async()=>!!await e.DB.prepare('SELECT 1 AS ok').first()),
  (async()=>{try{const g=[...await schemaGaps(e.DB),...await physicalSchemaGaps(e.DB)];checks.schema={state:g.length?'missing':'ok',detail:g.length?'Thiếu '+g.join(', ')+'. Kiểm tra migration-v3.sql, migration-v5-safe-admin.sql, migration-v5.13-physical.sql và migration-v5.13.1-commerce.sql. Không tạo lại D1.':''}}catch{checks.schema={state:'error',detail:'Không đọc được cấu trúc D1'}}})(),
  probe('ebookStorage',async()=>{if(!e.EBOOKS)return false;await e.EBOOKS.list({limit:1});return true}),
  probe('assets',async()=>{const response=await e.ASSETS.fetch(new Request(new URL('/index.html',r.url)));return response.ok})
 ]);
 const configured=(key,v)=>checks[key]={state:v?'configured':'missing'};
 configured('admin',typeof e.ADMIN_PASSWORD==='string'&&e.ADMIN_PASSWORD.length>=16);
 configured('google',!!(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET&&(!e.GOOGLE_REDIRECT_URI||e.GOOGLE_REDIRECT_URI===new URL('/api/reader/callback',r.url).href)));
 configured('payos',!!(e.PAYOS_CLIENT_ID&&e.PAYOS_API_KEY&&e.PAYOS_CHECKSUM_KEY));
 configured('affiliate',!!e.AFF_TOKEN);
 const need=(k,names)=>{const m=names.filter(n=>!e[n]);if(m.length)checks[k].detail='Thiếu: '+m.join(', ')};
 need('google',['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET']);need('payos',['PAYOS_CLIENT_ID','PAYOS_API_KEY','PAYOS_CHECKSUM_KEY']);need('affiliate',['AFF_TOKEN']);need('admin',['ADMIN_PASSWORD']);
 if(!e.EBOOKS)checks.ebookStorage.detail='Thiếu R2 binding EBOOKS (bucket private)';
 // No transactions, secret values or reader data are returned. Configuration is not a provider connectivity check.
 const ok=checks.database.state==='ok'&&checks.assets.state==='ok';
 const ready=Object.values(checks).every(x=>['ok','configured'].includes(x.state));
 const integrations=googleConfig(e);
 const out={ok,ready,googleAnalytics:integrations.analytics.state==='configured',googleSearchConsole:integrations.searchConsole.state==='configured',version:VERSION,db:checks.database.state==='ok',schema:checks.schema.state==='ok',media:checks.ebookStorage.state==='ok',admin:checks.admin.state==='configured',google:checks.google.state==='configured',payos:checks.payos.state==='configured',aff:checks.affiliate.state==='configured',checkedAt:new Date().toISOString()};
 if(detail){
  let sales;
  try{const rows=(await e.DB.prepare("SELECT kind,id,data FROM records WHERE kind IN ('ebooks','classics','resources') AND json_extract(data,'$.status')='published' ORDER BY updated DESC LIMIT 15").all()).results;sales=[];for(const row of rows){const d=JSON.parse(row.data),check=await saleReadiness(e,d);sales.push({kind:row.kind,id:row.id,title:d.title||'(Không tên)',...check})}}catch{sales=[]}
  Object.assign(out,{checks,seo:await seoHealth(r,e),sales,elapsedMs:Date.now()-start,backup:'Backup JSON chỉ nhập nội dung thiếu, không ghi đè ID/đơn hàng và không gồm file R2. Cần sao lưu D1 và R2 thật trước khi deploy. Kiểm tra tối đa 15 ebook/sách cổ đã xuất bản mới nhất; webhook cần cấu hình trong payOS.'});
 }
 return Response.json(out,{status:ok?200:503,headers:{'Cache-Control':'no-store'}});
}
