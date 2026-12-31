import {ensurePhysical} from './physical-schema.js';
const enc=new TextEncoder();
export const secretToken=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const tokenHash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(x))),v=>v.toString(16).padStart(2,'0')).join('');
export async function limitCheckout(r,e,scope){
 await ensurePhysical(e.DB);
 const ip=r.headers.get('CF-Connecting-IP')||'unknown',now=Date.now(),hour=Math.floor(now/3600000);
 const bucket=await tokenHash(scope+':'+hour+':'+ip+':'+(e.PAYOS_CHECKSUM_KEY||''));
 const result=await e.DB.prepare('INSERT INTO mi_checkout_rate(bucket,n,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET n=n+1 RETURNING n').bind(bucket,(hour+2)*3600000).first();
 if(Number(result?.n)>15)throw Object.assign(Error('Bạn đã tạo quá nhiều yêu cầu. Vui lòng thử lại sau.'),{status:429});
}
