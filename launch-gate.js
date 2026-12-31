// Private launch gate. Set SITE_MODE=public to open; otherwise closed.
const enc=new TextEncoder();
async function signature(secret){const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('private-preview-v1'))),x=>x.toString(16).padStart(2,'0')).join('');}
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer'};
export async function launchGate(r,e,brand,tagline,color){
 if(e.SITE_MODE==='public')return null;
 const p=new URL(r.url).pathname;
 const secret=e.PREVIEW_SECRET;
 if(p==='/robots.txt')return new Response('User-agent: *\nDisallow: /\n',{headers:{...headers,'Content-Type':'text/plain'}});
 if(p==='/__preview'&&r.method==='POST'){
  if(r.headers.get('Origin')!==new URL(r.url).origin)return new Response('Forbidden',{status:403,headers});
  const form=await r.formData();
  if(secret&&secret.length>=24&&form.get('password')===secret)return new Response(null,{status:303,headers:{...headers,Location:'/', 'Set-Cookie':'launch_preview='+await signature(secret)+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=28800'}});
  return new Response('Không có quyền truy cập.',{status:403,headers});
 }
 if(p==='/__preview/logout')return new Response(null,{status:303,headers:{...headers,Location:'/', 'Set-Cookie':'launch_preview=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'}});
 const expected=secret&&secret.length>=24?await signature(secret):null;
 if(expected&&r.headers.get('Cookie')?.split(';').some(x=>x.trim()==='launch_preview='+expected))return null;
 if(p==='/__preview'&&r.method==='GET')return new Response('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preview riêng tư</title><form method="post"><h1>Preview riêng tư</h1><label>Mật khẩu preview <input type="password" name="password" required autocomplete="current-password"></label><button>Truy cập</button></form></html>',{headers});
 if(p.startsWith('/api/')||!['GET','HEAD'].includes(r.method))return Response.json({error:'Website chưa ra mắt'},{status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 return new Response(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${brand} – Chuẩn bị ra mắt</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#faf8f3;color:${color};font:16px/1.7 system-ui,sans-serif}main{max-width:560px;padding:32px;text-align:center}h1{font-size:clamp(36px,8vw,64px);line-height:1.15;margin:18px 0}small{letter-spacing:.18em}p{color:#555}</style></head><body><main><small>CHUẨN BỊ RA MẮT</small><h1>${brand}</h1><p>${tagline}</p><p>Hẹn gặp bạn trong thời gian tới!</p></main></body></html>`,{status:503,headers});
}
