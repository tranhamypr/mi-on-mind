(()=> {
 const names={website:'Website',db:'D1 Database',media:'R2 Media',admin:'Admin',google:'Google OAuth',payos:'payOS · API',webhook:'payOS · Webhook',aff:'AFF MASTER',backup:'Sao lưu',shop:'Mộc Shop',studio:'Mộc Studio & Dưỡng Nhan',bodymap:'Bản đồ cơ thể'};
 const states={ok:'Hoạt động',warning:'Cảnh báo',error:'Lỗi',untested:'Chưa xác minh'};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=x=>x?new Date(x).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa kiểm tra';
 const status=s=>Object.hasOwn(states,s)?s:'untested';
 const badge=s=>'<span class="health-badge '+status(s)+'"><i></i>'+states[status(s)]+'</span>';
 let model={services:Object.keys(names),history:[]},busy=false,latestRun=null,runMessage='',filter='all';
 function view(d){
  if(d){model=d;latestRun=null;runMessage='';filter='all'}
  // Combine latest result for each service. Partial checks do not overwrite unrelated statuses.
  const recent={};for(const h of [...(latestRun?[latestRun]:[]),...model.history])for(const c of h.checks||[])if(!recent[c.id])recent[c.id]={...c,at:h.at};
  const ids=model.services||Object.keys(names),all=ids.map(id=>recent[id]||{id,status:'untested',detail:'Chưa có kết quả kiểm tra.',action:'Bấm Kiểm tra để xác minh.'});
  const counts=Object.fromEntries(Object.keys(states).map(s=>[s,all.filter(c=>status(c.status)===s).length]));
  const visible=all.filter(c=>filter==='all'||status(c.status)===filter);
  return `<section id="moc-health"><div class="health-head"><div><small>QUẢN TRỊ HỆ THỐNG</small><h1>Website Health</h1><p>Kiểm tra hoạt động thực tế và phát hiện sự cố.</p></div><div class="actions"><button type="button" class="secondary" data-nav="settings">SEO & Analytics</button><button type="button" class="health-run" data-health-run="all" ${busy?'disabled':''}>${busy?'Đang kiểm tra…':'↻ Kiểm tra toàn bộ'}</button></div></div>
  <div class="health-cards">${Object.entries(states).map(([s,txt])=>`<button type="button" data-health-filter="${s}" class="health-card ${s}" aria-pressed="${filter===s}"><small>${txt}</small><b>${counts[s]}</b></button>`).join('')}</div>
  <div class="health-meta"><div><b>${model.history[0]||latestRun?'Kết quả gần nhất: '+esc(date(latestRun?.at||model.history[0]?.at)):'Chưa có lịch sử kiểm tra'}</b><p>Thời gian hiển thị theo Việt Nam. Chỉ đo các phép kiểm tra, không phải tốc độ tải trang hoàn chỉnh.</p></div><button type="button" data-health-filter="all" class="secondary" aria-pressed="${filter==='all'}">Tất cả (${ids.length})</button></div>
  <div id="health-feedback" class="health-feedback" role="status" aria-live="polite">${esc(runMessage)}</div>
  <div class="health-list">${visible.map(c=>`<article class="health-service"><div class="health-icon" aria-hidden="true">${({website:'◎',db:'▤',media:'▧',admin:'◇',google:'G',payos:'₫',webhook:'↔',aff:'↗',backup:'▣',shop:'▢',studio:'✧',bodymap:'✚'})[c.id]||'·'}</div><div class="health-service-info"><div class="health-title"><h3>${esc(names[c.id]||c.id)}</h3>${badge(c.status)}</div><p>${esc(c.detail)}</p>${c.action?`<p class="health-action"><b>Hướng xử lý:</b> ${esc(c.action)}</p>`:''}<small>${esc(date(c.at))}${Number.isFinite(c.ms)?' · '+c.ms+' ms (máy chủ)':''}</small></div><button type="button" class="secondary" data-health-run="${esc(c.id)}" ${busy?'disabled':''}>Kiểm tra</button></article>`).join('')||'<p class="panel">Không có dịch vụ thuộc trạng thái này.</p>'}</div>
  <section class="panel health-history"><h2>Lịch sử kiểm tra</h2><p class="muted">Tối đa 20 lần trên D1, gồm cả kiểm tra riêng lẻ. Mở từng lần để xem chi tiết.</p>${model.history.map(h=>`<details><summary><b>${esc(date(h.at))}</b><span>${h.checks.length} dịch vụ · ${esc(h.durationMs)} ms · ${h.checks.filter(c=>c.status==='error').length} lỗi</span></summary>${h.checks.map(c=>`<div class="health-log"><b>${esc(names[c.id]||c.id)}</b>${badge(c.status)}<span>${esc(c.detail)}</span></div>`).join('')}</details>`).join('')||'<p>Chưa có lần kiểm tra nào được lưu.</p>'}</section>
  <p class="muted health-foot">Không tạo đơn hàng thử, không tự sửa dữ liệu hay cấu hình. R2 chỉ ghi/xóa một tệp tạm. Google, webhook và AFF chỉ xác nhận trong phạm vi bằng chứng ghi nhận được.</p></section>`;
 }
 function redraw(){const host=document.getElementById('moc-health');if(host){const wrap=document.createElement('div');wrap.innerHTML=view();host.replaceWith(wrap.firstElementChild)}}
 document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-health-run],[data-health-filter]');if(!b||!document.getElementById('moc-health'))return;
  if(b.dataset.healthFilter){filter=filter===b.dataset.healthFilter?'all':b.dataset.healthFilter;redraw();return}
  if(busy)return;busy=true;const service=b.dataset.healthRun,started=performance.now();runMessage='Đang kiểm tra '+(service==='all'?'toàn bộ hệ thống':names[service])+'…';redraw();
  try{
   const response=await fetch('/api/admin/health',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({service}),signal:AbortSignal.timeout(45000)});
   const d=await response.json();if(!response.ok)throw Error(d.error||'Không kiểm tra được.');
   latestRun=d;runMessage='Hoàn tất '+d.checks.length+' phép kiểm tra · '+Math.round(performance.now()-started)+' ms (từ trình duyệt).';
   if(d.saved){model.history=[d,...model.history].slice(0,20);latestRun=null}else runMessage+=' Chưa lưu được lịch sử vào D1.';
  }catch(e){runMessage='Không hoàn tất kiểm tra: '+(e.name==='TimeoutError'?'Hết thời gian chờ.':e.message)+' Vui lòng thử lại.'}
  finally{busy=false;redraw()}
 });
 window.MocHealth={view};
})();
