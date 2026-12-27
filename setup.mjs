import {randomBytes,generateKeyPairSync} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {parseEnv as parse} from 'node:util'
const path='server/.env'
let env=readFileSync(path,'utf8')
const current=parse(env)
const secret=()=>randomBytes(32).toString('base64url')
const values={JWT_SECRET:secret(),JWT_REFRESH_SECRET:secret(),ROOT_EMAIL:'root@misistemaplus.test',ROOT_PASSWORD:secret(),LICENSE_PRIVATE_KEY_PATH:'./private.pem',LICENSE_PUBLIC_KEY_PATH:'./public.pem'}
if(!current.LICENSE_PRIVATE_KEY_PATH && !current.LICENSE_PUBLIC_KEY_PATH){
 const keys=generateKeyPairSync('ed25519')
 for(const [name,key,type] of [['private',keys.privateKey,'pkcs8'],['public',keys.publicKey,'spki']]){
  const file='server/'+name+'.pem'
  if(existsSync(file))throw Error('Revisá las claves existentes')
  writeFileSync(file,key.export({type,format:'pem'}),{flag:'wx',mode:0o600})
 }
}
for(const [name,value] of Object.entries(values))if(!current[name])env=env.replace(new RegExp('^'+name+'=$','m'),name+'='+value)
if(env!==readFileSync(path,'utf8'))writeFileSync(path,env)

