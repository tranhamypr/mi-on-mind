// API cho AFF Master. Không xóa dữ liệu; "ẩn" chỉ đặt used=false.
export async function aff(r,e,p){
  if(!e.AFF_TOKEN||r.headers.get('Authorization')!=='Bearer '+e.AFF_TOKEN)return Response.json({error:'Unauthorized'},{status:401});
  if(p==='/api/aff/categories'){const{results}=await e.DB.prepare("SELECT data FROM records WHERE kind='categories'").all();return Response.json(results.map(x=>JSON.parse(x.data).title).filter(Boolean))}
  if(p==='/api/aff/products'&&r.method==='POST'){
    const{id,hidden,used,...d}=await r.json(),key='aff-'+id;
    const old=await e.DB.prepare("SELECT data FROM records WHERE kind='products' AND id=?").bind(key).first();
    const data={...(old?JSON.parse(old.data):{}),...d,used:!hidden&&used,status:hidden?'draft':'published'};
    await e.DB.prepare("INSERT OR REPLACE INTO records(kind,id,data) VALUES('products',?,?)").bind(key,JSON.stringify(data)).run();
    return Response.json({ok:true});
  }
  return Response.json({error:'Not found'},{status:404});
}
