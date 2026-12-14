import {AppError,json,bodyJSON,endpoint,sameOrigin} from '../../lib/common.js';
import {session,requireAdmin,profiles,passwordHash,MODULES} from '../../lib/auth.js';
export const onRequestPost=endpoint(async c=>{
 sameOrigin(c.request);const actor=await session(c);requireAdmin(actor);const body=await bodyJSON(c.request,20000),db=c.env.DB;
 if(typeof body.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(body.id))throw new AppError('ID user tidak valid.');
 const old=await db.prepare('SELECT * FROM ops_accounts WHERE id=?').bind(body.id).first();
 const username=String(body.username||old?.username||'').trim().toLowerCase(),name=String(body.name||old?.name||'').trim(),role=body.role||old?.role||'Petugas Handling',allowed=body.allowed||JSON.parse(old?.allowed_json||'[]');
 if(!/^[a-z0-9_.-]{3,64}$/.test(username)||!name||name.length>140||!['Super Admin','Tour Leader','Petugas Handling','Petugas Scan'].includes(role)||!Array.isArray(allowed)||allowed.some(v=>!MODULES.includes(v)))throw new AppError('Profil atau izin user tidak valid.');
 if(!old&&!body.password)throw new AppError('Password user baru wajib diisi.');
 if(body.password&&(typeof body.password!=='string'||body.password.length<12||body.password.length>128))throw new AppError('Password harus 12–128 karakter.');
 if(old?.role==='Super Admin'&&role!=='Super Admin'&&(await db.prepare("SELECT count(*) n FROM ops_accounts WHERE role='Super Admin' AND active=1").first()).n<=1)throw new AppError('Super Admin terakhir tidak boleh diubah perannya.');
 const hash=body.password?await passwordHash(body.password):old.password_hash,now=new Date().toISOString();
 const stmts=[db.prepare('INSERT INTO ops_accounts(id,username,name,role,allowed_json,password_hash) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET username=excluded.username,name=excluded.name,role=excluded.role,allowed_json=excluded.allowed_json,password_hash=excluded.password_hash').bind(body.id,username,name,role,JSON.stringify(allowed),hash)];
 if(body.password||role!==old?.role)stmts.push(db.prepare('DELETE FROM ops_sessions WHERE user_id=?').bind(body.id));
 stmts.push(db.prepare('INSERT INTO ops_events(id,actor_id,actor_label,module,detail,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),actor.id,actor.name,'Manajemen User',`Profil/izin ${username} diperbarui`,now));
 try{await db.batch(stmts);}catch(e){if(/UNIQUE constraint failed/.test(e.message))throw new AppError('Username sudah digunakan.',409);throw e;}
 return json({ok:true,users:await profiles(db),reauthenticate:!!body.password&&actor.id===body.id});
});
