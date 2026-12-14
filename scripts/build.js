import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs';
const config=readFileSync('wrangler.toml','utf8');
if(/REPLACE_WITH|ISI_DENGAN|^\s*(npm|npx)\s+/m.test(config))throw new Error('Konfigurasi database tidak valid.');
mkdirSync('dist',{recursive:true});
let html=readFileSync('index.html','utf8');
html=html.replace(/<script\b(?=[^>]*data-bard-client-injected="true")[^>]*>[\s\S]*?<\/script>/gi,'');
writeFileSync('dist/index.html',html);
for(const file of ['cloud-client.js','_headers','_redirects'])copyFileSync(file,`dist/${file}`);
// Only assets are public. SQL, backups, source, and credentials stay outside dist.
