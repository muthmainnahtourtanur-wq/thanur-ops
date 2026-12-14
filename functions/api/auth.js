import {AppError,json,bodyJSON,endpoint,sameOrigin,digest,hex} from '../../lib/common.js';
import {session,profiles,passwordHash,verifyPassword,cookie} from '../../lib/auth.js';
export const onRequestGet=endpoint(async c=>json({user:await session(c),users:await profiles(c.env.DB)}));
export const onRequestPost=endpoint(async c=>{
 sameOrigin(c.request);const body=await bodyJSON(c.request,10000),username=String(body.username||'').trim().toLowerCase(),password=String(body.password||'');
 if(!username||username.length>64||password.length>256)throw new AppError('Username/password tidak valid.',401);
 const db=c.env.DB,now=Date.now(),attemptKey=await digest((c.request.headers.get('CF-Connecting-IP')||'local')+':'+username);
 const attempt=await db.prepare('SELECT failures,window_start FROM ops_auth_attempts WHERE attempt_key=?').bind(attemptKey).first();
 if(attempt&&now-attempt.window_start<900000&&attempt.failures>=8)throw new AppError('Terlalu banyak percobaan. Tunggu 15 menit.',429);
 const account=await db.prepare('SELECT * FROM ops_accounts WHERE username=? AND active=1').bind(username).first();
 const stored=account?.password_hash||await passwordHash('invalid-account-password','dummy-salt');
 const verified=await verifyPassword(password,stored);
 if(!account||!verified){await db.prepare('INSERT INTO ops_auth_attempts(attempt_key,failures,window_start) VALUES(?,1,?) ON CONFLICT(attempt_key) DO UPDATE SET failures=CASE WHEN excluded.window_start-window_start>900000 THEN 1 ELSE failures+1 END,window_start=CASE WHEN excluded.window_start-window_start>900000 THEN excluded.window_start ELSE window_start END').bind(attemptKey,now).run();throw new AppError('Username atau password tidak sesuai.',401);}
 const token=hex(crypto.getRandomValues(new Uint8Array(32)));
 await db.batch([db.prepare('DELETE FROM ops_auth_attempts WHERE attempt_key=? OR window_start<?').bind(attemptKey,now-900000),db.prepare('DELETE FROM ops_sessions WHERE expires_at<?').bind(now),db.prepare('INSERT INTO ops_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await digest(token),account.id,now+8*3600000),db.prepare('INSERT INTO ops_events(id,actor_id,actor_label,module,detail,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),account.id,account.name,'Autentikasi','Login server berhasil',new Date(now).toISOString())]);
 return json({ok:true,user:(await profiles(db)).find(u=>u.id===account.id),users:await profiles(db)},200,{'Set-Cookie':cookie(c.request,token,8*3600)});
});
export const onRequestDelete=endpoint(async c=>{sameOrigin(c.request);const token=c.request.headers.get('cookie')?.match(/(?:^|;\s*)tanur_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(token)await c.env.DB.prepare('DELETE FROM ops_sessions WHERE token_hash=?').bind(await digest(token)).run();return json({ok:true},200,{'Set-Cookie':cookie(c.request)});});
