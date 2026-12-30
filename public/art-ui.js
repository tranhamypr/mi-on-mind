import {ART_TOPICS,artPath} from './art-topics.js';
const esc=x=>String(x??'').normalize('NFC').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function artIcon(category){return ART_TOPICS.some(t=>t[0]===category)?category:'hoi-hoa'}
export function artTile([category,label]){
 const known=ART_TOPICS.some(t=>t[0]===category),icon=artIcon(category);
 return `<a class="art-tile art-tone-${icon}${known?' art-tile-photo':' art-tile-custom'}" href="${artPath(category)}"><span class="art-tile-image"><img class="art-icon" src="/art-icons/${icon}.svg" alt="" width="96" height="96" loading="lazy"></span><span class="art-tile-label"><strong>${esc(label)}</strong><span class="art-tile-arrow" aria-hidden="true">↗</span></span></a>`;
}
