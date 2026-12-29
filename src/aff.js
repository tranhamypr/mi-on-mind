import {LIB,KIDS,SHOP,FOLDERS,AGES,GENRES,folderOf,pick,normalizeCatalog} from '../public/catalog.js';
import {readRecord,writeRecord} from './records.js';
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function aff(r,e,p){
 if(!e.AFF_TOKEN||r.headers.get('Authorization')!=='Bearer '+e.AFF_TOKEN)return response({error:'Unauthorized'},401);
 if(p==='/api/aff/categories'&&r.method==='GET'){
  return response([...Object.entries(FOLDERS).map(([key,label])=>({value:LIB+'/'+key,label})),{value:SHOP,label:'Những món đồ Mi dùng'}]);
 }
 if(p==='/api/aff/products'&&r.method==='POST'){try{
  const b=await r.json(),id=String(b.id??'');
  if(!/^[\w-]{1,96}$/.test(id)||typeof b.hidden!=='boolean')return response({error:'Mã sản phẩm hoặc trạng thái không hợp lệ'},400);
  const key='aff-'+id, old=await readRecord(e.DB,'products',key);
  const previous=old?JSON.parse(old.data):{};if(previous.status==='trash')return response({error:'Sản phẩm đang ở thùng rác Mi. Khôi phục trong Admin trước khi đồng bộ.'},409);
  if(b.hidden){
   if(old)await writeRecord(e.DB,'products',key,old,{...previous,used:false,status:'draft'});
   return response({ok:true,hidden:true});
  }
  const {id:_,hidden:__,used:___,kids,category,subcategory,...rest}=b;for(const field of ['_version','_updated','_trashedAt','_previousStatus','status','kind','__proto__','constructor','prototype'])delete rest[field];
  const cat=String(category??previous.category??'');
  const chosenSub=String(subcategory??(category===undefined?previous.subcategory??'':''));
  const slug=folderOf(chosenSub)||folderOf(cat.split('/')[1])||folderOf(cat);
  if((cat===LIB||cat.startsWith(LIB+'/'))&&!slug)return response({error:'Chọn trang con Thư viện sách hợp lệ'},400);
  const raw={...previous,...rest,category:cat,subcategory:chosenSub,categorySlug:'',kids:kids??null,kidAges:b.kidAges??[],kidGenres:b.kidGenres??[],featured:b.featured??false,order:b.order??0};
  const normalized=normalizeCatalog(raw);
  if(normalized.categorySlug===KIDS&&!normalized.kidAges.length)return response({error:'Sách cho trẻ em cần ít nhất một độ tuổi hợp lệ'},400);
  if(!String(normalized.title||'').trim())return response({error:'Thiếu tên sản phẩm'},400);
  // Keep labels in category for the existing admin, and store canonical slugs for routing.
  const data={...normalized,subcategory:normalized.categorySlug||'',kids:normalized.categorySlug===KIDS?{ages:normalized.kidAges,genres:normalized.kidGenres,featured:normalized.featured,order:normalized.order}:null,used:normalized.catalogType==='product',status:'published'};
  await writeRecord(e.DB,'products',key,old,data);
  return response({ok:true,id:key,catalogType:data.catalogType,subcategory:data.subcategory});
 }catch(err){return response({error:err.status?err.message:'Không đồng bộ được; dữ liệu cũ được giữ nguyên.'},err.status||500)}
 }
 return response({error:'Not found'},404);
}
