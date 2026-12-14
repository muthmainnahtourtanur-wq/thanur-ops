export class AppError extends Error {constructor(message,status=400){super(message);this.status=status;}}
export const MAX_BODY=4_000_000;
export const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
export function sameOrigin(request){const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)throw new AppError('Asal permintaan tidak diizinkan.',403);}
export async function bodyJSON(request,max=MAX_BODY){
 if(!request.headers.get('content-type')?.includes('application/json'))throw new AppError('Body harus JSON.',415);
 if(Number(request.headers.get('content-length'))>max)throw new AppError('Data terlalu besar. Maksimal 4 MB per penyimpanan.',413);
 let size=0,parts=[];const reader=request.body?.getReader();if(!reader)throw new AppError('Body kosong.');
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new AppError('Data terlalu besar. Maksimal 4 MB per penyimpanan.',413);}parts.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new AppError('JSON tidak valid.');}
}
export function endpoint(fn){return async context=>{try{if(!context.env.DB)throw new AppError('Binding D1 DB belum tersedia.',503);return await fn(context);}catch(e){if(e instanceof AppError)return json({error:e.message},e.status);console.error('Tanur API:',e.message);return json({error:'Penyimpanan cloud gagal. Draf tetap di perangkat; coba lagi.'},503);}};}
export const clone=value=>JSON.parse(JSON.stringify(value));
export const DEVICE_FIELDS=['currentBatchId','activeTab','activeSettingsSubTab','sidebarMode','navHidden','navMenuHidden','sidebarSearchQuery','activeUserId','isAuthenticated','revision','cloudflare'];
export function cleanState(input){const state=clone(input);for(const key of [...DEVICE_FIELDS,'users','auditLogs'])delete state[key];return state;}
export const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export async function digest(text){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));}

// Do not split a UTF-16 surrogate pair when serializing snapshot chunks.
export function splitText(text,size=450000){const parts=[];for(let start=0;start<text.length;){let end=Math.min(start+size,text.length);if(end<text.length&&text.charCodeAt(end-1)>=0xD800&&text.charCodeAt(end-1)<=0xDBFF)end--;parts.push(text.slice(start,end));start=end;}return parts;}
