// Shared PayOS verification / review metadata. No personal details or payOS keys are logged.
import {ensurePhysical} from './physical-schema.js';
export const reviewText={
 UNKNOWN_CREATE:'Chưa xác nhận được link PayOS. Cần đối soát trước khi tạo đơn khác.',
 MISMATCH:'Dữ liệu PayOS không khớp mã đơn, số tiền hoặc link. Không thanh toán/giao hàng lần nữa.',
 PROVIDER_UNAVAILABLE:'Chưa kết nối hoặc xác minh được PayOS. Giữ đơn để đối soát.',
 MISSING_PROVIDER_ORDER:'PayOS báo không tìm thấy đơn. Cần kiểm tra kênh thanh toán và đối soát thủ công.',
 PARTIAL_PAYMENT:'Phát hiện số tiền nhận chưa khớp. Cần đối soát và xử lý tiền thực tế.',
 LATE_PAYMENT:'Phát hiện tiền đến sau khi đơn đã đóng. Cần đối soát và xử lý giao dịch; không tự giao hàng vật lý.',
 RELEASED_NO_LINK:'Admin xác minh không có link/tiền; đơn đã đóng sau khi hết hạn.'
};
export const reviewMessage=x=>reviewText[x]||'';
export async function paymentMeta(e,code){await ensurePhysical(e.DB);return await e.DB.prepare('SELECT * FROM mi_payment_meta WHERE code=?').bind(code).first()}
export async function setReview(e,code,scope,reason){
 await ensurePhysical(e.DB);
 // Late-paid review is sticky until human support, not cleared by a later failed GET.
 await e.DB.prepare("INSERT INTO mi_payment_meta(code,scope,review,updated) VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET review=CASE WHEN mi_payment_meta.review='LATE_PAYMENT' OR excluded.review='LATE_PAYMENT' THEN 'LATE_PAYMENT' WHEN mi_payment_meta.review='PARTIAL_PAYMENT' THEN 'PARTIAL_PAYMENT' WHEN mi_payment_meta.released_at>0 AND excluded.review='MISSING_PROVIDER_ORDER' THEN 'RELEASED_NO_LINK' ELSE excluded.review END,updated=excluded.updated").bind(code,scope,reason,Date.now()).run();
}
export async function clearReview(e,code){
 await ensurePhysical(e.DB);
 await e.DB.prepare("UPDATE mi_payment_meta SET review='',updated=? WHERE code=? AND review!='LATE_PAYMENT' AND released_at=0").bind(Date.now(),code).run();
}
export async function saveLinkId(e,code,scope,linkId){
 await ensurePhysical(e.DB);
 if(!linkId)return;
 await e.DB.prepare("INSERT INTO mi_payment_meta(code,scope,link_id,updated) VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET link_id=CASE WHEN mi_payment_meta.link_id='' THEN excluded.link_id ELSE mi_payment_meta.link_id END,updated=excluded.updated").bind(code,scope,linkId,Date.now()).run();
 const m=await paymentMeta(e,code);
 if(m.link_id!==linkId)throw Object.assign(Error('Mã link PayOS không khớp đơn.'),{status:409,review:'MISMATCH'});
}
export const reviewForError=err=>err?.review||'PROVIDER_UNAVAILABLE';
export async function assertProviderOrder(e,o,d,scope){
 const code=Number(d?.orderCode),amount=Number(d?.amount),id=String(d?.paymentLinkId||d?.id||'');
 const m=await paymentMeta(e,o.code);
 if(!Number.isSafeInteger(code)||code!==Number(o.code)||!Number.isSafeInteger(amount)||amount!==Number(o.amount)||(d?.currency&&d.currency!=='VND')||(m?.link_id&&m.link_id!==id)){
  await setReview(e,o.code,scope,'MISMATCH');
  throw Object.assign(Error('Mã đơn, số tiền hoặc mã link PayOS không khớp.'),{status:409,review:'MISMATCH'});
 }
 if(id){if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Object.assign(Error('Mã link không hợp lệ.'),{status:409,review:'MISMATCH'});await saveLinkId(e,o.code,scope,id)}
 return id;
}
