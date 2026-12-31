export const LIB='thu-vien-sach',KIDS='sach-tre-em',SHOP='mon-do-mi-dung';
export const FOLDERS=Object.freeze({'tam-ly-hoc':'Tâm lý học','hieu-ban-than':'Hiểu bản thân','phat-trien-ban-than':'Phát triển bản thân','chua-lanh-binh-an':'Chữa lành & bình an','moi-quan-he':'Mối quan hệ','nuoi-day-con':'Nuôi dạy con','cong-viec-su-nghiep':'Công việc & sự nghiệp','tai-chinh-kinh-doanh':'Tài chính & kinh doanh','triet-hoc-nhan-sinh':'Triết học & nhân sinh','van-hoc-tan-van':'Văn học & tản văn',[KIDS]:'Sách cho trẻ em'});
export const AGES=['0–2','3–4','4–5','5–6','6–8','8–10'];
export const GENRES=['Truyện tranh','Truyện thiếu nhi','Sách tương tác','Sách phát triển tư duy','Sách khoa học và khám phá','Sách kỹ năng sống','Sách tiếng Anh','Sách văn học','Sách phát triển cảm xúc','Sách học tập và rèn luyện kỹ năng'];
const fold=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const ageSlug=x=>String(x).replace(/–/g,'-');
export const pick=(arr,vals)=>arr.filter(v=>Array.isArray(vals)&&vals.some(x=>fold(x)===fold(v)));
export function folderOf(v){const a=fold(v);if(a==='sach-cho-tre-em'||a==='kids')return KIDS;return Object.keys(FOLDERS).find(k=>a===k||a===fold(FOLDERS[k]))||''}
export function normalizeCatalog(d,kind='products'){
 const kid=d.kids&&typeof d.kids==='object'?d.kids:{};
 const ages=pick(AGES,kid.ages??d.kidAges),genres=pick(GENRES,kid.genres??d.kidGenres);
 const cat=String(d.category||''), [main,sub]=cat.split('/');
 let slug=folderOf(d.subcategory)||folderOf(sub)||folderOf(d.categorySlug)||folderOf(cat);
 const explicitlyShop=fold(main)===SHOP||fold(main)==='nhung-mon-do-mi-dung';
 if(!explicitlyShop&&!slug&&(ages.length||cat==='kids'||fold(cat)==='sach-cho-tre-em'))slug=KIDS;
 const isBook=!explicitlyShop&&(kind==='books'||fold(main)===LIB||!!slug);
 if(!isBook)return {...d,catalogType:'product',categorySlug:'',category:explicitlyShop?'Những món đồ Mi dùng':cat,kidAges:[],kidGenres:[],featured:false,order:0};
 return {...d,catalogType:'book',categorySlug:slug,category:FOLDERS[slug]||cat||'Khác',kidAges:slug===KIDS?ages:[],kidGenres:slug===KIDS?genres:[],featured:!!(kid.featured??d.featured),order:Math.trunc(Number(kid.order??d.order)||0)};
}
export function libraryRows(data){
 const rows=[...(data.books||[]).map(x=>({...normalizeCatalog(x,'books'),recordKind:x.recordKind||'books'})),...(data.products||[]).map(x=>({...normalizeCatalog(x),recordKind:x.recordKind||'products'})).filter(x=>x.catalogType==='book')];
 return [...new Map(rows.map(x=>[x.id,x])).values()].sort((a,b)=>Number(!!b.featured)-Number(!!a.featured)||a.order-b.order||String(a.title).localeCompare(String(b.title),'vi'));
}
export const libraryPath=(folder='',age='')=>'/'+LIB+(folder?'/'+folder:'')+(age?'/'+ageSlug(age):'');
export const DETAIL_SEGMENTS=Object.freeze({ebooks:'ebook',classics:'sach-co',posts:'bai-viet',books:'sach',products:'san-pham',resources:'tai-lieu'});
export const detailPath=(kind,id)=>'/'+(DETAIL_SEGMENTS[kind]||'san-pham')+'/'+encodeURIComponent(id);
