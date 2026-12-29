import {api} from './common.js';
const nav=document.getElementById('reader-nav'),toggle=document.getElementById('reader-menu-toggle');
const close=()=>{nav?.classList.remove('is-open');toggle?.setAttribute('aria-expanded','false')};
toggle?.addEventListener('click',()=>{const open=nav.classList.toggle('is-open');toggle.setAttribute('aria-expanded',String(open))});
nav?.addEventListener('click',e=>{if(e.target.closest('a,button')){close();nav.querySelectorAll('details').forEach(d=>d.open=false);const a=e.target.closest('a[href^="/#"]');if(a){const id=a.getAttribute('href').slice(2);setTimeout(()=>document.getElementById(id)?.scrollIntoView({block:'start'}),180)}}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
api('reader/me').then(({user})=>{if(user){const a=document.getElementById('reader-account');if(a)a.textContent='Tài khoản'}}).catch(()=>{});
