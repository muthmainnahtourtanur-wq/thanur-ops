import {copyFileSync,mkdirSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
for(const file of ['index.html','database-sync.js']) copyFileSync(file,`dist/${file}`);
