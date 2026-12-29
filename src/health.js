import {reader} from './readers.js';
const j=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store'}});
export async function health(r,e,p){const user=await reader(r,e);if(!user)return j({error:'Vui lòng đăng nhập Google'},401);const sub=user.sub;
if(p==='/api/health/entries'&&r.method==='GET')return j((await e.DB.prepare('SELECT day,mood,note,updated FROM health_entries WHERE sub=? ORDER BY day DESC LIMIT 366').bind(sub).all()).results);
if(p==='/api/health/entries'&&r.method==='POST'){const d=await r.json();if(typeof d.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!Number.isFinite(Date.parse(d.day))||new Date(d.day).toISOString().slice(0,10)!==d.day||!Number.isInteger(d.mood)||d.mood<1||d.mood>5||typeof d.note!=='string'||d.note.length>5000)return j({error:'Dữ liệu không hợp lệ'},400);await e.DB.prepare('INSERT INTO health_entries(sub,day,mood,note,updated) VALUES(?,?,?,?,?) ON CONFLICT(sub,day) DO UPDATE SET mood=excluded.mood,note=excluded.note,updated=excluded.updated').bind(sub,d.day,d.mood,d.note,Date.now()).run();return j({ok:true});}
if(p==='/api/health/entries'&&r.method==='DELETE'){const day=new URL(r.url).searchParams.get('day');await e.DB.prepare('DELETE FROM health_entries WHERE sub=? AND day=?').bind(sub,day||'').run();return j({ok:true});}
return j({error:'Không tìm thấy'},404);}
