import assert from 'node:assert/strict'
import {config,db} from '../server/db'
import {spawn} from 'node:child_process'
import {randomUUID,verify} from 'node:crypto'
import {readFileSync} from 'node:fs'
const child=spawn(process.execPath,['--import','tsx','src.ts'],{stdio:'inherit'})
let token=''
async function call(path:string,body?:object,status=200,method=body?'POST':'GET'){
 const res=await fetch('http://127.0.0.1:3301'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.equal(res.status,status,path)
 return status===200||status===201?res.json():null
}
try{
 for(let n=0;n<40;n++){
 try{await call('/health');break}catch{await new Promise(resolve=>setTimeout(resolve,250))}
 }
 const login=(email:string,password:string)=>call('/auth/login',{email,password})
 token=(await login(config.ROOT_EMAIL,config.ROOT_PASSWORD)).access
 await call('/root/businesses',undefined,403)
 const password='Cambio-inicial-2026'
 await call('/auth/password',{password},204)
 token=(await login(config.ROOT_EMAIL,password)).access
 const root=token
 const email='demo@example.test'
 const grant=await call('/root/businesses',{email,name:'Demo',license:'trial',mode:'Cloud'},201)
 const payment={id:randomUUID(),business:grant.id,amount:2000000,currency:'ARS',method:'Transferencia',paid:'2026-12-27'}
 await call('/root/payments',payment,201)
 await call('/root/payments',payment,409)
 assert.equal((await call('/root/payments')).length,1)
 token=(await login(email,grant.password)).access
 await call('/auth/password',{password},204)
 token=(await login(email,password)).access
 await call('/root/businesses',undefined,403)
 const owner=token
 const operation={id:randomUUID(),command:{type:'customer',data:{name:'Ana',phone:'123'}}}
 await Promise.all([call('/shop',operation),call('/shop',operation)])
 assert.equal((await call('/shop')).customers.length,1)
 const staffEmail='staff@example.test'
 const staff=await call('/shop/staff',{email:staffEmail,role:'VENDEDOR'})
 const product={id:randomUUID(),command:{type:'product',data:{name:'Funda',category:'Accesorios',quantity:1,cost:100,price:200,currency:'ARS'}}}
 await call('/shop',product)
 token=(await login(staffEmail,staff.password)).access
 await call('/auth/password',{password},204)
 token=(await login(staffEmail,password)).access
 const seller=token
 assert.equal((await call('/shop')).products[0].cost,undefined)
 await call('/shop',{...product,id:randomUUID()},403)
 await call('/shop/staff',undefined,403)
 token=owner
 const users=await call('/shop/staff')
 await call('/shop/staff/revoke',{id:users[0].id},204)
 token=seller
 await call('/shop',undefined,401)
 async function create(mode:string){
 token=root
 const email=randomUUID()+'@example.test'
 const grant=await call('/root/businesses',{email,name:'Demo',license:'permanent',mode},201)
 token=(await login(email,grant.password)).access
 await call('/auth/password',{password},204)
 token=(await login(email,password)).access
 }
 await create('Cloud')
 assert.equal((await call('/shop')).customers.length,0)
 await create('Desktop')
 await call('/shop',undefined,403)
 const device=randomUUID()
 const license=await call('/shop/activate',{device})
 assert.equal(JSON.parse(license.payload).device,device)
 assert.ok(verify(null,Buffer.from(license.payload),readFileSync(config.LICENSE_PUBLIC_KEY_PATH),Buffer.from(license.signature,'base64')))
 await call('/shop/activate',{device:randomUUID()},403)
 await call('/license/validate',license)
 token=root
 const desktop=(await call('/root/businesses')).find((item:{device:string})=>item.device===device)
 await call('/root/businesses/'+desktop.id+'/manage',{action:'device'})
 await call('/license/validate',license,403)
 token=root
 await call('/root/businesses/'+grant.id,{active:false},204,'PATCH')
 token=owner
 await call('/root/businesses',undefined,401)
 console.log('Acceso, cambio de contraseña, permisos y suspensión verificados')
}finally{child.kill();await db.close()}
