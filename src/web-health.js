export const VERSION='2026.12.29-storefront';
export async function webHealth(r,e,detail=false){
 const start=Date.now(),checks={};
 const probe=async(key,fn)=>{try{checks[key]={state:await fn()?'ok':'missing'}}catch{checks[key]={state:'error'}}};
 await Promise.all([
  probe('database',async()=>!!await e.DB.prepare('SELECT 1 AS ok').first()),
  probe('schema',async()=>{const names=['records','sessions','media','metrics','reader_users','reader_sessions','reader_oauth','reader_orders','ebook_orders'];const result=await e.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();const found=new Set(result.results.map(x=>x.name));return names.every(n=>found.has(n))}),
  probe('ebookStorage',async()=>{if(!e.EBOOKS)return false;await e.EBOOKS.list({limit:1});return true}),
  probe('assets',async()=>{const response=await e.ASSETS.fetch(new Request(new URL('/index.html',r.url)));return response.ok})
 ]);
 const configured=(key,v)=>checks[key]={state:v?'configured':'missing'};
 configured('admin',typeof e.ADMIN_PASSWORD==='string'&&e.ADMIN_PASSWORD.length>=16);
 configured('google',!!(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET&&e.GOOGLE_REDIRECT_URI===new URL('/api/reader/callback',r.url).href));
 configured('payos',!!(e.PAYOS_CLIENT_ID&&e.PAYOS_API_KEY&&e.PAYOS_CHECKSUM_KEY));
 configured('affiliate',!!e.AFF_TOKEN);
 // No transactions, secret values or reader data are returned. Configuration is not a provider connectivity check.
 const ok=checks.database.state==='ok'&&checks.assets.state==='ok';
 const ready=Object.values(checks).every(x=>['ok','configured'].includes(x.state));
 const out={ok,ready,version:VERSION,db:checks.database.state==='ok',schema:checks.schema.state==='ok',media:checks.ebookStorage.state==='ok',admin:checks.admin.state==='configured',google:checks.google.state==='configured',payos:checks.payos.state==='configured',aff:checks.affiliate.state==='configured',checkedAt:new Date().toISOString()};
 if(detail)Object.assign(out,{checks,elapsedMs:Date.now()-start,backup:'Chưa xác minh bản sao lưu ngoài hệ thống; chức năng xuất JSON Admin không bao gồm ebook R2 và đơn hàng.'});
 return Response.json(out,{status:ok?200:503,headers:{'Cache-Control':'no-store'}});
}
