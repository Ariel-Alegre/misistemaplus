import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=mkdtempSync(join(tmpdir(),'msp-'))
const bin='C:/Program Files/PostgreSQL/17/bin/'
const pw=randomBytes(32).toString('hex')
const data=join(dir,'db')
const run=(name,...args)=>execFileSync(bin+name+'.exe',args,{stdio:'inherit'})
writeFileSync(join(dir,'pw'),pw)
run('initdb','-D',data,'-U','postgres','-A','scram-sha-256','--pwfile='+join(dir,'pw'),'-E','UTF8','--locale=C')
run('pg_ctl','-D',data,'-l',join(dir,'log'),'-o','-p 55432 -h 127.0.0.1','-w','start')
try{
 const env={...process.env,DATABASE_URL:'postgresql://postgres:'+pw+'@127.0.0.1:55432/postgres',PORT:'3301',CORS_ORIGINS:'http://localhost:5174',STORAGE_DRIVER:'local',STORAGE_PATH:join(dir,'uploads'),AWS_S3_BUCKET_NAME:''}
 for(const script of ['migrate.ts','seed.ts','../tests/integration.ts']){
 execFileSync(process.execPath,['--import','tsx',script],{cwd:'server',env,stdio:'inherit'})
 }
 if(process.argv.includes('--browser')){
 const {spawn}=await import('node:child_process')
 const server=spawn(process.execPath,['--import','tsx','src.ts'],{cwd:'server',env,stdio:'inherit'})
 const client=spawn(process.execPath,['../node_modules/vite/bin/vite.js','--port','5174','--strictPort'],{cwd:'client',env:{...env,VITE_API_URL:'http://localhost:3301',VITE_SOCKET_URL:'http://localhost:3301'},stdio:'inherit'})
 try{
 await new Promise(resolve=>setTimeout(resolve,5000))
 execFileSync(process.execPath,['tests/browser.mjs'],{stdio:'inherit'})
 }finally{server.kill();client.kill()}
 }
}finally{run('pg_ctl','-D',data,'-w','stop')}

