import {config,db,rows} from './db'
import bcrypt from 'bcryptjs'
import {randomUUID} from 'node:crypto'
import {apply,empty,operation} from '../packages/modules/celulares/index'
if(process.env.NODE_ENV!=='development')throw Error('Solo desarrollo')
await rows("INSERT INTO users(email,hash,role) VALUES($1,$2,'ROOT') ON CONFLICT DO NOTHING",config.ROOT_EMAIL.toLowerCase(),await bcrypt.hash(config.ROOT_PASSWORD,12))
const hash=await bcrypt.hash(config.ROOT_PASSWORD,12)
await db.transaction(async transaction=>{
 for(const mode of ['Cloud','Desktop']){
 const email=mode.toLowerCase()+'@misistemaplus.test'
 const [users]=await db.query('SELECT id FROM users WHERE email=$1',{bind:[email],transaction})
 if(users.length)continue
 const business=randomUUID()
 await db.query("INSERT INTO businesses(id,name,mode,license) VALUES($1,$2,$3,'permanent')",{bind:[business,'Demo '+mode,mode],transaction})
 await db.query("INSERT INTO users(email,hash,role,business,reset) VALUES($1,$2,'PROPIETARIO',$3,false)",{bind:[email,hash,business],transaction})
 if(mode==='Desktop')continue
 let state=empty()
 function add(type:string,data:object){
 const id=randomUUID()
 state=apply(state,operation.parse({id,command:{type,data}}))
 return id
 }
 const customer=add('customer',{name:'Luz Demo',phone:'5491100000000'})
 const supplier=add('supplier',{name:'Distribuidora Demo',phone:'5491100000001'})
 const phone=(n:number)=>({name:'Demo '+n,category:'Celulares',phone:{brand:'Demo',model:String(n),imei:String(n).padStart(15,'0'),condition:n===1?'Nuevo':'Usado'},price:30000000,cost:18000000,currency:'ARS',quantity:1})
 const first=add('product',phone(1))
 const second=add('product',phone(2))
 add('product',{name:'Funda',category:'Accesorios',price:400000,cost:200000,quantity:20,currency:'ARS',supplier,paid:1000000})
 add('reserve',{customer,product:second,deposit:1000000,until:new Date(Date.now()+604800000).toISOString().slice(0,10)})
 add('repair',{customer,device:'Demo',problem:'Pantalla',price:2000000,cost:1000000,deposit:500000,currency:'ARS'})
 const sale={customer,rate:1000,currency:'ARS',payments:[{amount:20000000,method:'Efectivo',currency:'ARS'}]}
 add('trade',{...sale,items:[{id:first,quantity:1}],received:phone(3),valuation:10000000,repairs:1000000})
 add('sale',{...sale,items:[{id:state.products[2].id,quantity:1}],payments:[{amount:400000,method:'Efectivo',currency:'ARS'}]})
 await db.query('INSERT INTO commercial VALUES($1,$2)',{bind:[business,JSON.stringify(state)],transaction})
 }
})
await db.close()
