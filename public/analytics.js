// Mi on Mind: opt-in public-page measurement only. Never attach to Admin/account/checkout/health.
export const safePage=href=>{try{const u=new URL(href);return u.origin+u.pathname}catch{return ''}};
export const safeReferrer=(referrer,origin)=>{try{const u=new URL(referrer);return u.origin===origin?safePage(u.href):u.origin+'/'}catch{return ''}};
export const isMeasurementPage=pathname=>pathname==='/'||pathname==='/collections.html'||pathname==='/sach-cu-cua-my.html'||pathname==='/thu-vien-sach'||pathname.startsWith('/thu-vien-sach/')||/^\/(bai-viet|ebook|sach-co|sach|san-pham|tai-lieu)\/[\w\/-]+$/.test(pathname);
const key='mi_analytics_consent_v1';
function init(){
 const id=document.querySelector('script[data-mi-ga]')?.dataset.miGa;
 if(!/^G-[A-Z0-9]{4,20}$/.test(id||'')||!isMeasurementPage(location.pathname))return;
 let choice='';try{choice=localStorage.getItem(key)||''}catch{}
 let loaded=false,notice;
 const setChoice=value=>{choice=value;try{localStorage.setItem(key,value)}catch{}};
 function start(){
  if(loaded||choice!=='granted')return;loaded=true;
  window['ga-disable-'+id]=false;window.dataLayer=window.dataLayer||[];
  const gtag=function(){window.dataLayer.push(arguments)};window.gtag=gtag;
  gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('js',new Date());
  const page_location=safePage(location.href),page_referrer=safeReferrer(document.referrer,location.origin);
  gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location,page_referrer});
  gtag('event','page_view',{page_location,page_referrer,page_title:document.title});
  const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);script.referrerPolicy='origin';document.head.append(script);
 }
 function stop(){
  window['ga-disable-'+id]=true;
  if(loaded&&typeof window.gtag==='function')window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  // Best effort for first-party GA cookies already present. Refusal never loads the tag.
  const domains=['',location.hostname,'.'+location.hostname];const parts=location.hostname.split('.');
  for(let i=1;i<parts.length-1;i++)domains.push('.'+parts.slice(i).join('.'));
  try{document.cookie.split(';').map(x=>x.split('=')[0].trim()).filter(x=>/^_ga(?:_|$)/.test(x)).forEach(name=>{for(const domain of domains){document.cookie=name+'=; Max-Age=0; path=/; SameSite=Lax'+(domain?'; domain='+domain:'')}})}catch{}
 }
 function show(){
  notice?.remove();notice=document.createElement('section');notice.className='mi-analytics-notice';notice.setAttribute('role','region');notice.setAttribute('aria-label','Quyền riêng tư phân tích truy cập');
  notice.innerHTML='<div><strong>Phân tích lượt truy cập</strong><p>Mi sử dụng Google Analytics để hiểu lượt đọc các trang công khai. Bạn có thể đồng ý hoặc từ chối; lựa chọn này không ảnh hưởng việc mua sách hay đăng nhập.</p></div><div class="mi-analytics-actions"><button type="button" data-no>Từ chối</button><button type="button" data-yes>Đồng ý</button></div>';
  document.body.append(notice);notice.querySelector('[data-no]').onclick=()=>{const wasLoaded=loaded;setChoice('denied');stop();notice.remove();if(wasLoaded)location.reload()};notice.querySelector('[data-yes]').onclick=()=>{setChoice('granted');notice.remove();start()};
 }
 const footer=document.querySelector('footer');const settings=document.createElement('button');settings.className='mi-analytics-settings';settings.type='button';settings.textContent='Cài đặt phân tích truy cập';settings.onclick=show;
 (footer||document.body).append(settings);
 if(choice==='granted')start();else if(choice!=='denied')show();
}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()}
