import {Tag,Typography} from 'antd'
import type {State} from '../packages/modules/celulares/index'
import {formatMoney} from './dashboard'
import {can} from '../packages/shared/index'

type Row={id:string}
const date=(value:string)=>value?new Date(value.length===10?value+'T12:00:00':value).toLocaleDateString('es-AR'):'—'
const status=(label:string,color='blue')=><Tag color={color}>{label}</Tag>
const text=(value:unknown)=>String(value??'—')
export function records(page:string,state:State,role:string){
 const client=(id?:string)=>state.customers.find(c=>c.id===id)?.name??'Consumidor final'
 const product=(id:string)=>state.products.find(p=>p.id===id)
 const rows:Record<string,Row[]>={
 Inventario:state.products.map(p=>({...p,code:p.phone?.imei??p.barcode??p.sku,stock:p.reserved?'Reservado':!p.quantity?'Agotado':p.quantity<=p.minimum?'Stock bajo':'Disponible'})),
 Clientes:state.customers,Proveedores:state.suppliers,
 Ventas:state.sales.map(s=>({...s,name:client(s.customer),status:s.returned??(s.balance?'Pendiente':'Pagada')})),
 Permutas:state.sales.filter(s=>s.trade).map(s=>({...s,name:client(s.customer),device:product(s.id)?.name,status:s.balance?'Pendiente':'Pagada'})),
 Reservas:state.reservations.map(r=>({...r,name:client(r.customer),device:product(r.product)?.name,currency:product(r.product)?.currency,status:r.active?'Activa':'Cerrada'})),
 Reparaciones:state.repairs.map(r=>({...r,name:client(r.customer),balance:r.price-r.deposit})),
 Caja:state.cash,Garantías:(state.warranties??[]).map(w=>({...w,name:client(w.customer),device:product(w.product)?.name}))
 }
 const fields:Record<string,string[]>={
 Inventario:['name','category','code','quantity','stock','price','cost'],
 Clientes:['name','phone','email'],Proveedores:['name','phone','email'],
 Ventas:['date','name','total','balance','profit','status'],Permutas:['date','name','device','total','balance','status'],
 Reservas:['name','device','deposit','until','status'],Reparaciones:['name','device','problem','status','price','balance'],
 Caja:['date','description','method','amount'],Garantías:['name','device','start','until','conditions']
 }
 const titles:Record<string,string>={name:'Nombre',code:'IMEI / Código',category:'Categoría',quantity:'Unidades',stock:'Estado',price:'Precio',cost:'Costo',total:'Total',balance:'Saldo',profit:'Ganancia',date:'Fecha',device:'Equipo',problem:'Problema',status:'Estado',deposit:'Seña',until:'Vencimiento',description:'Concepto',amount:'Importe',method:'Medio de pago',start:'Inicio',conditions:'Condiciones',email:'Correo',phone:'Teléfono'}
 const columns=(fields[page]??[]).filter(key=>!['profit','cost'].includes(key)||can(role,'costs')).map(key=>({
 title:key==='name'&&['Ventas','Permutas','Reservas','Reparaciones','Garantías'].includes(page)?'Cliente':titles[key],dataIndex:key,
 render:(value:unknown,row:Row)=>{
 if(key==='name')return <strong>{text(value)}</strong>
 if(['date','start','until'].includes(key))return date(text(value))
 if(['status','stock'].includes(key)){
 const label=text(value).replaceAll('_',' ').toLowerCase()
 const color=['pagada','activa','disponible','entregado','reparado'].includes(label)?'green':['agotado','cancelado','anulación','devolución'].includes(label)?'red':['pendiente','stock bajo','reservado'].includes(label)?'orange':'blue'
 return status(label.charAt(0).toUpperCase()+label.slice(1),color)
 }
 if(typeof value==='number'&&key!=='quantity')return <span className={value<0?'negative':key==='amount'?'positive':''}>{formatMoney(value,'currency' in row?String(row.currency):'ARS')}</span>
 if(key==='phone'&&value)return <Typography.Text copyable>{text(value)}</Typography.Text>
 return text(value)
 }
 }))
 return {rows:rows[page]??[],columns}
}
