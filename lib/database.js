// Relational storage adapter; the legacy state endpoint remains a compatibility API.
export const MAX_BYTES = 1_800_000;
export const TABLES = {
  users: ['workspace_id','id','position','data_json'],
  departures: ['workspace_id','id','position','data_json'],
  jamaah: ['workspace_id','departure_id','id','position','data_json'],
  attendance: ['workspace_id','departure_id','jamaah_id','data_json'],
  bus_groups: ['workspace_id','departure_id','id','position','data_json'],
  bus_members: ['workspace_id','departure_id','bus_id','jamaah_id','position'],
  rooms: ['workspace_id','departure_id','city','id','position','data_json'],
  room_members: ['workspace_id','departure_id','city','room_id','jamaah_id','position'],
  baggage_items: ['workspace_id','departure_id','jamaah_id','id','position','data_json'],
  baggage_events: ['workspace_id','departure_id','jamaah_id','baggage_id','position','data_json'],
  pilgrim_documents: ['workspace_id','departure_id','jamaah_id','data_json'],
  scan_events: ['workspace_id','departure_id','position','data_json'],
  archive_files: ['workspace_id','departure_id','id','position','data_json'],
};
export class InputError extends Error { constructor(message, status=400) { super(message); this.status=status; } }
const key = (...parts) => JSON.stringify(parts);
const json = JSON.stringify;
const clone = value => JSON.parse(json(value));
function object(value, label) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InputError(`${label} harus berupa objek.`); }
function list(value, label) { if (!Array.isArray(value)) throw new InputError(`${label} harus berupa daftar.`); return value; }
function id(value) { if (typeof value !== 'string' || !value.trim() || value.length>200) throw new InputError('ID kosong/tidak valid.'); return value; }
function unique(items, label) { const seen=new Set(); for (const v of items) { id(v); if(seen.has(v)) throw new InputError(`ID ganda pada ${label}: ${v}`); seen.add(v); } }
export function projectState(workspace, input) {
  id(workspace); object(input,'State'); list(input.batches,'Kloter'); list(input.users,'User');
  if(new TextEncoder().encode(json(input)).length>MAX_BYTES) throw new InputError('Data melebihi 1,8 MB. Pisahkan lampiran besar sebelum sinkronisasi.',413);
  const state=clone(input), rows=Object.fromEntries(Object.keys(TABLES).map(t=>[t,[]]));
  const add=(t,...values)=>rows[t].push([workspace,...values]);
  unique(state.users.map(u=>u.id),'user'); unique(state.batches.map(b=>b.id),'kloter');
  state.users.forEach((u,i)=>add('users',u.id,i,json(u)));
  state.batches.forEach((b,bi)=>{
    object(b,'Kloter'); list(b.jamaah,'Jamaah'); unique(b.jamaah.map(j=>j.id),'jamaah');
    const base=clone(b), pilgrimIds=new Set(b.jamaah.map(j=>j.id));
    const members=(ids,label)=>{ list(ids,label); unique(ids,label); for(const pid of ids) if(!pilgrimIds.has(pid)) throw new InputError(`${label}: jamaah ${pid} tidak ada pada kloter.`); };
    base.jamaah=[];
    if(b.busGroups) base.busGroups=[];
    if(b.rooms) base.rooms=Object.fromEntries(Object.keys(b.rooms).map(c=>[c,[]]));
    if(b.scanLogs) base.scanLogs=[];
    add('departures',b.id,bi,json(base));
    b.jamaah.forEach((j,ji)=>{
      const person=clone(j), absensi={};
      for(const field of ['hadir','lastScanLocation','lastScanTime']) { if(field in person) {absensi[field]=person[field];delete person[field];} }
      if(j.docs!==undefined) {object(j.docs,'Dokumen');person.docs={};add('pilgrim_documents',b.id,j.id,json(j.docs));}
      if(j.baggageTags) person.baggageTags=[];
      add('jamaah',b.id,j.id,ji,json(person)); add('attendance',b.id,j.id,json(absensi));
      if(j.baggageTags) {
        list(j.baggageTags,'Bagasi'); unique(j.baggageTags.map(t=>t.tagId),'tag bagasi');
        j.baggageTags.forEach((tag,ti)=>{
          const bag=clone(tag); if(tag.history) bag.history=[];
          add('baggage_items',b.id,j.id,tag.tagId,ti,json(bag));
          (tag.history||[]).forEach((event,ei)=>add('baggage_events',b.id,j.id,tag.tagId,ei,json(event)));
        });
      }
    });
    const busAssigned=new Set();
    if(b.busGroups) { list(b.busGroups,'Bus'); unique(b.busGroups.map(g=>g.id),'bus'); }
    (b.busGroups||[]).forEach((g,gi)=>{
      members(g.memberIds,'Anggota bus'); add('bus_groups',b.id,g.id,gi,json({...g,memberIds:[]}));
      g.memberIds.forEach((pid,i)=>{if(busAssigned.has(pid)) throw new InputError('Satu jamaah tidak boleh berada pada dua bus dalam kloter.');busAssigned.add(pid);add('bus_members',b.id,g.id,pid,i);});
    });
    for(const [city,rooms] of Object.entries(b.rooms||{})) {
      id(city); list(rooms,'Kamar'); unique(rooms.map(r=>r.id),'kamar'); const assigned=new Set();
      rooms.forEach((r,ri)=>{
        members(r.occupantIds,'Penghuni kamar');
        if(!Number.isInteger(r.capacity)||r.capacity<1||r.occupantIds.length>r.capacity) throw new InputError('Kapasitas kamar tidak valid atau terlampaui.');
        add('rooms',b.id,city,r.id,ri,json({...r,occupantIds:[]}));
        r.occupantIds.forEach((pid,i)=>{if(assigned.has(pid)) throw new InputError('Satu jamaah tidak boleh menempati dua kamar di kota yang sama.');assigned.add(pid);add('room_members',b.id,city,r.id,pid,i);});
      });
    }
    (b.scanLogs||[]).forEach((event,i)=>add('scan_events',b.id,i,json(event)));
  });
  if(state.googleDrive?.files) {
    const batchIds=new Set(state.batches.map(b=>b.id));
    for(const [bid,files] of Object.entries(state.googleDrive.files)) {
      if(!batchIds.has(bid)) throw new InputError('Arsip mengacu ke kloter yang tidak ada.');
      list(files,'Arsip');unique(files.map(f=>f.id),'arsip');files.forEach((f,i)=>add('archive_files',bid,f.id,i,json(f)));
      state.googleDrive.files[bid]=[];
    }
  }
  delete state.batches; delete state.users;
  // Device authentication and UI selection are never authoritative cloud sessions.
  for(const field of ['isAuthenticated','activeUserId','currentBatchId','activeTab','sidebarMode','navMenuHidden','cloudflare','session']) delete state[field];
  return {root:state,rows};
}
export function rebuildState(root, tables) {
  const state=clone(root), batches=new Map(), people=new Map(), buses=new Map(), rooms=new Map(), bags=new Map();
  state.users=tables.users.map(r=>JSON.parse(r.data_json));state.batches=[];
  for(const r of tables.departures){const b=JSON.parse(r.data_json);batches.set(r.id,b);state.batches.push(b);}
  for(const r of tables.jamaah){const j=JSON.parse(r.data_json);people.set(key(r.departure_id,r.id),j);batches.get(r.departure_id).jamaah.push(j);}
  for(const r of tables.attendance) Object.assign(people.get(key(r.departure_id,r.jamaah_id)),JSON.parse(r.data_json));
  for(const r of tables.pilgrim_documents) people.get(key(r.departure_id,r.jamaah_id)).docs=JSON.parse(r.data_json);
  for(const r of tables.bus_groups){const g=JSON.parse(r.data_json);buses.set(key(r.departure_id,r.id),g);batches.get(r.departure_id).busGroups.push(g);}
  for(const r of tables.bus_members) buses.get(key(r.departure_id,r.bus_id)).memberIds.push(r.jamaah_id);
  for(const r of tables.rooms){const room=JSON.parse(r.data_json);rooms.set(key(r.departure_id,r.city,r.id),room);batches.get(r.departure_id).rooms[r.city].push(room);}
  for(const r of tables.room_members) rooms.get(key(r.departure_id,r.city,r.room_id)).occupantIds.push(r.jamaah_id);
  for(const r of tables.baggage_items){const bag=JSON.parse(r.data_json);bags.set(key(r.departure_id,r.jamaah_id,r.id),bag);people.get(key(r.departure_id,r.jamaah_id)).baggageTags.push(bag);}
  for(const r of tables.baggage_events) bags.get(key(r.departure_id,r.jamaah_id,r.baggage_id)).history.push(JSON.parse(r.data_json));
  for(const r of tables.scan_events) batches.get(r.departure_id).scanLogs.push(JSON.parse(r.data_json));
  for(const r of tables.archive_files) state.googleDrive.files[r.departure_id].push(JSON.parse(r.data_json));
  return state;
}
export async function readState(db, workspace) {
  const names=Object.keys(TABLES);
  const result=await db.batch([
    db.prepare('SELECT root_json, revision, updated_at FROM workspaces WHERE id=?').bind(workspace),
    ...names.map(t=>db.prepare(`SELECT * FROM ${t} WHERE workspace_id=?${TABLES[t].includes('position')?' ORDER BY position':''}`).bind(workspace))
  ]);
  const row=result[0].results[0];
  if(!row?.root_json) return {state:null,revision:0,storage:'d1'};
  return {state:rebuildState(JSON.parse(row.root_json),Object.fromEntries(names.map((t,i)=>[t,result[i+1].results]))),revision:row.revision,updatedAt:row.updated_at,storage:'d1'};
}
export async function writeState(db, workspace, state, expectedRevision, reason='update') {
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0) throw new InputError('Muat data terbaru sebelum menyimpan (revision wajib).',428);
  const projected=projectState(workspace,state);
  const current=await db.prepare('SELECT revision FROM workspaces WHERE id=?').bind(workspace).first();
  if((current?.revision||0)!==expectedRevision) throw new InputError('Data diubah perangkat lain. Unduh draf lokal sebelum memuat data terbaru.',409);
  const next=expectedRevision+1, now=new Date().toISOString(), raw=json(state), chunks=[];
  for(let offset=0;offset<raw.length;offset+=100_000) chunks.push(raw.slice(offset,offset+100_000));
  const stmts=[
    db.prepare('INSERT OR IGNORE INTO workspaces(id) VALUES(?)').bind(workspace),
    // Unique revision insertion is the transaction gate: concurrent stale writes roll back in full.
    db.prepare('INSERT INTO state_revisions(workspace_id,revision,saved_at,reason) VALUES(?,?,?,?)').bind(workspace,next,now,reason),
    ...chunks.map((s,i)=>db.prepare('INSERT INTO revision_chunks(workspace_id,revision,position,data) VALUES(?,?,?,?)').bind(workspace,next,i,s)),
    db.prepare('DELETE FROM departures WHERE workspace_id=?').bind(workspace),
    db.prepare('DELETE FROM users WHERE workspace_id=?').bind(workspace),
  ];
  for(const [table,columns] of Object.entries(TABLES)) {
    if(!projected.rows[table].length) continue;
    stmts.push(db.prepare(`INSERT INTO ${table}(${columns.join(',')}) SELECT ${columns.map((_,i)=>`json_extract(value,'$[${i}]')`).join(',')} FROM json_each(?)`).bind(json(projected.rows[table])));
  }
  stmts.push(db.prepare('UPDATE workspaces SET root_json=?,revision=?,updated_at=? WHERE id=?').bind(json(projected.root),next,now,workspace));
  // Retain thirty recent snapshots plus the first import snapshot.
  stmts.push(db.prepare('DELETE FROM state_revisions WHERE workspace_id=? AND revision>1 AND revision<=?').bind(workspace,next-30));
  try { await db.batch(stmts); }
  catch(error) {
    if(/UNIQUE constraint failed: state_revisions/.test(error.message)) throw new InputError('Konflik pembaruan. Draf lokal tetap tersedia; muat data terbaru setelah mengunduh draf.',409);
    throw error;
  }
  return {ok:true,revision:next,savedAt:now,storage:'d1'};
}
