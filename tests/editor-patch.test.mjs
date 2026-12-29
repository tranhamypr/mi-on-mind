import assert from 'node:assert/strict';
import {buildPatch,snapshot,applySnapshot} from '../public/editor-safety.js';
const baseline={title:'Ebook cũ',price:'50000',image:'old-image',preview:'/media/old',fullKey:'old-key',description:'Mô tả',content:'Giới thiệu',status:'published',seoTitle:'SEO'};
assert.deepEqual(buildPatch('ebooks',baseline,{...baseline}),{});
for(const [key,v,expected] of [['title','Tên mới','Tên mới'],['price','60000',60000],['description','Giới thiệu mới','Giới thiệu mới'],['preview','/media/new','/media/new'],['fullKey','new-key','new-key'],['image','new-image','new-image']]){
 assert.deepEqual(buildPatch('ebooks',baseline,{...baseline,[key]:v}),{[key]:expected});
}
const oldPost={title:'Bài viết',affEnabled:true,affMode:['0','3'],affPos:'middle',affId:['aff-a','old-not-visible'],bookIds:'a,b',content:'Nội dung'};
assert.deepEqual(buildPatch('posts',oldPost,{...oldPost,title:'Đổi tên'}),{title:'Đổi tên'});
assert.deepEqual(buildPatch('posts',oldPost,{...oldPost,affPos:'bottom'}),{affiliate:{pos:'bottom'}});
assert.deepEqual(buildPatch('posts',oldPost,{...oldPost,affId:['aff-a']}),{affiliate:{ids:['aff-a']}});
const oldProduct={category:'Sách Cho Trẻ Em',title:'Sách bé',kidAge:['3–4'],kidGenre:['Truyện tranh'],featured:true,order:'5'};
assert.deepEqual(buildPatch('products',oldProduct,{...oldProduct,title:'Đổi tên'}),{title:'Đổi tên'});
assert.deepEqual(buildPatch('products',oldProduct,{...oldProduct,kidAge:['4–5']}),{kidAges:['4–5'],kids:{ages:['4–5']}});
assert.deepEqual(buildPatch('tests',{questions:'old',title:'x'},{questions:'old',title:'y'}),{title:'y'});assert.throws(()=>buildPatch('tests',{questions:'old'},{questions:'['}),/JSON/);
const form={elements:[{name:'title',type:'text',value:'A'},{name:'affId',type:'checkbox',value:'z',checked:true},{name:'affId',type:'checkbox',value:'a',checked:true},{name:'affEnabled',type:'checkbox',checked:true},{name:'f',type:'file',value:'C:\\fakepath\\file.pdf'}]};
assert.deepEqual(snapshot(form,'posts'),{affMode:[],affId:['a','z'],title:'A',affEnabled:true});
applySnapshot(form,'posts',{title:'B',affId:['a'],affEnabled:false});assert.deepEqual(snapshot(form,'posts'),{affMode:[],affId:['a'],title:'B',affEnabled:false});
console.log('PASS: exact field-only diff, unchanged data, nested affiliate/kid metadata, form draft restoration, invalid test JSON handling.');
