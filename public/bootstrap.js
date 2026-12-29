(async()=>{
 const path=location.pathname,params=new URLSearchParams(location.search);
 const map={'/shop':'shop','/select':'select','/studio':'studio','/library':'library','/bai-viet':'articles','/kitchen':'kitchen','/face':'face','/payment-return':'orders'};
 if(path==='/payment-return'){window.MOC_RETURN_CODE=params.get('orderCode');history.replaceState(null,'','/#orders')}
 window.MOC_PAGE=()=>{
  if(location.hash)return location.hash.slice(1)||'home';
  const p=location.pathname;
  if(/^\/bai\/[\w-]+$/.test(p))return 'bai-'+p.split('/')[2];
  if(/^\/san-pham\/[\w-]+$/.test(p))return 'product-'+p.split('/')[2];
  if(/^\/moc-select\/[\w-]+$/.test(p))return 'aff-product-'+p.split('/')[2];
  return map[p]||'home';
 };
 // A hash navigation from a real detail URL must not leave the old detail path in the address bar.
 window.addEventListener('hashchange',()=>{if(location.hash&&location.pathname!=='/')history.replaceState(null,'','/'+location.hash)});
 if(location.hash==='#admin'){location.replace('/admin.html');return}
 window.MOC_CATALOG={content:[],products:[],affiliate:[],settings:{},categories:[],paymentReady:false};
 try{const r=await fetch('/api/public/catalog',{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('API');window.MOC_CATALOG=await r.json()}catch{window.MOC_CATALOG.error=true}
 window.MOC_SHOP=window.MOC_CATALOG.products.map(x=>({...x,isNew:true}));
 for(const src of ['rich.js','cart.js','app.js','theme14.js','v141.js','content142.js','v142.js','master-public.js']){
  await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/'+src+'?v=3.9';s.onload=resolve;s.onerror=reject;document.head.append(s)});
 }
})().catch(()=>{document.getElementById('app').textContent='Không tải được Mộc Dưỡng. Vui lòng tải lại trang.'})
