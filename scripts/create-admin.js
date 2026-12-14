import {randomBytes}from'node:crypto';import{writeFileSync}from'node:fs';import{spawnSync}from'node:child_process';import{passwordHash,MODULES}from'../lib/auth.js';
const remote=process.argv.includes('--remote'),password=randomBytes(24).toString('base64url'),hash=await passwordHash(password),quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const sql=`INSERT INTO ops_accounts(id,username,name,role,allowed_json,password_hash) SELECT 'cloud-admin','admin','Admin Operasional','Super Admin',${quote(JSON.stringify(MODULES))},${quote(hash)} WHERE NOT EXISTS(SELECT 1 FROM ops_accounts) RETURNING id;`;
const command=process.env.TANUR_WRANGLER||'npx',args=[...(process.env.TANUR_WRANGLER?[]:['wrangler']),'d1','execute','DB',remote?'--remote':'--local','--json','--command',sql];
const result=spawnSync(command,args,{encoding:'utf8'});if(result.status!==0)throw new Error('Gagal membuat akun awal. Periksa autentikasi Wrangler dan migrasi D1.');
if(!/"id":\s*"cloud-admin"/.test(result.stdout)){console.log('Akun server sudah ada; tidak mengubah password.');process.exit(0);}
const file=remote?'admin-access.txt':'admin-access.local.txt';writeFileSync(file,`URL: ${remote?'https://tanur-ops.pages.dev/':'http://127.0.0.1:8792/'}\nUsername: admin\nPassword: ${password}\n`,{mode:0o600});console.log(`Akun awal dibuat; kredensial disimpan privat pada ${file}.`);
