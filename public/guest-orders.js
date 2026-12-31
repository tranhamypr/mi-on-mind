// Recovery keys are bearer secrets, not public order numbers.
const prefix='mi-order-v2:',history='mi-order-history-v2:',memory=new Map();
export const validRecoveryToken=t=>typeof t==='string'&&/^(?:[a-f0-9]{64}|(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}){2})$/i.test(t);
export function makeToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')}
export function orderToken(type,id){
 const key=prefix+type+':'+id;
 let token=memory.get(key)||'';
 try{token=localStorage.getItem(key)||token}catch{}
 if(!/^[a-f0-9]{64}$/.test(token)){token=makeToken();try{localStorage.setItem(key,token)}catch{}}
 memory.set(key,token);return token;
}
export function forgetToken(token){
 for(const [k,v] of memory)if(v===token)memory.delete(k);
 try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(prefix)&&localStorage.getItem(k)===token)localStorage.removeItem(k)}}catch{}
}
export function rememberOrder(type,token){
 if(!validRecoveryToken(token))return false;
 try{const k=history+type+':'+token;localStorage.setItem(k,token);return localStorage.getItem(k)===token}catch{return false}
}
export function savedOrders(){const rows=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(prefix)&&!k?.startsWith(history))continue;const token=localStorage.getItem(k);if(validRecoveryToken(token))rows.push({type:k.startsWith(prefix+'physical:')||k.startsWith(history+'physical:')?'physical':'digital',token})}}catch{}return [...new Map(rows.map(x=>[x.type+':'+x.token,x])).values()]}
export const lookupUrl=(type,token)=>(type==='physical'?'/don-sach-cu.html':'/checkout.html')+'?token='+encodeURIComponent(token);
export function paymentUrl(x){try{const u=new URL(x);return u.protocol==='https:'&&['pay.payos.vn','payos.vn'].includes(u.hostname)&&!u.username&&!u.password&&/^\/web\/[A-Za-z0-9_-]+$/.test(u.pathname)?u.href:''}catch{return ''}}
export function checkoutDestination(type,token,result){
 const stored=rememberOrder(type,token),link=paymentUrl(result.checkoutUrl);
 // If storage is blocked, stay on the local receipt screen so customer can copy their secret.
 return stored&&link&&!result.needsReview&&!result.reused&&!result.alreadyPurchased&&(!result.status||['PENDING','PROCESSING'].includes(result.status))?link:lookupUrl(type,token)
}
