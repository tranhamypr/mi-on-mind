import {videoLink} from '../public/video-links.js';
export const CONTENT_KINDS=['ebooks','classics','posts','books','products','tests','resources','categories','menus','sections','modules','journeys','library','planner','settings','videos','art','artcategories'];
const J=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const error=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
export const changed=r=>Number(r?.meta?.changes??r?.changes??0);
const ID=/^[\w-]{1,100}$/;
const reserved=new Set(['id','kind','_version','_updated','_trashedAt','_previousStatus','__proto__','prototype','constructor']);
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
function checkJSON(v,depth=0){if(depth>25)error('Dữ liệu quá nhiều cấp');if(Array.isArray(v)){for(const x of v)checkJSON(x,depth+1)}else if(plain(v)){for(const [k,x] of Object.entries(v)){if(['__proto__','constructor','prototype'].includes(k))error('Tên trường không hợp lệ');checkJSON(x,depth+1)}}}
export function cleanObject(x){if(!plain(x))error('Dữ liệu không hợp lệ');checkJSON(x);if(JSON.stringify(x).length>500000)error('Nội dung quá lớn');return x}
export function mergeFields(old,patch){
 const next={...old};for(const [key,value] of Object.entries(patch)){if(reserved.has(key))error('Không được sửa trường hệ thống: '+key);next[key]=plain(value)&&plain(old[key])?mergeNested(old[key],value):value}return next;
}
function mergeNested(old,p){const n={...old};for(const [k,v] of Object.entries(p)){if(['__proto__','constructor','prototype'].includes(k))error('Tên trường không hợp lệ');n[k]=plain(v)&&plain(old[k])?mergeNested(old[k],v):v}return n}
const SELECT="SELECT r.kind,r.id,r.data,r.updated,COALESCE((SELECT MAX(seq) FROM record_revisions v WHERE v.kind=r.kind AND v.id=r.id),0) AS version FROM records r";
export async function readRecord(db,k,id){return db.prepare(SELECT+" WHERE r.kind=? AND r.id=?").bind(k,id).first()}
const obj=r=>({...JSON.parse(r.data),id:r.id,_version:Number(r.version),_updated:r.updated});
export function assertVersion(row,expected){if(!row)error('Không tìm thấy nội dung',404);if(!Number.isInteger(expected)||expected!==Number(row.version))error('Nội dung đã thay đổi hoặc Admin đang dùng bản cũ. Hãy tải lại và giữ bản nháp trước khi sửa.',409)}
export async function writeRecord(db,k,id,old,next){
 const raw=JSON.stringify(cleanObject(next));
 if(old){
  if(raw===old.data)return old;
  const out=await db.prepare("UPDATE records SET data=?,updated=CURRENT_TIMESTAMP WHERE kind=? AND id=? AND data=? AND COALESCE((SELECT MAX(seq) FROM record_revisions v WHERE v.kind=? AND v.id=?),0)=?").bind(raw,k,id,old.data,k,id,Number(old.version)).run();
  if(!changed(out))error('Nội dung vừa được chỉnh ở nơi khác; tải lại trước khi lưu.',409);
 }else{
  const out=await db.prepare("INSERT INTO records(kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO NOTHING").bind(k,id,raw).run();
  if(!changed(out))error('ID đã tồn tại; không ghi đè dữ liệu hiện có.',409);
 }
 // Read after the atomic UPDATE to return the latest version; no separate history write is necessary.
 return await readRecord(db,k,id);
}
async function guardFile(e,k,previous,next){
 if(!['ebooks','classics','resources'].includes(k))return;
 if(previous?.fullKey===next.fullKey)return;
 if(previous?.fullKey&&(!next.fullKey||typeof next.fullKey!=='string'))error('Không được làm rỗng liên kết PDF đầy đủ đã lưu. Hãy ẩn ebook nếu ngừng bán.');
 if(next.fullKey){
  if(typeof next.fullKey!=='string'||next.fullKey.length>1024||next.fullKey.trim()!==next.fullKey||/[\u0000-\u001f]/.test(next.fullKey))error('Mã object R2 không hợp lệ. Nhập đúng key, không nhập URL tải.');
  if(/^https?:\/\//i.test(next.fullKey))error('Dùng mã object trong R2, không dùng URL.');
  if(!e.EBOOKS)error('Chưa có binding R2 EBOOKS. File cũ vẫn được giữ nguyên.',503);
  let head;try{head=await e.EBOOKS.head(next.fullKey)}catch{error('Không kiểm tra được R2; chưa lưu thay đổi PDF.',503)}
  if(!head)error('Không tìm thấy object PDF trên R2. File cũ vẫn được giữ nguyên.',422);
  const type=head.httpMetadata?.contentType;if(type&&type!=='application/pdf'&&type!=='application/octet-stream')error('Object R2 không phải PDF',422);
 }
}
function validateChanges(k,next,patch,isNew){
 if(k==='art'&&next.videoUrl&&!videoLink(next.videoUrl))error('Link video không hợp lệ');
 if(k==='art'&&(isNew||Object.hasOwn(patch,'category')||patch.status==='published')&&next.status==='published'&&!/^[a-z0-9-]{1,100}$/.test(next.category||''))error('Chọn danh mục nghệ thuật');
 if(k==='artcategories'&&(isNew||Object.hasOwn(patch,'category')||patch.status==='published')&&!/^[a-z0-9-]{1,100}$/.test(next.category||''))error('Nhập mã danh mục không dấu, dùng dấu gạch ngang');
 if(k==='videos'&&(isNew||Object.hasOwn(patch,'videoUrl')||patch.status==='published')&&!videoLink(next.videoUrl))error('Nhập URL YouTube hoặc TikTok đầy đủ (không dùng link rút gọn TikTok).');
 if(isNew||Object.hasOwn(patch,'title'))if(!String(next.title||'').trim())error('Thiếu tiêu đề');
 if(Object.hasOwn(patch,'status')&&!['draft','published'].includes(next.status))error('Trạng thái không hợp lệ');
 if(['ebooks','classics','resources'].includes(k)&&Object.hasOwn(patch,'price')&&next.price!==''&&next.price!==null&&(!Number.isSafeInteger(Number(next.price))||Number(next.price)<0))error('Giá phải là số nguyên VND không âm');
 if(k==='tests'&&(isNew||Object.hasOwn(patch,'questions')||Object.hasOwn(patch,'results'))){
  if(!Array.isArray(next.questions)||!next.questions.length||next.questions.some(q=>!q.text||!Array.isArray(q.options)||q.options.length<2||q.options.some(o=>!o.label||!Number.isFinite(Number(o.score)))))error('Câu hỏi hoặc đáp án không hợp lệ');
  if(!Array.isArray(next.results)||!next.results.length||next.results.some(x=>!Number.isFinite(Number(x.min))||!Number.isFinite(Number(x.max))||Number(x.min)>Number(x.max)||!x.text))error('Kết quả trắc nghiệm không hợp lệ');
 }
}
async function draftRow(db,k,id){return db.prepare('SELECT * FROM record_drafts WHERE kind=? AND id=?').bind(k,id).first()}
const publicDraft=x=>({kind:x.kind,id:x.id,baseVersion:x.base_version,version:x.version,form:JSON.parse(x.form),updated:x.updated});
async function saveDraft(r,e,k,id){
 const {baseVersion,expectedDraftVersion,form}=await r.json();cleanObject(form);
 if(baseVersion!==null&&!Number.isInteger(baseVersion))error('Phiên bản nháp không hợp lệ');
 const row=await readRecord(e.DB,k,id);
 if(row&&JSON.parse(row.data).status==='trash')error('Nội dung đang ở thùng rác',409);
 if(row?Number(row.version)!==baseVersion:baseVersion!==null)error('Nội dung đã thay đổi; bản nháp cũ không được tự ghi đè.',409);
 const version=crypto.randomUUID(),data=JSON.stringify(form),now=Date.now();
 const result=expectedDraftVersion==null?await e.DB.prepare('INSERT INTO record_drafts(kind,id,base_version,version,form,updated) VALUES (?,?,?,?,?,?) ON CONFLICT(kind,id) DO NOTHING').bind(k,id,baseVersion,version,data,now).run():await e.DB.prepare('UPDATE record_drafts SET base_version=?,version=?,form=?,updated=? WHERE kind=? AND id=? AND version=?').bind(baseVersion,version,data,now,k,id,expectedDraftVersion).run();
 if(!changed(result))error('Bản nháp đã được mở hoặc thay đổi ở tab khác.',409);
 return J({ok:true,version,updated:now});
}
async function checkDraftVersion(db,k,id,version){if(version!=null){const d=await draftRow(db,k,id);if(!d||d.version!==version)error('Bản nháp đã thay đổi ở tab khác. Tải lại trước khi lưu.',409)}}
async function removeDraft(db,k,id,version){if(typeof version==='string'&&version)await db.prepare('DELETE FROM record_drafts WHERE kind=? AND id=? AND version=?').bind(k,id,version).run()}
export async function contentAPI(r,e,p){
 try{
  if(p==='/api/admin/content/trash'&&r.method==='GET'){
   const rows=(await e.DB.prepare(SELECT+" WHERE json_extract(r.data,'$.status')='trash' ORDER BY r.updated DESC").all()).results;
   return J(rows.filter(x=>CONTENT_KINDS.includes(x.kind)).map(x=>({...obj(x),kind:x.kind})));
  }
  if(p==='/api/admin/content/drafts'&&r.method==='GET'){
   const k=new URL(r.url).searchParams.get('kind');if(k&&!CONTENT_KINDS.includes(k))error('Loại nội dung không hợp lệ');
   const stmt=k?e.DB.prepare('SELECT * FROM record_drafts WHERE kind=? ORDER BY updated DESC').bind(k):e.DB.prepare('SELECT * FROM record_drafts ORDER BY updated DESC');
   return J((await stmt.all()).results.map(x=>{const d=publicDraft(x);return {kind:d.kind,id:d.id,baseVersion:d.baseVersion,version:d.version,updated:d.updated,title:String(d.form.title||'(Chưa đặt tên)')}}));
  }
  const draft=p.match(/^\/api\/admin\/content\/drafts\/([a-z]+)\/([\w-]+)$/);
  if(draft&&CONTENT_KINDS.includes(draft[1])&&ID.test(draft[2])){
   const [,k,id]=draft;
   if(r.method==='GET'){const d=await draftRow(e.DB,k,id);return J(d?publicDraft(d):null)}
   if(r.method==='POST')return await saveDraft(r,e,k,id);
   if(r.method==='DELETE'){const {expectedDraftVersion}=await r.json();const result=await e.DB.prepare('DELETE FROM record_drafts WHERE kind=? AND id=? AND version=?').bind(k,id,expectedDraftVersion||'').run();if(!changed(result))error('Bản nháp đã thay đổi, tải lại trước khi bỏ.',409);return J({ok:true})}
  }
  const m=p.match(/^\/api\/records\/([a-z]+)(?:\/([\w-]+))?(?:\/(history|restore|restore-revision))?$/);
  if(!m||!CONTENT_KINDS.includes(m[1])||(m[2]&&!ID.test(m[2])))return null;
  const [,k,id,action]=m;
  if(!id&&r.method==='GET'){
   const rows=(await e.DB.prepare(SELECT+" WHERE r.kind=? AND COALESCE(json_extract(r.data,'$.status'),'')!='trash' ORDER BY r.updated DESC").bind(k).all()).results;
   return J(rows.map(obj));
  }
  if(!id&&r.method==='POST'){
   const body=await r.json(),key=body.id||crypto.randomUUID();if(!ID.test(key))error('ID không hợp lệ');
   // Legacy new-record POST accepted only for brand new records; edits require explicit version envelope.
   const patch=cleanObject(body.patch??body);if(await readRecord(e.DB,k,key))error('ID đã tồn tại; không ghi đè.',409);
   await checkDraftVersion(e.DB,k,key,body.draftVersion);const next=mergeFields({status:'draft'},patch);validateChanges(k,next,patch,true);await guardFile(e,k,{},next);
   const row=await writeRecord(e.DB,k,key,null,next);await removeDraft(e.DB,k,key,body.draftVersion);return J({id:key,_version:Number(row.version)},201);
  }
  if(!id)return null;
  const row=await readRecord(e.DB,k,id);if(!row)error('Không tìm thấy nội dung',404);
  const before=JSON.parse(row.data),trashed=before.status==='trash';
  if(r.method==='GET'&&!action)return J(obj(row));
  if(r.method==='GET'&&action==='history'){
   const before=Number(new URL(r.url).searchParams.get('before'))||Number.MAX_SAFE_INTEGER;const revisions=(await e.DB.prepare('SELECT seq,data,saved_at FROM record_revisions WHERE kind=? AND id=? AND seq<? ORDER BY seq DESC LIMIT 50').bind(k,id,before).all()).results;
   return J(revisions.map(x=>({revision:Number(x.seq),savedAt:x.saved_at,data:JSON.parse(x.data)})));
  }
  if(!['POST','PATCH','DELETE'].includes(r.method))return null;
  const body=await r.json().catch(()=>({}));assertVersion(row,body.expectedVersion);
  let next;
  if(action==='restore'&&r.method==='POST'){
   if(!trashed)error('Nội dung chưa nằm trong thùng rác',409);
   next={...before,status:before._previousStatus==='published'?'published':'draft'};delete next._previousStatus;delete next._trashedAt;
  }else if(action==='restore-revision'&&r.method==='POST'){
   if(trashed)error('Khôi phục khỏi thùng rác trước',409);
   const rev=await e.DB.prepare('SELECT data FROM record_revisions WHERE kind=? AND id=? AND seq=?').bind(k,id,Number(body.revision)).first();
   if(!rev)error('Không tìm thấy phiên bản',404);
   next=JSON.parse(rev.data);if(next.status==='trash')error('Không thể phục hồi phiên bản nằm trong thùng rác');
   // Older revision with no PDF cannot silently disconnect an existing full file.
   if(['ebooks','classics','resources'].includes(k)&&before.fullKey&&!next.fullKey)next.fullKey=before.fullKey;
   await guardFile(e,k,before,next);
  }else if(!action&&r.method==='DELETE'){
   if(trashed)return J({ok:true,id,_version:Number(row.version)});
   next={...before,_previousStatus:before.status||'draft',_trashedAt:new Date().toISOString(),status:'trash'};
  }else if(!action&&['PATCH','POST'].includes(r.method)){
   if(trashed)error('Khôi phục khỏi thùng rác trước khi chỉnh sửa',409);
   if(!plain(body.patch))error('Cần gửi patch và phiên bản hiện tại. Tải lại Admin.',409);
   await checkDraftVersion(e.DB,k,id,body.draftVersion);const patch=cleanObject(body.patch);next=mergeFields(before,patch);validateChanges(k,next,patch,false);await guardFile(e,k,before,next);
  }else return null;
  const saved=await writeRecord(e.DB,k,id,row,next);
  if(!action&&r.method!=='DELETE')await removeDraft(e.DB,k,id,body.draftVersion);
  return J({ok:true,id,_version:Number(saved.version)});
 }catch(e){return J({error:e.status?e.message:'Không lưu được nội dung. Dữ liệu hiện tại chưa bị ghi đè.'},e.status||500)}
}
