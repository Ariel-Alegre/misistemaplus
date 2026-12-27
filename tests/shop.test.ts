import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {receiptLines,receiptPDF} from '../packages/ui/receipt'
import {PDFDocument} from 'pdf-lib'
import {apply,empty,operation,generateBarcode} from '../packages/modules/celulares/index'
const customer=randomUUID(),product=randomUUID()
const device={name:'Equipo',category:'Celulares',price:20000,cost:10000,currency:'ARS',quantity:1,phone:{brand:'Demo',model:'1',imei:'123456789012345',condition:'Usado'}}
const run=(state:ReturnType<typeof empty>,type:string,data:object,id=randomUUID())=>apply(state,operation.parse({id,command:{type,data}}))
const base=run(run(empty(),'customer',{name:'Ana',phone:'123'},customer),'product',device,product)
const sale={customer,items:[{id:product,quantity:1}],rate:1000,currency:'ARS',payments:[{currency:'ARS',amount:15000,method:'Efectivo'}]}
test('Celulares sin IMEI y códigos internos únicos',()=>{
 const barcode=generateBarcode([])
 assert.match(barcode,/^2\d{12}$/)
 assert.equal(Array.from(barcode).reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10,0)
 const item={name:'Equipo',phone:{imei:'',imei2:''},price:1000,quantity:1,currency:'ARS'}
 const stock=run(empty(),'product',{...item,barcode})
 assert.equal(stock.products[0].phone?.imei,undefined)
 assert.equal(run(stock,'product',item).products.length,2)
 assert.throws(()=>run(stock,'product',{...item,barcode}),/código de barras/)
 assert.throws(()=>run(stock,'product',{...item,phone:{imei:'123'}}))
 assert.equal(run(empty(),'customer',{name:'Ana',phone:'',email:''}).customers[0].phone,undefined)
})
test('Venta mixta y comprobante histórico',async()=>{
 const accessory=randomUUID()
 const stock=run(base,'product',{name:'Funda',category:'Accesorios',quantity:3,price:40000,cost:20000,currency:'ARS'},accessory)
 const sold=run(stock,'sale',{...sale,items:[...sale.items,{id:accessory,quantity:2}],payments:[
 {currency:'USD',amount:10,method:'Efectivo'},{currency:'ARS',amount:90000,method:'Transferencia'}
 ]})
 assert.equal(sold.sales[0].balance,0)
 assert.equal(sold.products[1].quantity,1)
 const changed=run(sold,'prices',{changes:[{id:accessory,previous:40000,price:50000}]})
 const lines=receiptLines(changed.sales[0],changed)
 assert.ok(lines.includes('2 × Funda · ARS 400,00'))
 const pdf=await PDFDocument.load(await receiptPDF(lines))
 assert.equal(pdf.getPageCount(),1)
})
test('Reserva, venta, seña y stock',()=>{
 const reserved=run(base,'reserve',{customer,product,deposit:5000,until:'2027-01-01'})
 assert.throws(()=>run(reserved,'sale',{...sale,customer:undefined}))
 const sold=run(reserved,'sale',sale)
 assert.equal(sold.sales[0].balance,0)
 assert.equal(sold.sales[0].profit,10000)
 assert.equal(sold.products[0].quantity,0)
 assert.equal(sold.cash.length,2)
 assert.throws(()=>run(sold,'sale',sale))
 const returned=run(sold,'return',{sale:sold.sales[0].id,reason:'Devolución'})
 assert.equal(returned.products[0].quantity,1)
 assert.equal(returned.cash.reduce((sum,p)=>sum+p.amount,0),0)
 assert.throws(()=>run(returned,'return',{sale:sold.sales[0].id,reason:'Devolución'}))
 const changed=run(returned,'prices',{changes:[{id:product,previous:20000,price:25000}]})
 assert.equal(changed.sales[0].total,20000)
 assert.equal(changed.products[0].price,25000)
})
test('Garantía, reclamo y validación de fechas',()=>{
 const warranty=randomUUID()
 const data={product,customer,start:'2026-12-01',until:'2027-01-01',conditions:'Pantalla'}
 assert.throws(()=>run(base,'warranty',{...data,until:'2026-01-01'}))
 const state=run(base,'warranty',data,warranty)
 const result=run(state,'claim',{warranty,description:'Falla'})
 assert.equal(result.warranties?.[0].claims[0].description,'Falla')
})
test('Compra con saldo pendiente',()=>{
 const supplier=randomUUID()
 const state=run(empty(),'supplier',{name:'Mayorista',phone:'123'},supplier)
 const bought=run(state,'product',{...device,supplier,paid:2500})
 assert.equal(bought.purchases?.[0].balance,7500)
 assert.equal(bought.cash[0].amount,-2500)
})
test('Permuta atómica y control de IMEI',()=>{
 const trade={...sale,valuation:5000,repairs:1000,received:device}
 assert.throws(()=>run(base,'trade',trade))
 assert.equal(base.products[0].quantity,1)
 const result=run(base,'trade',{...trade,received:{...device,phone:{...device.phone,imei:'123456789012346'}}})
 assert.equal(result.products[1].cost,6000)
 assert.equal(result.sales[0].balance,0)
 assert.equal(result.movements.length,3)
})
test('Reparación y cierre de orden',()=>{
 const repair=randomUUID()
 const state=run(base,'repair',{customer,device:'Equipo',problem:'Pantalla',price:1000,cost:500,deposit:300,currency:'ARS'},repair)
 const closed=run(state,'status',{repair,status:'ENTREGADO'})
 assert.equal(closed.cash[0].amount,300)
 assert.throws(()=>run(closed,'status',{repair,status:'RECIBIDO'}))
})
