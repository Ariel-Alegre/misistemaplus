import {z} from 'zod'
const text=z.string().trim().min(1).max(200)
const money=z.number().int().min(0).max(100000000000)
const currency=z.enum(['ARS','USD'])
const id=z.string().uuid()
const optionalText=z.string().trim().max(200).transform(v=>v||undefined).optional()
const imei=z.string().trim().regex(/^\d{15}$/).optional().or(z.literal('').transform(()=>undefined))
const email=z.string().trim().email().optional().or(z.literal('').transform(()=>undefined))
export function generateBarcode(used:string[]){
 let code:string
 do{
 const digits='2'+Array.from(crypto.getRandomValues(new Uint8Array(11)),n=>n%10).join('')
 const sum=Array.from(digits).reduce((total,digit,i)=>total+Number(digit)*(i%2?3:1),0)
 code=digits+((10-sum%10)%10)
 }while(used.includes(code))
 return code
}
const phone=z.object({
 brand:optionalText,model:optionalText,imei,imei2:imei,
 condition:z.enum(['Nuevo','Usado','Reacondicionado']).optional(),storage:optionalText,ram:text.optional(),
 color:text.optional(),serial:text.optional(),battery:z.number().int().min(0).max(100).optional(),
 checklist:z.record(z.boolean()).optional()
})
const product=z.object({name:text,price:money,cost:money.default(0),currency,category:optionalText,sku:text.optional(),
 barcode:optionalText,minimum:money.default(0),quantity:z.number().int().min(1).max(10000),phone:phone.optional()})
const payment=z.object({amount:money,method:text,currency})
const sale=z.object({items:z.array(z.object({id,quantity:z.number().int().min(1).max(10000)})).min(1).max(100),
 customer:id.optional(),discount:money.default(0),rate:z.number().positive().max(1000000),
 payments:z.array(payment).max(20),currency,fees:money.default(0)})
export const command=z.discriminatedUnion('type',[
 z.object({type:z.literal('catalog'),data:z.object({enabled:z.boolean(),slug:z.string().regex(/^[a-z0-9-]{3,64}$/),whatsapp:z.string().regex(/^\d{8,15}$/),products:z.array(id),prices:z.boolean()})}),
 z.object({type:z.literal('product'),data:product.extend({supplier:id.optional(),paid:money.optional()})}),
 z.object({type:z.literal('customer'),data:z.object({name:text,phone:optionalText,email,notes:text.optional()})}),
 z.object({type:z.literal('supplier'),data:z.object({name:text,phone:optionalText,email})}),
 z.object({type:z.literal('sale'),data:sale}),
 z.object({type:z.literal('trade'),data:sale.extend({received:product,valuation:money,repairs:money})}),
 z.object({type:z.literal('reserve'),data:z.object({product:id,customer:id,deposit:money,until:z.string().date()})}),
 z.object({type:z.literal('release'),data:z.object({reservation:id})}),
 z.object({type:z.literal('repair'),data:z.object({customer:id,device:text,problem:text,diagnosis:text.optional(),price:money,cost:money,deposit:money,currency,technician:text.optional(),due:z.string().date().optional()})}),
 z.object({type:z.literal('status'),data:z.object({repair:id,status:z.enum(['RECIBIDO','EN_DIAGNOSTICO','ESPERANDO_APROBACION','ESPERANDO_REPUESTO','EN_REPARACION','REPARADO','ENTREGADO','CANCELADO'])})}),
 z.object({type:z.literal('cash'),data:payment.extend({direction:z.enum(['Ingreso','Egreso']),description:text})}),
 z.object({type:z.literal('return'),data:z.object({sale:id,reason:z.enum(['Anulación','Devolución'])})}),
 z.object({type:z.literal('prices'),data:z.object({changes:z.array(z.object({id,previous:money,price:money})).min(1).max(500)})}),
 z.object({type:z.literal('warranty'),data:z.object({customer:id,product:id,start:z.string().date(),until:z.string().date(),conditions:text})}),
 z.object({type:z.literal('claim'),data:z.object({warranty:id,description:text})})
])
export const operation=z.object({id,command})
export type Operation=z.infer<typeof operation>
type Product=z.infer<typeof product>&{id:string,created:string,reserved?:boolean,photos?:string[]}
type Payment=z.infer<typeof payment>&{id:string,description:string,date:string}
type Sale=z.infer<typeof sale>&{id:string,date:string,total:number,balance:number,profit:number,trade?:boolean,returned?:string,deposits?:z.infer<typeof payment>[],lines?:{name:string,quantity:number,price:number,currency:string}[]}
export type State={
 warranties?:{id:string,customer:string,product:string,start:string,until:string,conditions:string,claims:{date:string,description:string}[]}[],
 catalog?:z.infer<typeof command.options[0]['shape']['data']>,
 purchases?:{id:string,supplier:string,product:string,cost:number,paid:number,balance:number,currency:string,date:string}[],
 products:Product[],customers:(z.infer<typeof command.options[2]['shape']['data']>&{id:string})[],
 suppliers:{id:string,name:string,phone?:string}[],sales:Sale[],cash:Payment[],
 reservations:{id:string,product:string,customer:string,deposit:number,until:string,active:boolean}[],
 repairs:{id:string,customer:string,device:string,problem:string,price:number,cost:number,deposit:number,currency:string,status:string,photos?:string[]}[],
 movements:{id:string,product:string,change:number,date:string}[]
}
export const empty=():State=>({products:[],customers:[],suppliers:[],sales:[],cash:[],reservations:[],repairs:[],movements:[]})
export class Conflict extends Error{}
function check(value:unknown,message:string):asserts value{
 if(!value)throw new Conflict(message)
}
export function apply(state:State,op:Operation,date=new Date().toISOString()){
 const {id,command:cmd}=op
 const s=structuredClone(state)
 function addProduct(data:z.infer<typeof product>,key:string){
 check(!data.barcode||!s.products.some(p=>p.barcode===data.barcode),'El código de barras ya está registrado.')
 if(data.phone){
 check(data.quantity===1,'Cada celular se registra por separado')
 const identifiers=[data.phone.imei,data.phone.imei2].filter(Boolean)
 check(new Set(identifiers).size===identifiers.length&&!s.products.some(p=>p.phone&&identifiers.some(x=>x===p.phone?.imei||x===p.phone?.imei2)),'IMEI duplicado')
 }
 s.products.push({...data,category:data.category??(data.phone?'Celulares':'Accesorios'),id:key,created:date})
 s.movements.push({id,product:key,change:data.quantity,date})
 }
 function customer(key:string){check(s.customers.some(c=>c.id===key),'Cliente inexistente')}
 function cash(data:z.infer<typeof payment>,description:string){
 if(data.amount)s.cash.push({...data,description,id,date})
 }
 switch(cmd.type){
 case 'warranty':{
 const d=cmd.data
 customer(d.customer)
 check(s.products.some(p=>p.id===d.product),'Producto inexistente')
 check(d.until>=d.start,'La fecha de vencimiento debe ser posterior al inicio')
 s.warranties??=[]
 s.warranties.push({...d,id,claims:[]})
 break
 }
 case 'claim':{
 const warranty=s.warranties?.find(w=>w.id===cmd.data.warranty)
 check(warranty,'Garantía inexistente')
 warranty.claims.push({date,description:cmd.data.description})
 break
 }
 case 'catalog':s.catalog=cmd.data;break
 case 'product':{
 const d=cmd.data
 if(d.supplier){
 check(s.suppliers.some(p=>p.id===d.supplier),'Proveedor inexistente')
 const total=d.cost*d.quantity
 const paid=d.paid??0
 check(paid<=total,'Pago superior a la compra')
 s.purchases??=[]
 s.purchases.push({id,supplier:d.supplier,product:d.name,cost:total,paid,balance:total-paid,currency:d.currency,date})
 cash({amount:-paid,currency:d.currency,method:'Efectivo'},'Compra')
 }
 addProduct(d,id)
 break
 }
 case 'prices':{
 for(const change of cmd.data.changes){
 const p=s.products.find(p=>p.id===change.id)
 check(p&&p.price===change.previous,'El precio cambió. Revisá la selección')
 p.price=change.price
 }
 break
 }
 case 'return':{
 const sale=s.sales.find(v=>v.id===cmd.data.sale)
 check(sale&&!sale.returned&&!sale.trade,'Venta no disponible para devolución')
 for(const item of sale.items){
 const p=s.products.find(p=>p.id===item.id)
 check(p,'Producto inexistente')
 p.quantity+=item.quantity
 s.movements.push({id,product:p.id,change:item.quantity,date})
 }
 for(const payment of sale.payments)cash({...payment,amount:-payment.amount},cmd.data.reason)
 for(const payment of sale.deposits??[])cash({...payment,amount:-payment.amount},cmd.data.reason)
 sale.returned=cmd.data.reason
 break
 }
 case 'customer':s.customers.push({...cmd.data,id});break
 case 'supplier':s.suppliers.push({...cmd.data,id});break
 case 'cash':cash({...cmd.data,amount:cmd.data.direction==='Ingreso'?cmd.data.amount:-cmd.data.amount},cmd.data.description);break
 case 'reserve':{
 const d=cmd.data
 customer(d.customer)
 const p=s.products.find(p=>p.id===d.product)
 check(p?.phone&&p.quantity===1&&!p.reserved&&d.deposit<=p.price,'Reserva inválida')
 p.reserved=true
 s.reservations.push({...d,id,active:true})
 cash({currency:p.currency,amount:d.deposit,method:'Efectivo'},'Seña')
 break
 }
 case 'release':{
 const r=s.reservations.find(r=>r.id===cmd.data.reservation&&r.active)
 check(r,'Reserva inexistente')
 const p=s.products.find(p=>p.id===r.product)
 check(p,'Equipo inexistente')
 p.reserved=false
 r.active=false
 cash({currency:p.currency,amount:-r.deposit,method:'Efectivo'},'Devolución de seña')
 break
 }
 case 'repair':{
 const d=cmd.data
 customer(d.customer)
 check(d.deposit<=d.price,'Seña superior al precio')
 s.repairs.push({...d,id,status:'RECIBIDO'})
 cash({currency:d.currency,amount:d.deposit,method:'Efectivo'},'Seña de reparación')
 break
 }
 case 'status':{
 const r=s.repairs.find(r=>r.id===cmd.data.repair)
 check(r&&!['ENTREGADO','CANCELADO'].includes(r.status),'Orden cerrada o inexistente')
 r.status=cmd.data.status
 break
 }
 case 'sale':case 'trade':{
 const d=cmd.data
 if(d.customer)customer(d.customer)
 const convert=(amount:number,from:string)=>from===d.currency?amount:Math.round(from==='USD'?amount*d.rate:amount/d.rate)
 let total=-d.discount,cost=d.fees,credit=0
 const deposits:z.infer<typeof payment>[]=[]
 const lines:NonNullable<Sale['lines']>=[]
 for(const item of d.items){
 const p=s.products.find(p=>p.id===item.id)
 check(p&&p.quantity>=item.quantity,'Stock insuficiente')
 if(p.reserved){
 const r=s.reservations.find(r=>r.product===p.id&&r.active&&r.customer===d.customer)
 check(r,'Equipo reservado')
 credit+=convert(r.deposit,p.currency)
 deposits.push({amount:r.deposit,currency:p.currency,method:'Efectivo'})
 r.active=false
 p.reserved=false
 }
 p.quantity-=item.quantity
 lines.push({name:p.name,quantity:item.quantity,price:p.price,currency:p.currency})
 total+=convert(p.price*item.quantity,p.currency)
 cost+=convert(p.cost*item.quantity,p.currency)
 s.movements.push({id,product:p.id,change:-item.quantity,date})
 }
 if(cmd.type==='trade'){
 const {received,valuation,repairs}=cmd.data
 check(d.items.length===1&&s.products.find(p=>p.id===d.items[0].id)?.phone&&received.phone&&received.currency===d.currency,'Permuta inválida')
 addProduct({...received,cost:valuation+repairs},id)
 credit+=valuation
 }
 const paid=d.payments.reduce((sum,p)=>sum+convert(p.amount,p.currency),credit)
 check(total>=paid&&Number.isSafeInteger(total)&&Number.isSafeInteger(cost),'Importe inválido')
 check(total===paid||d.customer,'Seleccioná un cliente para registrar saldo')
 for(const p of d.payments)cash(p,'Venta')
 s.sales.push({...d,id,date,total,balance:total-paid,profit:total-cost,trade:cmd.type==='trade',deposits,lines})
 break
 }
 }
 return s
}

