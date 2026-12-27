import assert from 'node:assert/strict'
import {config,db} from '../server/db'
import {spawn} from 'node:child_process'
import {randomUUID,verify} from 'node:crypto'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
const child=spawn(process.execPath,['--import','tsx','src.ts'],{stdio:'inherit'})
let token=''
async function call(path:string,body?:object,status=200,method=body?'POST':'GET'){
 const res=await fetch('http://127.0.0.1:3301'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.equal(res.status,status,path)
 return status===200||status===201?res.json():null
}
try{
 for(let n=0;n<160;n++){
 try{await call('/health');break}catch(error){
 if(n===159||child.exitCode!==null)throw error
 await new Promise(resolve=>setTimeout(resolve,250))
 }
 }
 const login=(email:string,password:string)=>call('/auth/login',{email,password})
 token=(await login(config.ROOT_EMAIL,config.ROOT_PASSWORD)).access
 await call('/root/businesses',undefined,403)
 const password='Cambio-inicial-2026'
 await call('/auth/password',{password},204)
 token=(await login(config.ROOT_EMAIL,password)).access
 const root=token
 const email='demo@example.test'
 const input={email,name:'Demo',license:'trial',mode:'Cloud',industry:'CELULARES',password:'123456'}
 await call('/root/businesses',{...input,password:'12345'},400)
 await call('/root/businesses',{...input,industry:'OTRO'},400)
 const grant=await call('/root/businesses',input,201)
 assert.equal(grant.password,undefined)
 assert.equal((await call('/root/businesses')).find((b:{id:string})=>b.id===grant.id).industry,'CELULARES')
 const payment={id:randomUUID(),business:grant.id,amount:2000000,currency:'ARS',method:'Transferencia',paid:'2026-12-27'}
 await call('/root/payments',payment,201)
 await call('/root/payments',payment,409)
 assert.equal((await call('/root/payments')).length,1)
 const initial=await login(email,input.password)
 assert.equal(initial.reset,false)
 token=initial.access
 await call('/shop')
 await call('/auth/password',{password},204)
 const [updated]=await db.query("SELECT reset FROM users WHERE email=$1",{bind:[email]})
 assert.equal((updated[0] as {reset:boolean}).reset,false)
 token=(await login(email,password)).access
 await call('/root/businesses',undefined,403)
 const owner=token
 const persistent=await call('/auth/login',{email,password,persistent:true})
 const [sessions]=await db.query('SELECT expires FROM sessions WHERE refresh=$1',{bind:[(await import('node:crypto')).createHash('sha256').update(persistent.refresh).digest('hex')]})
 assert.equal((sessions[0] as {expires:null}).expires,null)
 const renewed=await call('/auth/refresh',{refresh:persistent.refresh})
 token=renewed.access
 await call('/shop')
 await call('/auth/logout',{refresh:renewed.refresh},204)
 await call('/auth/refresh',{refresh:renewed.refresh},401)
 token=owner
 const operation={id:randomUUID(),command:{type:'customer',data:{name:'Ana',phone:'123'}}}
 await Promise.all([call('/shop',operation),call('/shop',operation)])
 assert.equal((await call('/shop')).customers.length,1)
 const staffEmail='staff@example.test'
 const staff=await call('/shop/staff',{email:staffEmail,role:'VENDEDOR'})
 const product={id:randomUUID(),command:{type:'product',data:{name:'Funda',category:'Accesorios',quantity:1,cost:100,price:200,currency:'ARS'}}}
 const image=await sharp({create:{width:20,height:20,channels:3,background:'blue'}}).png().toBuffer()
 async function upload(bytes:Uint8Array,operation:object){
 const form=new FormData()
 form.append('operation',JSON.stringify(operation))
 form.append('photos',new Blob([new Uint8Array(bytes)],{type:'image/png'}),'foto.png')
 return fetch('http://127.0.0.1:3301/shop',{method:'POST',headers:{Authorization:'Bearer '+token},body:form})
 }
 assert.equal((await upload(Buffer.from('invalid'),product)).status,409)
 const saved=await upload(image,product)
 assert.equal(saved.status,200)
 const photo=(await saved.json()).products[0].photos[0]
 const privatePhoto=()=>fetch('http://127.0.0.1:3301/shop/photos/'+photo,{headers:{Authorization:'Bearer '+token}})
 assert.equal((await privatePhoto()).headers.get('content-type'),'image/webp')
 const catalog={enabled:true,slug:'demo-fotos',products:[product.id],prices:true,whatsapp:'5491100000000'}
 const publicPhoto=()=>fetch('http://127.0.0.1:3301/store/demo-fotos/photos/'+photo)
 assert.equal((await publicPhoto()).status,404)
 await call('/shop',{id:randomUUID(),command:{type:'catalog',data:catalog}})
 assert.equal((await publicPhoto()).status,200)
 await call('/shop',{id:randomUUID(),command:{type:'catalog',data:{...catalog,enabled:false}}})
 assert.equal((await publicPhoto()).status,404)
 const more=await upload(image,{id:randomUUID(),command:{type:'photos',data:{kind:'product',target:product.id}}})
 assert.equal((await more.json()).products[0].photos.length,2)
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
 const account=await login(email,grant.password)
 assert.equal(account.reset,false)
 token=account.access
 }
 await create('Cloud')
 assert.equal((await privatePhoto()).status,404)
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
