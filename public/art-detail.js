import {artIcon} from './art-ui.js?v=512';
function setupArtImage(img){
 if(img.classList.contains('art-icon')||img.classList.contains('art-placeholder-icon'))return;
 let alternatives=[];
 try{alternatives=JSON.parse(img.dataset.artImages||'[]')}catch{}
 const tried=new Set([img.getAttribute('src')]);
 const zoom=img.closest('[data-art-zoom]');
 function recover(){
  const next=alternatives.find(x=>x&&!tried.has(x));
  if(next){tried.add(next);img.src=next;return}
  const placeholder=document.createElement('div'),name=artIcon(img.dataset.artCategory);
  placeholder.className='art-no-image art-tone-'+name;
  const icon=document.createElement('img');icon.className='art-placeholder-icon';icon.src='/art-icons/'+name+'.svg';icon.alt='';icon.width=72;icon.height=72;
  const label=document.createElement('span');label.textContent='Chưa có ảnh tác phẩm';placeholder.append(icon,label);
  const frame=img.closest('.art-frame');
  if(frame){frame.replaceWith(placeholder);document.querySelector('[data-art-zoom-button]')?.remove();}
  else img.replaceWith(placeholder);
 }
 img.addEventListener('load',()=>{if(zoom)zoom.href=img.currentSrc||img.src;});
 img.addEventListener('error',()=>{if(img.complete&&!img.naturalWidth)recover()});
 // Lazy images that have not begun loading must remain in place.
 if(img.complete&&!img.naturalWidth&&img.getAttribute('src'))recover();
}
document.querySelectorAll('.art-cover > img,.art-frame img,.art-related .art-card > img').forEach(setupArtImage);
const root=document.querySelector('[data-art-id]');
if(root){
 const notice=root.querySelector('[data-art-notice]'),fav=root.querySelector('[data-art-favorite]'),key='mi-art-favorite:'+root.dataset.artId;
 function sync(){try{const on=localStorage.getItem(key)==='1';fav.setAttribute('aria-pressed',String(on));fav.textContent=on?'♥ Đã yêu thích':'♡ Yêu thích'}catch{}}
 sync();fav?.addEventListener('click',()=>{try{localStorage.getItem(key)==='1'?localStorage.removeItem(key):localStorage.setItem(key,'1');sync()}catch{notice.textContent='Không lưu được trên thiết bị này.'}});
 root.querySelector('[data-art-share]')?.addEventListener('click',async()=>{try{if(navigator.share)await navigator.share({title:document.title,url:location.href});else{await navigator.clipboard.writeText(location.href);notice.textContent='Đã sao chép liên kết.'}}catch(e){if(e.name!=='AbortError')notice.textContent='Hãy sao chép địa chỉ trang để chia sẻ.'}});
 const link=root.querySelector('[data-art-zoom]');
 function zoom(e){const picture=link?.querySelector('img');if(!picture||!picture.naturalWidth||!HTMLDialogElement.prototype.showModal)return;e.preventDefault();const d=document.createElement('dialog');d.className='art-zoom-dialog';const b=document.createElement('button');b.textContent='Đóng ×';b.onclick=()=>d.close();const img=picture.cloneNode();d.append(b,img);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal()}
 link?.addEventListener('click',zoom);root.querySelector('[data-art-zoom-button]')?.addEventListener('click',zoom);
}
