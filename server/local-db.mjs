import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {resolve,join} from 'node:path'
import {parseEnv} from 'node:util'
const dir=resolve('.local-postgres')
const bin=process.env.MSP_PG_BIN??'C:/Program Files/PostgreSQL/17/bin'
const db=join(dir,'data')
const pwFile=join(dir,'password')
const run=(name,...args)=>execFileSync(join(bin,name+'.exe'),args,{stdio:'inherit'})
if(process.argv[2]==='stop'){
 run('pg_ctl','-D',db,'-w','stop')
 process.exit()
}
const env=readFileSync('.env','utf8')
const config=parseEnv(env)
if(config.NODE_ENV!=='development')throw Error('Solo desarrollo')
mkdirSync(dir,{recursive:true})
if(!existsSync(pwFile))writeFileSync(pwFile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})
const url='postgresql://postgres:'+readFileSync(pwFile,'utf8')+'@127.0.0.1:55433/postgres'
if(![url,'postgresql://postgres:postgres@localhost:5432/misistemaplus'].includes(config.DATABASE_URL))throw Error('DATABASE_URL personalizada')
if(!existsSync(join(db,'PG_VERSION')))run('initdb','-D',db,'-U','postgres','-A','scram-sha-256','--pwfile='+pwFile,'-E','UTF8','--locale=C')
if(!existsSync(join(db,'postmaster.pid')))run('pg_ctl','-D',db,'-l',join(dir,'log'),'-o','-p 55433 -h 127.0.0.1','-w','start')
if(config.DATABASE_URL!==url)writeFileSync('.env',env.replace(/^DATABASE_URL=.*$/m,'DATABASE_URL='+url))

