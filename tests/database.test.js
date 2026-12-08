import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {projectState,readState,writeState} from '../lib/database.js';
import '../database-sync.js';
function database(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(readFileSync(new URL('../migrations/0001_integrated_database.sql',import.meta.url),'utf8'));
 const db={sql,prepare(query){return {args:[],bind(...args){this.args=args;return this;},async first(){return sql.prepare(query).get(...this.args)||null;},query};},async batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(s=>({results:sql.prepare(s.query).all(...s.args)}));sql.exec('COMMIT');return result;}catch(e){sql.exec('ROLLBACK');throw e;}}};return db;
}
function fixture(){return {users:[{id:'u1',username:'petugas',role:'Super Admin'}],batches:[{id:'d1',title:'Kloter Uji',departureDate:'2026-12-10',jamaah:[{id:'j1',nama:'Jamaah Uji',paspor:'TEST001',hadir:true,lastScanLocation:'Bandara',docs:{pasporScan:true,pasporHal1Url:'data:image/jpeg;base64,dGVzdA=='},baggageTags:[{tagId:'TEST001-KB1',type:'Koper',history:[{location:'Bandara',status:'SCAN'}]}]}],busGroups:[{id:'b1',memberIds:['j1']}],rooms:{madinah:[{id:'r1',capacity:2,occupantIds:['j1']}],makkah:[]},scanLogs:[{code:'TEST001-KB1',status:'SCAN'}]}],googleDrive:{files:{d1:[{id:'f1',name:'uji.pdf',dataUrl:'data:application/pdf;base64,dGVzdA=='}]}},securitySettings:{sessionTimeoutMinutes:60},authLogs:[]};}
test('all integrated tables reconstruct documents, attendance, rooms, bags and unknown fields',async()=>{
 const db=database(),state=fixture();state.batches[0].extra={keep:'yes'};
 assert.deepEqual(await readState(db,'travel'),{state:null,revision:0,storage:'d1'});
 await writeState(db,'travel',state,0);assert.deepEqual((await readState(db,'travel')).state,state);
 assert.equal(db.sql.prepare('SELECT COUNT(*) n FROM room_members').get().n,1);
 assert.equal(db.sql.prepare('SELECT name,passport FROM jamaah').get().passport,'TEST001');
 assert.equal(db.sql.prepare('PRAGMA foreign_key_check').all().length,0);
});
test('updates remain joined and snapshots preserve prior values',async()=>{
 const db=database(),state=fixture();await writeState(db,'travel',state,0);
 state.batches[0].jamaah[0].nama='Nama Baru';state.batches[0].jamaah[0].hadir=false;
 await writeState(db,'travel',state,1);const read=await readState(db,'travel');
 assert.equal(read.state.batches[0].jamaah[0].nama,'Nama Baru');assert.equal(read.state.batches[0].jamaah[0].hadir,false);
 const backup=db.sql.prepare('SELECT data FROM revision_chunks WHERE revision=1 ORDER BY position').all().map(r=>r.data).join('');
 assert.equal(JSON.parse(backup).batches[0].jamaah[0].nama,'Jamaah Uji');
});
test('concurrent stale writers cannot overwrite each other',async()=>{
 const db=database();await writeState(db,'travel',fixture(),0);
 const a=fixture(),b=fixture();a.batches[0].title='A';b.batches[0].title='B';
 const writes=await Promise.allSettled([writeState(db,'travel',a,1),writeState(db,'travel',b,1)]);
 assert.equal(writes.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(writes.find(r=>r.status==='rejected').reason.status,409);
 assert.equal((await readState(db,'travel')).revision,2);
});
test('foreign keys and validation reject orphan, duplicate, overcapacity and wrong-city assignments',async()=>{
 for(const change of [s=>s.batches[0].busGroups[0].memberIds.push('missing'),s=>s.batches[0].rooms.madinah[0].capacity=0,s=>s.batches[0].busGroups.push({id:'b2',memberIds:['j1']}),s=>s.batches[0].rooms.madinah.push({id:'r2',capacity:1,occupantIds:['j1']})]){
  const state=fixture();change(state);assert.throws(()=>projectState('travel',state));
 }
 const db=database();await writeState(db,'travel',fixture(),0);
 assert.throws(()=>db.sql.prepare("INSERT INTO bus_members VALUES('travel','d1','b1','missing',2)").run(),/FOREIGN KEY/);
 assert.equal((await readState(db,'other-travel')).state,null);
});
test('transaction failure leaves revision and every table unchanged',async()=>{
 const db=database();await writeState(db,'travel',fixture(),0);
 db.sql.exec("CREATE TRIGGER reject_update BEFORE INSERT ON rooms BEGIN SELECT RAISE(ABORT,'test failure'); END");
 await assert.rejects(writeState(db,'travel',fixture(),1),/test failure/);
 assert.equal((await readState(db,'travel')).revision,1);assert.equal(db.sql.prepare('SELECT COUNT(*) n FROM state_revisions').get().n,1);
});
test('device session is not propagated as shared authentication',()=>{
 const state=fixture();state.isAuthenticated=true;state.activeUserId='u1';state.cloudflare={apiToken:'local-only'};
 const {root}=projectState('travel',state);assert.equal(root.isAuthenticated,undefined);assert.equal(root.cloudflare,undefined);
});
function sync(options={}){
 const values=new Map();let local=fixture();const calls=[];
 const client=new globalThis.TanurDatabaseSync({endpoint:()=>'/api/state',getState:()=>local,applyState:s=>{local=s;},status:(...s)=>calls.push(s),storage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},...options});
 return {client,calls,getLocal:()=>local};
}
test('polling cannot discard an unsaved draft or overwrite edits made during fetch',async()=>{
 let finish;const {client,getLocal}=sync({fetcher:()=>new Promise(r=>{finish=r;})});
 const request=client.pull();client.markDirty();finish(Response.json({revision:7,state:{batches:[]}}));await request;
 assert.equal(getLocal().batches.length,1);assert.equal(client.dirty,true);assert.equal(await client.pull(),false);
});
test('stale save blocks retry and keeps draft until explicit reload',async()=>{
 const {client,getLocal}=sync({fetcher:async()=>Response.json({error:'Conflict'},{status:409})});client.revision=1;client.markDirty();
 await assert.rejects(client.push());assert.equal(client.blocked,true);assert.equal(client.dirty,true);assert.equal(getLocal().batches.length,1);assert.equal(await client.push(),false);
});
test('edits during an in-flight save remain dirty for the next save',async()=>{
 let finish;const {client}=sync({fetcher:()=>new Promise(r=>finish=r)});client.revision=1;client.markDirty();
 const save=client.push();client.markDirty();finish(Response.json({revision:2}));await save;assert.equal(client.revision,2);assert.equal(client.dirty,true);
});
test('native fetch is called with the global receiver required by browsers',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async function(){assert.equal(this,globalThis);return Response.json({state:null,revision:0});};
 try {const {client}=sync();assert.equal(await client.pull(),true);}finally{globalThis.fetch=original;}
});
