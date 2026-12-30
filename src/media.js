// The public media table is separate from private ebook R2; never expose R2 objects here.
const allowed=new Set(['image/png','image/jpeg','image/webp','application/pdf']);
const noStore={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(value,status)=>Response.json(value,{status,headers:noStore});
export function mediaBytes(body){
 if(body instanceof ArrayBuffer)return new Uint8Array(body);
 if(ArrayBuffer.isView(body))return new Uint8Array(body.buffer,body.byteOffset,body.byteLength);
 if(Array.isArray(body))return Uint8Array.from(body);
 if(body&&Array.isArray(body.data))return Uint8Array.from(body.data);
 return null;
}
export function mediaMime(bytes){
 if(!bytes||bytes.length<8)return '';
 if([137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x))return 'image/png';
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.length>=12&&String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP')return 'image/webp';
 if(String.fromCharCode(...bytes.subarray(0,5))==='%PDF-')return 'application/pdf';
 return '';
}
export async function publicMedia(r,e){
 if(!['GET','HEAD'].includes(r.method))return new Response('Method not allowed',{status:405,headers:{...noStore,Allow:'GET, HEAD'}});
 const id=new URL(r.url).pathname.slice(7).replace(/\.(png|jpe?g|webp|pdf)$/i,'');
 if(!/^[\w-]{1,100}$/.test(id))return new Response('Not found',{status:404,headers:noStore});
 try{
  const row=await e.DB.prepare('SELECT mime,body FROM media WHERE id=?').bind(id).first();
  if(!row)return new Response('Not found',{status:404,headers:noStore});
  const bytes=mediaBytes(row.body),mime=mediaMime(bytes);
  if(!mime)return new Response('Invalid media',{status:422,headers:noStore});
  const headers={'Content-Type':mime,'Content-Length':String(bytes.byteLength),'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400','Content-Disposition':mime==='application/pdf'?'attachment':'inline'};
  return new Response(r.method==='HEAD'?null:bytes,{headers});
 }catch(err){console.error('media read',err.message);return new Response('Media unavailable',{status:503,headers:noStore})}
}
export async function uploadMedia(r,e){
 const file=(await r.formData()).get('file');
 if(!file||typeof file.arrayBuffer!=='function'||!file.size||file.size>900000||!allowed.has(file.type))return json({error:'Chỉ JPG/PNG/WebP/PDF tối đa 900 KB'},400);
 const buffer=await file.arrayBuffer(),bytes=new Uint8Array(buffer),mime=mediaMime(bytes);
 if(mime!==file.type)return json({error:'Nội dung tệp không đúng định dạng ảnh/PDF. Hãy xuất lại tệp.'},422);
 const id=crypto.randomUUID();
 // D1 BLOB bindings accept ArrayBuffer; copy exactly the original bytes.
 await e.DB.prepare('INSERT INTO media (id,mime,body) VALUES (?,?,?)').bind(id,mime,buffer).run();
 return json({url:'/media/'+id,mime,size:bytes.byteLength},201);
}
