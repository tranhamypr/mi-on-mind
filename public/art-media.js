// Shared by the public gallery and Studio. Return raw URLs; escape only at HTML output.
const knownMiHost='mi-on-mind.tranhamypr.workers.dev';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function normalizeArtImage(raw,origin){
 if(typeof raw!=='string')return '';
 let value=raw.trim();
 if(!value||/^(null|undefined|none|about:blank)$/i.test(value)||/^(blob:|data:|file:|javascript:)/i.test(value)||/^[a-z]:\\/i.test(value))return '';
 if(uuid.test(value))value='/media/'+value;
 if(/^media\//i.test(value))value='/'+value;
 try{
  const u=new URL(value,origin),base=new URL(origin);
  if(u.username||u.password||!(u.protocol==='https:'||u.origin===base.origin))return '';
  // Local public media survives a domain change. Never rewrite another site's media.
  if((u.origin===base.origin||u.hostname===knownMiHost)&&/^\/media\/[\w-]+(?:\.(?:png|jpe?g|webp|pdf))?$/i.test(u.pathname)){
   return '/media/'+u.pathname.slice(7).replace(/\.(png|jpe?g|webp|pdf)$/i,'')+u.search;
  }
  // A Google Drive sharing page is HTML, not an image. Public permissions are still required.
  if(u.hostname==='drive.google.com'){
   const id=u.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1]||u.searchParams.get('id');
   if(id&&/^[\w-]+$/.test(id)&&!u.pathname.startsWith('/thumbnail'))return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1600';
  }
  return u.href;
 }catch{return ''}
}
export function artImageCandidates(record,origin){
 return [...new Set([record?.image,record?.imageUrl,record?.cover,record?.coverUrl,record?.thumbnail,record?.thumbnailUrl,record?.image_url,record?.cover_image].map(x=>normalizeArtImage(x,origin)).filter(Boolean))];
}
// Studio uses the existing D1 upload limit. Preserve small files and compress larger photos locally.
export async function prepareCoverFile(file,maxBytes=900000){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Chọn ảnh JPG, PNG hoặc WebP.');
 if(!file.size)throw Error('Tệp ảnh trống.');
 if(file.size<=maxBytes)return file;
 let bitmap;
 try{bitmap=await createImageBitmap(file)}catch{throw Error('Không đọc được ảnh. Hãy xuất lại ảnh JPG, PNG hoặc WebP.')}
 try{
  const canvas=document.createElement('canvas');
  let scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  for(let round=0;round<7;round++){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.88,.76,.64]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(blob&&blob.type==='image/webp'&&blob.size<=maxBytes)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'});
   }
   scale*=.75;
  }
  throw Error('Ảnh quá lớn, chưa thể nén dưới 900 KB.');
 }finally{bitmap.close()}
}
export function verifyCoverImage(src,timeout=12000){
 return new Promise((resolve,reject)=>{
  if(!src){reject(Error('URL ảnh không hợp lệ.'));return;}
  const img=new Image(),timer=setTimeout(()=>done(false),timeout);
  function done(ok){clearTimeout(timer);img.onload=img.onerror=null;ok?resolve(src):reject(Error('Không mở được ảnh từ URL này. Hãy tải lại ảnh hoặc dùng liên kết ảnh công khai.'))}
  img.onload=()=>done(img.naturalWidth>0);img.onerror=()=>done(false);img.src=src;
 });
}
