import {readFileSync,writeFileSync}from'node:fs';import {createHash}from'node:crypto';
import {convertLegacy}from'./convert-legacy.js';import {splitText}from'../lib/common.js';
import {project,TABLES}from'../lib/store.js';
const [source,output,actor='cloud-admin']=process.argv.slice(2);if(!source||!output)throw new Error('Usage: node scripts/prepare-import.js legacy.json import.sql [actor-id]');
const data=JSON.parse(readFileSync(source,'utf8'));
const payload=Array.isArray(data)?JSON.parse(data[0].results[0].payload):data;
const old=payload.state||payload;if(!Array.isArray(old.batches)||!old.batches.length)throw new Error('Sumber impor tidak memiliki kloter.');
const defaults=JSON.parse(readFileSync('database/initial_backup.json','utf8')).state;
const {state,raw,rows}=project(convertLegacy(old,defaults));const quote=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";
const now=new Date().toISOString(),checksum=createHash('sha256').update(raw).digest('hex');
// Fail before importing if a cloud state is already present. Never overwrite active state.
const sql=[`INSERT INTO ops_revisions(revision,mutation_id,actor_id,saved_at,checksum) VALUES(1,'legacy-import-20261214',${quote(actor)},${quote(now)},${quote(checksum)});`];
for(const [i,part]of splitText(raw).entries())sql.push(`INSERT INTO ops_chunks VALUES(1,${i},${quote(part)});`);
for(const [table,cols]of Object.entries(TABLES))for(const row of rows[table])sql.push(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${row.map(quote).join(',')});`);
sql.push(`UPDATE ops_meta SET revision=1,updated_at=${quote(now)} WHERE id=1;`,`INSERT INTO ops_events(id,actor_id,actor_label,module,detail,created_at) VALUES('migration-20261214',${quote(actor)},'Migrasi data lama','Database','Migrasi mempertahankan kloter dan jamaah lama',${quote(now)});`);
writeFileSync(output,sql.join('\n'),{mode:0o600});console.log('Prepared import:',{batches:state.batches.length,pilgrims:rows.ops_pilgrims.length,baggage:rows.ops_baggage.length,rooms:rows.ops_rooms.length});
