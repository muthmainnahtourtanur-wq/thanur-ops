import {AppError,cleanState,clone,digest,MAX_BODY,splitText} from './common.js';
export const TABLES={
 ops_batches:['id','position','data_json'],ops_pilgrims:['batch_id','id','position','data_json'],
 ops_bus_groups:['batch_id','id','position','data_json'],ops_bus_members:['batch_id','bus_id','pilgrim_id','position'],
 ops_hotels:['batch_id','id','position','data_json'],ops_rooms:['batch_id','hotel_id','id','position','data_json'],
 ops_room_members:['batch_id','hotel_id','room_id','pilgrim_id','position'],ops_attendance:['batch_id','pilgrim_id','checkpoint','present','checked_at'],
 ops_baggage:['batch_id','pilgrim_id','id','position','data_json'],ops_documents:['batch_id','pilgrim_id','slot','name','mime','bytes'],
 ops_scan_events:['batch_id','position','data_json'],ops_master_refs:['category','position','data_json']
};
const encode=JSON.stringify;
function array(value,label){if(!Array.isArray(value))throw new AppError(`${label} harus berupa daftar.`);return value;}
function unique(items,label){const ids=new Set();for(const item of items){const id=item?.id;if(typeof id!=='string'||!id.trim()||id.length>200||ids.has(id))throw new AppError(`ID ${label} kosong/ganda/tidak valid.`);ids.add(id);}return ids;}
export function shared(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new AppError('Data tidak valid.');
 const state=cleanState(input);
 for(const b of state.batches||[])for(const k of ['activeCheckpoint','activeAttendanceCheckpoint','activeHotelId'])delete b[k];
 return state;
}
export function project(input){
 const state=shared(input);array(state.batches,'Kloter');unique(state.batches,'kloter');
 const raw=encode(state);if(new TextEncoder().encode(raw).length>MAX_BODY)throw new AppError('Data melebihi 4 MB. Pisahkan lampiran besar; perubahan lokal belum dikirim.',413);
 const rows=Object.fromEntries(Object.keys(TABLES).map(t=>[t,[]])),add=(t,...v)=>rows[t].push(v);
 for(const [i,b]of state.batches.entries()){
  const pilgrims=array(b.jamaah,'Jamaah'),ids=unique(pilgrims,'jamaah');
  const meta={...b};for(const f of ['jamaah','busGroups','hotelList','scanLogs'])delete meta[f];add('ops_batches',b.id,i,encode(meta));
  for(const [j,p]of pilgrims.entries()){
   const person={...p};for(const f of ['docs','baggageTags','attendanceByCheckpoint','attendanceTimeByCheckpoint'])delete person[f];
   add('ops_pilgrims',b.id,p.id,j,encode(person));
   for(const [cp,present]of Object.entries(p.attendanceByCheckpoint||{}))add('ops_attendance',b.id,p.id,cp,present?1:0,p.attendanceTimeByCheckpoint?.[cp]||null);
   const tags=p.baggageTags||[];const tagSet=new Set();array(tags,'Bagasi');
   tags.forEach((tag,k)=>{if(typeof tag.tagId!=='string'||tagSet.has(tag.tagId))throw new AppError('Tag bagasi kosong/ganda.');tagSet.add(tag.tagId);add('ops_baggage',b.id,p.id,tag.tagId,k,encode(tag));});
   for(const [slot,doc]of Object.entries(p.docs||{}))add('ops_documents',b.id,p.id,slot,doc?.name||'',doc?.type||'',new TextEncoder().encode(encode(doc)).length);
  }
  const members=(items,label)=>{array(items,label);if(new Set(items).size!==items.length||items.some(id=>!ids.has(id)))throw new AppError(`${label} berisi jamaah ganda atau tidak ada pada kloter.`);};
  const groups=b.busGroups||[];array(groups,'Bus');unique(groups,'bus');const assignedBus=new Set();
  groups.forEach((g,j)=>{members(g.memberIds,'Anggota bus');add('ops_bus_groups',b.id,g.id,j,encode({...g,memberIds:[]}));g.memberIds.forEach((id,k)=>{if(assignedBus.has(id))throw new AppError('Jamaah tidak boleh berada pada dua bus dalam kloter.');assignedBus.add(id);add('ops_bus_members',b.id,g.id,id,k);});});
  const hotels=b.hotelList||[];array(hotels,'Hotel');unique(hotels,'hotel');
  hotels.forEach((h,j)=>{const rooms=h.rooms||[];array(rooms,'Kamar');unique(rooms,'kamar');add('ops_hotels',b.id,h.id,j,encode({...h,rooms:[]}));const assigned=new Set();rooms.forEach((r,k)=>{members(r.occupantIds,'Penghuni kamar');const capacity={Quint:5,Quad:4,Triple:3,Double:2,Single:1}[r.type]||r.capacity;if(!Number.isInteger(capacity)||capacity<1||r.occupantIds.length>capacity)throw new AppError('Kapasitas kamar tidak valid/terlampaui.');add('ops_rooms',b.id,h.id,r.id,k,encode({...r,occupantIds:[]}));r.occupantIds.forEach((id,l)=>{if(assigned.has(id))throw new AppError('Jamaah berada pada dua kamar pada hotel sama.');assigned.add(id);add('ops_room_members',b.id,h.id,r.id,id,l);});});});
  (b.scanLogs||[]).forEach((e,j)=>add('ops_scan_events',b.id,j,encode(e)));
 }
 for(const category of ['airlines','hotels','checkpoints','itemTypes']){array(state[category]||[],category);(state[category]||[]).forEach((v,i)=>add('ops_master_refs',category,i,encode(v)));}
 for(const list of Object.values(rows))for(const row of list)if(new TextEncoder().encode(encode(row)).length>900000)throw new AppError('Satu entitas terlalu besar; kurangi teks atau lampiran terkait.',413);
 return {state,raw,rows};
}
function domains(input){const s=shared(input),out={settings:{},manifest:[],grup:[],roomlist:[],absensi:[],barang:[],dokumen:[],scanner:[],folders:[]};
 for(const [k,v]of Object.entries(s))if(k!=='batches')out.settings[k]=v;
 for(const b of s.batches){const m={...b};for(const k of ['jamaah','busGroups','hotelList','scanLogs','archivedDocs'])delete m[k];out.manifest.push([b.id,m]);out.grup.push([b.id,b.busGroups]);out.roomlist.push([b.id,b.hotelList]);out.scanner.push([b.id,b.scanLogs]);out.folders.push([b.id,b.archivedDocs]);
 for(const p of b.jamaah){const profile={...p};for(const k of ['hadir','lastScanLocation','lastScanTime','attendanceByCheckpoint','attendanceTimeByCheckpoint','baggageTags','docs'])delete profile[k];out.manifest.push([b.id,p.id,profile]);out.absensi.push([b.id,p.id,p.hadir,p.lastScanLocation,p.lastScanTime,p.attendanceByCheckpoint,p.attendanceTimeByCheckpoint]);out.barang.push([b.id,p.id,p.baggageTags]);out.dokumen.push([b.id,p.id,p.docs]);}}
 return out;
}
export function checkPermissions(user,before,after){
 if(user.role==='Super Admin')return;
 const a=domains(before),b=domains(after),allowed=new Set(user.allowed);
 for(const k of Object.keys(a))if(encode(a[k])!==encode(b[k])&&!allowed.has(k)&&!(k==='barang'&&allowed.has('scanner'))&&!(k==='folders'&&allowed.has('dokumen')))throw new AppError(`Akun tidak memiliki izin perubahan modul ${k}.`,403);
}
export async function readState(db){
 const [meta,chunks,events]=await db.batch([db.prepare('SELECT revision,updated_at FROM ops_meta WHERE id=1'),db.prepare('SELECT data FROM ops_chunks WHERE revision=(SELECT revision FROM ops_meta WHERE id=1) ORDER BY position'),db.prepare('SELECT id,actor_label AS actor,module,detail,created_at AS time FROM ops_events ORDER BY created_at DESC,id DESC LIMIT 150')]);
 const row=meta.results[0];const state=chunks.results.length?JSON.parse(chunks.results.map(r=>r.data).join('')):null;
 if(state)state.auditLogs=events.results;
 return {state,revision:row?.revision||0,updatedAt:row?.updated_at||null,storage:'d1'};
}
export async function saveState(db,input,baseRevision,mutationId,user,reportedEvents=[]){
 if(!Number.isSafeInteger(baseRevision)||baseRevision<0)throw new AppError('Versi server wajib dimuat sebelum menyimpan.',428);
 if(typeof mutationId!=='string'||!/^[a-zA-Z0-9-]{16,100}$/.test(mutationId))throw new AppError('ID penyimpanan tidak valid.');
 const {state,raw,rows}=project(input),checksum=await digest(raw);
 const prior=await db.prepare('SELECT revision,actor_id,checksum FROM ops_revisions WHERE mutation_id=?').bind(mutationId).first();
 if(prior){if(prior.actor_id!==user.id||prior.checksum!==checksum)throw new AppError('ID penyimpanan telah dipakai untuk data lain.',409);return {ok:true,revision:prior.revision,storage:'d1',duplicate:true};}
 const old=await readState(db);if(old.revision!==baseRevision)throw new AppError('Data server sudah berubah. Unduh draf lalu muat data terbaru sebelum menyimpan ulang.',409);
 if(!old.state&&user.role!=='Super Admin')throw new AppError('Hanya Super Admin yang dapat mengisi database awal.',403);
 if(old.state)checkPermissions(user,old.state,state);
 const next=baseRevision+1,now=new Date().toISOString();
 const statements=[db.prepare('INSERT INTO ops_revisions(revision,mutation_id,actor_id,saved_at,checksum) VALUES(?,?,?,?,?)').bind(next,mutationId,user.id,now,checksum)];
 for(const [i,part]of splitText(raw).entries())statements.push(db.prepare('INSERT INTO ops_chunks(revision,position,data) VALUES(?,?,?)').bind(next,i,part));
 statements.push(db.prepare('DELETE FROM ops_batches'),db.prepare('DELETE FROM ops_master_refs'));
 for(const [table,cols]of Object.entries(TABLES)){
  let batch=[],size=0;
  const flush=()=>{if(!batch.length)return;statements.push(db.prepare(`INSERT INTO ${table}(${cols.join(',')}) SELECT ${cols.map((_,i)=>`json_extract(value,'$[${i}]')`).join(',')} FROM json_each(?)`).bind(encode(batch)));batch=[];size=0;};
  for(const row of rows[table]){const bytes=new TextEncoder().encode(encode(row)).length;if(size+bytes>900000)flush();batch.push(row);size+=bytes;}flush();
 }
 statements.push(db.prepare('UPDATE ops_meta SET revision=?,updated_at=? WHERE id=1').bind(next,now),db.prepare('INSERT INTO ops_events(id,actor_id,actor_label,module,detail,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),user.id,`${user.name} (${user.role})`,'Database',`Revisi ${next}: ${state.batches.length} kloter, ${state.batches.reduce((n,b)=>n+b.jamaah.length,0)} baris manifest tersimpan`,now));
 // Keep useful UI details, but identify the actor and timestamp from the server.
 for(const event of (Array.isArray(reportedEvents)?reportedEvents:[]).filter(e=>typeof e?.id==='string'&&/^aud-[0-9]+-[a-z0-9]+$/.test(e.id)).slice(0,5)){
  statements.push(db.prepare('INSERT OR IGNORE INTO ops_events(id,actor_id,actor_label,module,detail,created_at) VALUES(?,?,?,?,?,?)').bind('ui:'+user.id+':'+event.id,user.id,`${user.name} (${user.role})`,'Laporan UI: '+String(event.module||'Operasional').slice(0,48),String(event.detail||'').slice(0,1500),now));
 }
 // Keep first migration plus latest 30 snapshots; receipts remain to make retries idempotent.
 statements.push(db.prepare('DELETE FROM ops_chunks WHERE revision>1 AND revision<=?').bind(next-30));
 if(statements.length>43)throw new AppError('Data terlalu besar untuk satu transaksi. Kurangi jumlah lampiran pada penyimpanan ini.',413);
 try{await db.batch(statements);}catch(e){if(/UNIQUE constraint failed: ops_revisions/.test(e.message))throw new AppError('Perubahan perangkat lain tersimpan lebih dulu. Draf Anda tetap tersedia.',409);throw e;}
 return {ok:true,revision:next,savedAt:now,storage:'d1'};
}
