// Generates an append-only import. Fails if the workspace already exists.
import {readFileSync,writeFileSync} from 'node:fs';
import {projectState,TABLES} from '../lib/database.js';
const [source,workspace,output]=process.argv.slice(2);
if(!source||!workspace||!output)throw new Error('Usage: node scripts/import-legacy.js backup.json room output.sql');
const payload=JSON.parse(readFileSync(source,'utf8')),state=payload.state;
if(!state) { console.log('Room kosong; tidak ada data untuk diimpor.');process.exit(0); }
const {root,rows}=projectState(workspace,state);
const q=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";
const raw=JSON.stringify(state),now=new Date().toISOString();
const sql=[`INSERT INTO workspaces(id,root_json,revision,updated_at) VALUES(${q(workspace)},${q(JSON.stringify(root))},1,${q(now)});`,
`INSERT INTO state_revisions VALUES(${q(workspace)},1,${q(now)},'migration-kv');`];
for(let i=0;i<raw.length;i+=100000) sql.push(`INSERT INTO revision_chunks VALUES(${q(workspace)},1,${i/100000},${q(raw.slice(i,i+100000))});`);
for(const [table,columns]of Object.entries(TABLES)) for(const row of rows[table])sql.push(`INSERT INTO ${table}(${columns.join(',')}) VALUES(${row.map(q).join(',')});`);
writeFileSync(output,sql.join('\n'),{mode:0o600});
console.log('SQL migrasi dibuat; tabel berisi:',Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,v.length])));
