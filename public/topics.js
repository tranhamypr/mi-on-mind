// One taxonomy for Admin, homepage, article lists and SEO. The stored category stays a label for compatibility.
export const TOPICS=Object.freeze([
 {slug:'lam-me-hanh-phuc',label:'Làm mẹ hạnh phúc',icon:'♡',image:'mother',description:'Những sẻ chia về hành trình làm mẹ, yêu thương con và không quên chăm sóc chính mình.',aliases:['Làm mẹ','Mẹ hạnh phúc']},
 {slug:'phat-trien-ban-than',label:'Phát triển bản thân',icon:'↗',image:'forest',description:'Những góc nhìn về thói quen, học hỏi và từng bước phát triển bản thân.',aliases:['Phát triển cá nhân']},
 {slug:'sach-va-van-hoc',label:'Sách & văn học',icon:'▤',image:'reading',description:'Ghi chép đọc sách, cảm nhận văn học và những trang sách đáng chiêm nghiệm.',aliases:['Sách và văn học','Sách văn học','Sách']},
 {slug:'nuoi-day-con',label:'Nuôi dạy con',icon:'✿',image:'mother',description:'Đồng hành cùng con qua những câu chuyện nuôi dạy và trưởng thành mỗi ngày.',aliases:['Nuôi dạy trẻ']},
 {slug:'chua-lanh-va-ifs',label:'Chữa lành & IFS',icon:'◎',image:'balance',description:'Khám phá đời sống nội tâm, cảm xúc và những góc nhìn về IFS.',aliases:['Chữa lành và IFS','Chữa lành','Tâm lý & Chữa lành','Tâm lý và chữa lành','IFS']},
 {slug:'hon-nhan',label:'Hôn nhân',icon:'♡',image:'flowers',description:'Những suy ngẫm về tình yêu, hôn nhân và sự đồng hành trong gia đình.',aliases:[]},
 {slug:'dao-phat',label:'Đạo Phật',icon:'❀',image:'lotus',description:'Góc đọc và suy ngẫm về triết lý Phật giáo trong đời sống.',aliases:['Phật giáo']},
 {slug:'chu-nghia-khac-ky',label:'Chủ nghĩa Khắc kỷ',icon:'◇',image:'stoic',description:'Khám phá những tư tưởng Khắc kỷ và cách chiêm nghiệm trong cuộc sống.',aliases:['Khắc kỷ','Stoic','Stoicism']},
 {slug:'triet-hoc',label:'Triết học',icon:'✧',image:'reading',description:'Đọc, đặt câu hỏi và suy ngẫm về những tư tưởng triết học.',aliases:[]},
 {slug:'song-khoe',label:'Sống khỏe',icon:'✚',image:'balance',description:'Những chia sẻ về lối sống, chăm sóc bản thân và xây dựng thói quen lành mạnh.',aliases:['Sức khỏe']},
 {slug:'xinh-dep-moi-ngay',label:'Xinh Đẹp Mỗi Ngày',icon:'✿',image:'flowers',description:'Cảm hứng chăm sóc bản thân và làm đẹp trong đời sống thường ngày.',aliases:['Làm đẹp','Xinh đẹp']}
]);
export const TOPIC_BASE='/bai-viet/chu-de';
export const normalizeTopic=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/&/g,' va ').replace(/[^a-z0-9]+/g,' ').trim();
export function findTopic(value){const key=normalizeTopic(value);return key?TOPICS.find(t=>[t.slug,t.label,...t.aliases].some(x=>normalizeTopic(x)===key)):undefined}
export const topicPath=slug=>TOPIC_BASE+(slug?'/'+slug:'');
export const topicLabel=value=>findTopic(value)?.label||String(value??'').trim()||'Chưa phân loại';
export const topicMatches=(value,slug)=>slug==='all'||!slug?true:slug==='unclassified'?!findTopic(value):findTopic(value)?.slug===slug;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Preserve exact legacy values, including pre-V5.1 unsaved drafts, until the editor explicitly selects another category.
export function postCategoryOptions(value='',draftValue=''){
 const current=String(value??''),values=[...new Set([current,String(draftValue??'')])].filter(x=>x&&!TOPICS.some(t=>t.label===x));
 return [{value:'',label:'— Chọn danh mục —'},...TOPICS.map(t=>({value:t.label,label:t.label})),...values.map(v=>({value:v,label:'Danh mục cũ: '+v}))];
}
export function postCategorySelect(value='',draftValue=''){
 return '<label for="post-category">Danh mục bài viết</label><select name="category" id="post-category">'+postCategoryOptions(value,draftValue).map(x=>`<option value="${esc(x.value)}" ${x.value===String(value??'')?'selected':''}>${esc(x.label)}</option>`).join('')+'</select>';
}
export function topicTiles(){return TOPICS.map((t,i)=>`<a href="${topicPath(t.slug)}"><span class="topic-icon" aria-hidden="true">${t.icon}</span><small>${String(i+1).padStart(2,'0')} / KHÁM PHÁ</small>${esc(t.label)}</a>`).join('')}
