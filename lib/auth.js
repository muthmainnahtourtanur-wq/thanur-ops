import {AppError,digest,hex} from './common.js';
const ITERATIONS=100000;
export async function passwordHash(password,salt=hex(crypto.getRandomValues(new Uint8Array(16)))){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:ITERATIONS},key,256);
 return `${salt}:${hex(new Uint8Array(bits))}`;
}
export async function verifyPassword(password,stored){const actual=await passwordHash(password,String(stored).split(':')[0]);let diff=actual.length^stored.length;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^(stored.charCodeAt(i)||0);return diff===0;}
export const profile=row=>({id:row.id,username:row.username,name:row.name,role:row.role,allowed:JSON.parse(row.allowed_json),active:!!row.active});
export async function profiles(db){return (await db.prepare('SELECT id,username,name,role,allowed_json,active FROM ops_accounts WHERE active=1 ORDER BY created_at,id').all()).results.map(profile);}
export async function session(context){
 const token=context.request.headers.get('cookie')?.match(/(?:^|;\s*)tanur_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!token)throw new AppError('Silakan login kembali untuk membuka data cloud.',401);
 const row=await context.env.DB.prepare('SELECT a.* FROM ops_sessions s JOIN ops_accounts a ON a.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND a.active=1').bind(await digest(token),Date.now()).first();
 if(!row)throw new AppError('Sesi berakhir. Draf lokal dipertahankan; silakan login kembali.',401);
 return profile(row);
}
export function requireAdmin(user){if(user.role!=='Super Admin')throw new AppError('Hanya Super Admin yang dapat melakukan tindakan ini.',403);}
export function cookie(request,token='',maxAge=0){return `tanur_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${new URL(request.url).protocol==='https:'?'; Secure':''}`;}
export const MODULES=['manifest','grup','roomlist','absensi','barang','scanner','dokumen','siskopatuh','folders','audit','users','settings'];
