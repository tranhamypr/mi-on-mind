import {ART_TOPICS} from './art-topics.js';
import {artTile} from './art-ui.js?v=512';
import {api} from './common.js';
let cats=ART_TOPICS;
function render(){
 const a=document.querySelector('#posts'),old=document.querySelector('#mi-art');
 if(location.hash.startsWith('#/')&&location.hash!=='#/home'){old?.remove();return}
 if(!a||old)return;
 const s=document.createElement('section');s.id='mi-art';s.className='mi-art mi-art-home';
 s.innerHTML=`<div class="art-home-heading"><div><h2>Một góc <em>nghệ thuật</em></h2><p>Lắng nghe vẻ đẹp. Chiêm ngưỡng thời gian.</p></div><a class="art-discover" href="/nghe-thuat">Khám phá nghệ thuật <span aria-hidden="true">→</span></a></div><div class="art-grid">${cats.map(artTile).join('')}</div>`;
 a.after(s);
}
render();
api('public').then(d=>{
 const extra=(d.artcategories||[]).filter(x=>/^[a-z0-9-]{1,100}$/.test(x.category)&&!ART_TOPICS.some(t=>t[0]===x.category));
 if(!extra.length)return;
 cats=[...ART_TOPICS,...extra.map(x=>[x.category,x.title,'✦'])];
 const grid=document.querySelector('#mi-art .art-grid');if(grid)grid.innerHTML=cats.map(artTile).join('');else render();
}).catch(()=>{});
window.addEventListener('hashchange',render);
new MutationObserver(render).observe(document.querySelector('main')||document.body,{childList:true,subtree:true});
