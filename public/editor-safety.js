import {api,esc,url} from './common.js';
const groups={posts:['affMode','affId'],products:['kidAge','kidGenre']};
const boolFields=new Set(['read','banner','used','featured','enabled','premium','affEnabled']);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function snapshot(form,kind){
 const out={};for(const key of groups[kind]||[])out[key]=[];
 for(const el of form.elements){const name=el.name;if(!name||el.type==='file'||el.type==='button'||el.type==='submit')continue;
  if((groups[kind]||[]).includes(name)){if(el.checked)out[name].push(String(el.value));}
  else if(el.type==='checkbox')out[name]=!!el.checked;else if(el.type!=='radio'||el.checked)out[name]=el.value;
 }
 for(const key of groups[kind]||[])out[key].sort();return out;
}
export function applySnapshot(form,kind,raw){
 for(const el of form.elements){const key=el.name;if(!key||!Object.hasOwn(raw,key)||el.type==='file')continue;
  if((groups[kind]||[]).includes(key))el.checked=Array.isArray(raw[key])&&raw[key].map(String).includes(el.value);
  else if(el.type==='checkbox')el.checked=raw[key]===true;
  else if(el.type==='radio')el.checked=String(raw[key])===el.value;
  else el.value=String(raw[key]??'');
 }
}
export function buildPatch(kind,base,current,creating=false){
 const patch={},modified=name=>Object.hasOwn(current,name)&&(creating||!eq(base[name],current[name]));
 for(const [key,value] of Object.entries(current)){
  if(!modified(key)||['affEnabled','affMode','affPos','affId','kidAge','kidGenre'].includes(key))continue;
  if(key==='questions'||key==='results'){try{patch[key]=JSON.parse(value)}catch{throw Error(key==='questions'?'JSON câu hỏi chưa hợp lệ':'JSON kết quả chưa hợp lệ')}}
  else if(key==='bookIds')patch[key]=String(value).split(',').map(x=>x.trim()).filter(Boolean);
  else if(key==='price'||key==='order'){if(value==='')patch[key]='';else{const n=Number(value);if(!Number.isFinite(n))throw Error('Giá / thứ tự không hợp lệ');patch[key]=n}}
  else patch[key]=boolFields.has(key)?!!value:value;
 }
 if(kind==='posts'){
  const nested={};for(const [name,key] of Object.entries({affEnabled:'enabled',affMode:'modes',affPos:'pos',affId:'ids'}))if(modified(name))nested[key]=name==='affMode'?current[name].map(Number):current[name];
  if(Object.keys(nested).length)patch.affiliate=nested;
 }
 if(kind==='products'){
  const nested={};if(modified('kidAge')){patch.kidAges=current.kidAge;nested.ages=current.kidAge}
  if(modified('kidGenre')){patch.kidGenres=current.kidGenre;nested.genres=current.kidGenre}
  if(modified('featured'))nested.featured=current.featured;
  if(modified('order'))nested.order=Number(current.order)||0;
  if(Object.keys(nested).length)patch.kids=nested;
  if(modified('category')){patch.categorySlug='';patch.subcategory=''}
 }
 return patch;
}
function deepMerge(a,b){const n={...a};for(const [k,v] of Object.entries(b))n[k]=v&&typeof v==='object'&&!Array.isArray(v)&&a?.[k]&&typeof a[k]==='object'&&!Array.isArray(a[k])?deepMerge(a[k],v):v;return n}
export function previewContent(kind,data,heading='Xem trước · chưa xuất bản'){
 const d=document.createElement('dialog');d.className='admin-preview';
 const im=data.image&&url(data.image),reading=['ebooks','classics','resources'].includes(kind),price=data.price!==''&&data.price!=null?Number(data.price).toLocaleString('vi-VN')+' đ':'';
 const display=(text)=>String(text??'').split(/\n+/).filter(Boolean).map(p=>`<p>${esc(p)}</p>`).join('');
 d.innerHTML=`<div class="preview-top"><strong>${esc(heading)}</strong><button type="button" class="secondary" data-close>Đóng</button></div><div class="preview-layout ${reading||['books','products'].includes(kind)?'with-cover':''}">${im?`<img src="${im}" alt="Ảnh xem trước" loading="lazy">`:''}<article><small>${esc(data.category||kind)}</small><h2>${esc(data.title||'(Chưa đặt tên)')}</h2>${data.author?`<p>${esc(data.author)}</p>`:''}${data.description?`<p class="preview-description">${esc(data.description)}</p>`:''}${price?`<p class="preview-price">${esc(price)}</p>`:''}${display(data.content)}${data.source?`<p><strong>Nguồn:</strong> ${esc(data.source)}</p>`:''}${reading?`<p>PDF đầy đủ: ${data.fullKey?'Có liên kết R2 (cần kiểm tra khi lưu)':'Chưa liên kết'}</p>`:''}${kind==='tests'?`<p>Số câu hỏi: ${Array.isArray(data.questions)?data.questions.length:0}</p>${(Array.isArray(data.questions)?data.questions:[]).slice(0,10).map(q=>`<div><strong>${esc(q.text)}</strong><ul>${(q.options||[]).map(o=>`<li>${esc(o.label)}</li>`).join('')}</ul></div>`).join('')}`:''}<p class="note">Bản xem trước không thực hiện thanh toán, không đổi nội dung công khai.</p></article></div>`;
 document.body.append(d);d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
}
export function connectEditor({form,kind,record,id,draft,status,validate,beforeSave,onSaved}){
 const creating=!record._version&&record._version!==0,baseVersion=creating?null:record._version;
 const path='admin/content/drafts/'+kind+'/'+id;
 const base=snapshot(form,kind);
 if(draft)applySnapshot(form,kind,draft.form);
 let last=JSON.stringify(draft?.form??base),draftVersion=draft?.version??null,timer,chain=Promise.resolve(),closed=false,saving=false,uploading=false,failed=false;
 const say=(text,state='')=>{status.textContent=text;status.dataset.state=state};
 if(draft)say('Đã mở bản nháp tự động; nội dung công khai chưa đổi.','ok');else say('Bản nháp tự động sẽ lưu sau khi bạn chỉnh sửa.');
 async function flush(){
  clearTimeout(timer);
  if(closed)return true;
  const run=async()=>{if(closed)return true;const raw=snapshot(form,kind),serialized=JSON.stringify(raw);
   if(serialized===last){failed=false;return true;}
   say('Đang lưu bản nháp…');
   try{const result=await api(path,{baseVersion,expectedDraftVersion:draftVersion,form:raw});draftVersion=result.version;last=serialized;failed=false;say('Đã lưu bản nháp lúc '+new Date(result.updated).toLocaleTimeString('vi-VN')+' · chưa đổi nội dung đã đăng.','ok');return true}
   catch(e){failed=true;say(e.message+' · Chưa lưu nháp. Hãy giữ trang hoặc sao chép nội dung.','error');return false}
  };
  chain=chain.then(run,run);return chain;
 }
 const schedule=()=>{if(closed||saving)return;say('Có chỉnh sửa chưa lưu nháp…');clearTimeout(timer);timer=setTimeout(()=>void flush(),900)};
 const before=e=>{if(!closed&&(JSON.stringify(snapshot(form,kind))!==last||saving||uploading)){e.preventDefault();e.returnValue=''}};
 const visibility=()=>{if(document.hidden&&!closed&&!saving)void flush()};
 form.addEventListener('input',schedule);form.addEventListener('change',schedule);window.addEventListener('beforeunload',before);document.addEventListener('visibilitychange',visibility);
 function dispose(){closed=true;clearTimeout(timer);form.removeEventListener('input',schedule);form.removeEventListener('change',schedule);window.removeEventListener('beforeunload',before);document.removeEventListener('visibilitychange',visibility)}
 form.querySelector('[data-preview]').onclick=()=>{try{previewContent(kind,deepMerge(record,buildPatch(kind,base,snapshot(form,kind),creating)))}catch(e){say(e.message,'error')}};
 form.onsubmit=async event=>{
  event.preventDefault();if(saving||uploading){say('Đang lưu hoặc tải file, vui lòng đợi.');return}saving=true;clearTimeout(timer);
  const controls=Array.from(form.elements).map(el=>[el,el.disabled]);for(const [el] of controls)el.disabled=true;
  try{
   if(!await flush())throw Error('Không lưu được bản nháp. Tải lại/giải quyết xung đột trước khi lưu chính thức.');
   const patch=buildPatch(kind,base,snapshot(form,kind),creating),next=deepMerge(record,patch);
   if(!String(next.title||'').trim())throw Error('Thiếu tiêu đề');
   if(beforeSave)await beforeSave({patch,next});
   if(kind==='tests'&&(creating||Object.hasOwn(patch,'questions')||Object.hasOwn(patch,'results')))validate(next);
   if(['books','products'].includes(kind))for(const key of ['link','shopee','tiktok'])if(Object.hasOwn(patch,key)&&patch[key]&&!/^https:\/\//i.test(patch[key]))throw Error('Link mua hàng phải bắt đầu bằng https://');
   if(record.fullKey&&Object.hasOwn(patch,'fullKey')&&patch.fullKey!==record.fullKey&&!confirm('Thay liên kết PDF đầy đủ? File cũ và đơn hàng đã mua vẫn được giữ.'))return;
   if(next.status==='published'&&record.status!=='published'&&!confirm('Xuất bản nội dung này?'))return;
   if(!creating&&!Object.keys(patch).length){say('Không có trường nào thay đổi.','ok');return}
   const path=creating?'records/'+kind:'records/'+kind+'/'+id;
   await api(path,{...(creating?{id}:{}),patch,expectedVersion:baseVersion,draftVersion},creating?'POST':'PATCH');
   say('Đã lưu an toàn.','ok');dispose();await onSaved();
  }catch(e){say(e.message+' · Nội dung công khai không bị ghi đè bởi lỗi lưu.','error')}
  finally{saving=false;for(const [el,wasDisabled] of controls)el.disabled=wasDisabled}
 };
 return {id,kind,flush,dispose,schedule,startUpload(){if(saving||uploading||closed)return false;uploading=true;return true},endUpload(){uploading=false},async leave(){if(closed)return true;if(saving||uploading){say('Đang lưu hoặc tải file, vui lòng đợi.');return false}const ok=await flush();if(!ok&&!confirm('Bản nháp chưa lưu được. Rời trang vẫn giữ nội dung đã lưu trên máy chủ, nhưng có thể mất chỉnh sửa vừa nhập. Bạn có muốn rời?'))return false;dispose();return true}};
}
