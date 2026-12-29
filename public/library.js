import {api} from './common.js';
document.addEventListener('click',e=>{const a=e.target.closest('[data-click]');if(a)api('event',{kind:'click',id:a.dataset.click}).catch(()=>{})});
const g=document.querySelector('#genre');if(g)g.addEventListener('change',()=>g.form.requestSubmit());
