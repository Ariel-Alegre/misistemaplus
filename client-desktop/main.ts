import {app,BrowserWindow,ipcMain,safeStorage,dialog} from 'electron'
import {PGlite} from '@electric-sql/pglite'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {verifyLicense} from '../packages/modules/core/index'
import {join} from 'node:path'
import {readFileSync,writeFileSync,existsSync,mkdirSync,readdirSync,unlinkSync} from 'node:fs'
import express from 'express'
import bcrypt from 'bcryptjs'
import {z} from 'zod'
import {apply,empty,operation,State} from '../packages/modules/celulares/index'
import {io} from 'socket.io-client'
const remote=process.env.MSP_REMOTE!
const publicKey=process.env.MSP_PUBLIC!
const directory=app.getPath('userData')
const file=join(directory,'activation.bin')
 const sessionFile=join(directory,'session.bin')
const secret=randomBytes(32).toString('hex')
const local=express()
const credentials=z.object({email:z.string().email(),password:z.string().min(6).max(72)})
type Activation={device:string,email:string,hash:string,payload:string,signature:string,suspended?:boolean}
let activation:Activation|undefined
let logged=false
let window:BrowserWindow
let socket:ReturnType<typeof io>|undefined
function validate(a:Activation){
 if(a.suspended)throw Error('Acceso suspendido. Se requiere una nueva activación')
 return verifyLicense(a,publicKey)
}
function suspend(){
 if(existsSync(sessionFile))unlinkSync(sessionFile)
 if(activation)save({...activation,suspended:true})
 logged=false
 window.reload()
}
async function syncLicense(){
 const current=activation
 if(!current||current.suspended||!logged)return
 const {payload,signature}=current
 const response=await fetch(remote+'/license/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,signature}),signal:AbortSignal.timeout(5000)}).catch(()=>null)
 if(!response||current!==activation)return
 if(response.status===403){suspend();return}
 if(!response.ok)return
 const next={...current,...await response.json()}
 validate(next)
 if(current===activation)save(next)
}
function save(a:Activation){
 writeFileSync(file,safeStorage.encryptString(JSON.stringify(a)))
 activation=a
}
let initialToken=''
async function login(input:unknown){
 const {email,password}=credentials.parse(input)
 const prior=activation
 const response=await fetch(remote+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,persistent:true}),signal:AbortSignal.timeout(5000)}).catch(()=>null)
 if(!response||response.status>=500){
 if(!prior||email!==prior.email||!await bcrypt.compare(password,prior.hash))throw Error('Se requiere activación en línea')
 validate(prior)
 writeFileSync(sessionFile,safeStorage.encryptString(JSON.stringify({device:prior.device})))
 return
 }
 if(!response.ok)throw Error('Acceso rechazado')
 const auth=await response.json()
 if(auth.reset){initialToken=auth.access;return 'reset'}
 const device=prior?.device??randomUUID()
 const result=await fetch(remote+'/shop/activate',{method:'POST',body:JSON.stringify({device}),headers:{Authorization:'Bearer '+auth.access,'Content-Type':'application/json'}})
 if(!result.ok)throw Error('Activación rechazada')
 const next={...await result.json(),email,device,hash:await bcrypt.hash(password,12)}
 if(prior&&JSON.parse(prior.payload).business!==validate(next).business)throw Error('Esta instalación pertenece a otro negocio')
 validate(next)
 save(next)
 writeFileSync(sessionFile,safeStorage.encryptString(JSON.stringify({device,refresh:auth.refresh})))
 connect(auth.access)
}
function connect(access:string){
 socket?.disconnect()
 socket=io(process.env.MSP_SOCKET!,{path:process.env.MSP_SOCKET_PATH,auth:{token:access}})
 socket.on('license:suspended',suspend)
 socket.on('license:renewed',()=>syncLicense().catch(()=>undefined))
 socket.on('connect',()=>syncLicense().catch(()=>undefined))
 socket.on('disconnect',reason=>{
 if(reason==='io server disconnect'){logged=false;window.reload()}
 })
}
async function start(){
 setInterval(()=>syncLicense().catch(()=>undefined),60000)
 if(!safeStorage.isEncryptionAvailable())throw Error('Almacenamiento seguro no disponible')
 if(existsSync(file))activation=JSON.parse(safeStorage.decryptString(readFileSync(file)))
 const db=new PGlite(join(directory,'data'))
 await db.exec('CREATE TABLE IF NOT EXISTS shop(business uuid PRIMARY KEY,data jsonb NOT NULL); CREATE TABLE IF NOT EXISTS ops(business uuid,id uuid,PRIMARY KEY(business,id))')
 local.use(express.json({limit:'32kb'}))
 local.post('/operation',async(req,res)=>{
 if(req.get('Authorization')!==secret||!logged||!activation)return res.sendStatus(401)
 const {business}=validate(activation)
 const result=await db.transaction(async tx=>{
 const current=(await tx.query<{data:State}>('SELECT data FROM shop WHERE business=$1',[business])).rows[0]?.data??empty()
 if(!req.body)return current
 const op=operation.parse(req.body)
 if(!(await tx.query('INSERT INTO ops VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id',[business,op.id])).rows.length)return current
 const data=apply(current,op)
 await tx.query('INSERT INTO shop VALUES($1,$2) ON CONFLICT(business) DO UPDATE SET data=excluded.data',[business,JSON.stringify(data)])
 return data
 })
 res.json(result)
 })
 local.use((error:Error,_req:express.Request,res:express.Response,next:express.NextFunction)=>{
 if(res.headersSent)return next(error)
 res.status(409).json({message:error.message})
 })
 const server=local.listen(0,'127.0.0.1')
 await new Promise<void>(resolve=>server.once('listening',resolve))
 const address=server.address()
 if(!address||typeof address==='string')throw Error('Error local')
 const request=async(body?:unknown)=>{
 const res=await fetch('http://127.0.0.1:'+address.port+'/operation',{method:'POST',headers:{Authorization:secret,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)throw Error((await res.json()).message)
 return res.json()
 }
 async function backup(path:string){
 const business=validate(activation!).business
 const contents=await db.transaction(async tx=>{
 const data=(await tx.query<{data:State}>('SELECT data FROM shop WHERE business=$1',[business])).rows[0]?.data??empty()
 const ops=(await tx.query('SELECT id FROM ops WHERE business=$1',[business])).rows
 return JSON.stringify({business,data,ops})
 })
 writeFileSync(path,safeStorage.encryptString(JSON.stringify({contents,hash:createHash('sha256').update(contents).digest('hex')})))
 }
 const folder=join(directory,'backups')
 mkdirSync(folder,{recursive:true})
 const settings=join(directory,'backup-hours')
 const hours=()=>existsSync(settings)?Number(readFileSync(settings,'utf8')):24
 const history=()=>readdirSync(folder).filter(name=>/^\d+\.msp$/.test(name)).sort().reverse()
 async function automatic(){
 if(!logged||!hours())return
 const latest=Number(history()[0]?.split('.')[0]??0)
 if(Date.now()-latest>=hours()*3600000)await backup(join(folder,Date.now()+'.msp'))
 }
 setInterval(()=>automatic().catch(error=>dialog.showErrorBox('Copia automática',String(error))),60000)
 const handlers={
 resume:async()=>{
 if(!activation||activation.suspended||!existsSync(sessionFile))return null
 const saved=JSON.parse(safeStorage.decryptString(readFileSync(sessionFile)))
 if(saved.device!==activation.device)return null
 try{validate(activation)}catch{return null}
 if(saved.refresh){
 const res=await fetch(remote+'/auth/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh:saved.refresh}),signal:AbortSignal.timeout(5000)}).catch(()=>null)
 if(res?.status===401||res?.status===403){unlinkSync(sessionFile);return null}
 if(res?.ok)connect((await res.json()).access)
 }
 logged=true
 return request()
 },
 login:async(body:unknown)=>{if(await login(body)==='reset')return 'reset';logged=true;return request()},
 password:async(body:unknown)=>{
 if(!initialToken)throw Error('Iniciá sesión')
 const password=z.string().min(12).max(72).parse(body)
 const res=await fetch(remote+'/auth/password',{method:'POST',headers:{Authorization:'Bearer '+initialToken,'Content-Type':'application/json'},body:JSON.stringify({password})})
 if(!res.ok)throw Error('No se pudo cambiar la contraseña')
 initialToken=''
 },
 logout:async()=>{
 logged=false;socket?.disconnect()
 if(!existsSync(sessionFile))return
 const {refresh}=JSON.parse(safeStorage.decryptString(readFileSync(sessionFile)))
 unlinkSync(sessionFile)
 if(refresh)await fetch(remote+'/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh}),signal:AbortSignal.timeout(5000)}).catch(()=>null)
 },
 read:()=>request(),write:(body:unknown)=>request(operation.parse(body)),
 backups:async(value:unknown)=>{
 if(value!==undefined)writeFileSync(settings,String(z.number().int().min(0).max(720).parse(value)))
 await automatic()
 return {hours:hours(),history:history().map(name=>new Date(Number(name.split('.')[0])).toLocaleString('es-AR')),folder}
 },
 backup:async()=>{
 const {filePath}=await dialog.showSaveDialog(window,{defaultPath:'MiSistemaPlus.msp'})
 if(filePath)await backup(filePath)
 },
 restore:async()=>{
 const {filePaths}=await dialog.showOpenDialog(window,{properties:['openFile']})
 if(!filePaths.length)return request()
 const {contents,hash}=JSON.parse(safeStorage.decryptString(readFileSync(filePaths[0])))
 const {business,data,ops}=JSON.parse(contents)
 if(hash!==createHash('sha256').update(contents).digest('hex')||business!==validate(activation!).business)throw Error('Copia inválida')
 if((await dialog.showMessageBox(window,{message:'¿Restaurar esta copia?',buttons:['Cancelar','Restaurar'],defaultId:0})).response!==1)return request()
 await backup(join(directory,'previa-'+Date.now()+'.msp'))
 await db.transaction(async tx=>{
 await tx.query('INSERT INTO shop VALUES($1,$2) ON CONFLICT(business) DO UPDATE SET data=excluded.data',[business,JSON.stringify(data)])
 await tx.query('DELETE FROM ops WHERE business=$1',[business])
 for(const op of ops)await tx.query('INSERT INTO ops VALUES($1,$2)',[business,op.id])
 })
 return request()
 }}
 window=new BrowserWindow({width:1280,height:850,webPreferences:{preload:join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}})
 window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 window.webContents.on('will-navigate',event=>event.preventDefault())
 for(const [key,handler] of Object.entries(handlers))ipcMain.handle(key,(event,body)=>{
 if(event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame||!['login','password','resume'].includes(key)&&!logged)throw Error('Acceso denegado')
 return handler(body)
 })
 await window.loadFile(join(__dirname,'index.html'))
}
if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(start).catch(error=>{dialog.showErrorBox('MiSistemaPlus',String(error));app.quit()})
app.on('window-all-closed',()=>app.quit())
