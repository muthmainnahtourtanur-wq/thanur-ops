import {readFileSync} from 'node:fs';
const path=process.argv[2]||'wrangler.toml';
const config=readFileSync(path,'utf8');
if (/^\s*(?:npm|npx)\s+/m.test(config)) throw new Error(`${path}: perintah npm/npx harus dijalankan di Terminal atau Build command, bukan di dalam TOML.`);
for(const [section,field,pattern] of [
  ['kv_namespaces','id',/^[a-f0-9]{32}$/i],
  ['d1_databases','database_id',/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i]
]) {
 const blocks=config.split(/(?=^\[\[)/m).filter(block=>block.startsWith(`[[${section}]]`));
 for(const block of blocks){
  const value=block.match(new RegExp(`^${field}\\s*=\\s*["']([^"']+)["']`,'m'))?.[1];
  if(!value||!pattern.test(value)) throw new Error(`${path}: ${section}.${field} tidak valid. Gunakan ID resource Cloudflare asli, bukan placeholder.`);
 }
}
