import {InputError, MAX_BYTES, readState, writeState} from '../../lib/database.js';
const reply=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function workspace(request) {
  const room=new URL(request.url).searchParams.get('room')||'tanur-pusat-2026';
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(room)) throw new InputError('Kode travel tidak valid.');
  return room;
}
async function handle(context,write=false) {
  try {
    const {request,env}=context, room=workspace(request);
    if(env.D1_READY === 'false') return reply({error:'Migrasi database sedang berlangsung. Draf lokal tetap tersimpan; coba lagi sebentar.'},503);
    if(!env.DB) return reply({error:'Binding database DB belum terpasang.'},503);
    if(!write) return reply(await readState(env.DB,room));
    const origin=request.headers.get('Origin');
    if(origin && origin!==new URL(request.url).origin) throw new InputError('Asal permintaan tidak diizinkan.',403);
    if(!request.headers.get('Content-Type')?.includes('application/json')) throw new InputError('Gunakan application/json.',415);
    if(Number(request.headers.get('Content-Length'))>MAX_BYTES+1000) throw new InputError('Data melebihi batas 1,8 MB.',413);
    // Read at most the allowed bytes, including when a caller omits Content-Length.
    const reader=request.body?.getReader();let bytes=0,parts=[];
    if(!reader) throw new InputError('Body wajib diisi.');
    while(true) {const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES+1000){await reader.cancel();throw new InputError('Data melebihi batas 1,8 MB.',413);}parts.push(value);}
    const raw=new Uint8Array(bytes);let offset=0;for(const part of parts){raw.set(part,offset);offset+=part.byteLength;}
    let body;try{body=JSON.parse(new TextDecoder().decode(raw));}catch{throw new InputError('JSON tidak valid.');}
    return reply(await writeState(env.DB,room,body.state,body.baseRevision));
  } catch(error) {
    if(error instanceof InputError) return reply({error:error.message},error.status);
    console.error('D1 state error:',error.message);
    return reply({error:'Database gagal memproses data. Draf lokal tetap tersedia; coba lagi.'},503);
  }
}
export const onRequestGet=context=>handle(context);
export const onRequestPost=context=>handle(context,true);
