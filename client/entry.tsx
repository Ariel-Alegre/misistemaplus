import {Button,Form,Input,InputNumber,Select,Space} from 'antd'
import {BarcodeOutlined,AppstoreOutlined,CameraOutlined,UserOutlined,WalletOutlined,MobileOutlined} from '@ant-design/icons'
import {generateBarcode} from '../packages/modules/celulares/index'
import type {ReactNode} from 'react'
import type {State} from '../packages/modules/celulares/index'
import {Cart} from '../packages/ui/checkout'
import {formatMoney} from './dashboard'
import {PhotoPicker} from './photos'

export const entryTitles:Record<string,string>={
 Inventario:'Nuevo producto',Clientes:'Nuevo cliente',Proveedores:'Nuevo proveedor',Ventas:'Nueva venta',
 Permutas:'Nueva permuta',Reservas:'Nueva reserva',Reparaciones:'Nueva reparación',Caja:'Movimiento de caja',Garantías:'Nueva garantía'
}
export function EntryTitle({page,icon}:{page:string,icon:ReactNode}){
 return <div className="entry-title"><span aria-hidden="true">{icon}</span><div>{entryTitles[page]}<small>Los campos con asterisco son obligatorios.</small></div></div>
}
function Group({title,children}:{title:string,children:ReactNode}){
 const icon=title==='Fotografías'?<CameraOutlined/>:title==='Datos de contacto'?<UserOutlined/>:title.includes('equipo')||title.includes('celular')?<MobileOutlined/>:title.includes('pago')||title.includes('Precio')||title==='Presupuesto'?<WalletOutlined/>:<AppstoreOutlined/>
 return <section className="entry-group"><h3><span aria-hidden="true">{icon}</span>{title}</h3><div className="entry-grid">{children}</div></section>
}
function SaleSummary({state,trade}:{state:State,trade:boolean}){
 const form=Form.useFormInstance()
 return <Form.Item noStyle shouldUpdate>{()=>{
 const v=form.getFieldsValue()
 const currency=v.currency??'ARS'
 const cents=(amount:number)=>Math.round((amount||0)*100)
 const convert=(value:number,from:string)=>from===currency?value:Math.round(from==='USD'?value*v.rate:value/v.rate)
 const items:{id:string,quantity:number}[]=trade?[{id:v.product,quantity:1}]:v.items??[]
 let total=-cents(v.discount)
 let credit=trade?cents(v.valuation):0
 for(const item of items){
 const product=state.products.find(p=>p.id===item.id)
 if(!product)continue
 total+=convert(product.price*(item.quantity||0),product.currency)
 const reservation=state.reservations.find(r=>r.active&&r.product===product.id&&r.customer===v.customer)
 if(reservation)credit+=convert(reservation.deposit,product.currency)
 }
 for(const payment of v.payments??[])credit+=convert(cents(payment.amount),payment.currency)
 const balance=total-credit
 return <div className="entry-summary">
 <div>Total<strong>{Number.isFinite(total)?formatMoney(total,currency):'—'}</strong></div>
 <div>Pagos y créditos<strong>{Number.isFinite(credit)?formatMoney(credit,currency):'—'}</strong></div>
 <div>{balance<0?'Excedente':'Saldo pendiente'}<strong>{Number.isFinite(balance)?formatMoney(Math.abs(balance),currency):'—'}</strong></div>
 </div>
 }}</Form.Item>
}
export function Entry({page,state}:{page:string,state:State}){
 const form=Form.useFormInstance()
 const used=state.products.flatMap(p=>p.barcode?[p.barcode]:[])
 const field=(name:string,label:string,input:ReactNode,required=true,full=false)=><Form.Item name={name} label={required?label:label+' (opcional)'} className={full?'full':''} rules={[
 {required,whitespace:true,message:'Completá '+label.toLowerCase()+'.'},
 ...(name==='email'?[{type:'email' as const,message:'Ingresá un correo válido.'}]:[]),
 ...(name==='imei'||name==='imei2'?[{pattern:/^\d{15}$/,message:'El IMEI debe tener 15 dígitos.'},{validator:async(_:unknown,value:string)=>{
 if(value&&(value===form.getFieldValue(name==='imei'?'imei2':'imei')||state.products.some(p=>p.phone?.imei===value||p.phone?.imei2===value)))throw Error('Este IMEI ya está registrado.')
 }}]:[]),
 ...(name==='barcode'?[{validator:async(_:unknown,value:string)=>{if(value&&used.includes(value.trim()))throw Error('Este código ya está registrado.')}}]:[])
 ]}>{input}</Form.Item>
 const input=(name:string,label:string,placeholder:string,required=true)=>field(name,label,<Input placeholder={placeholder}/>,required)
 const number=(name:string,label:string,min=0,precision=2)=>field(name,label,<InputNumber min={min} precision={precision} placeholder="0"/>)
 const select=(name:string,label:string,values:string[],required=true)=>field(name,label,<Select allowClear={!required} placeholder="Seleccioná una opción" options={values.map(value=>({label:value,value}))}/>,required)
 const lookup=(name:string,label:string,options:{id:string,name:string}[],required=true)=>field(name,label,<Select allowClear={!required} showSearch optionFilterProp="label" placeholder={'Seleccioná '+label.toLowerCase()} options={options.map(p=>({label:p.name,value:p.id}))}/>,required)
 const currency=select('currency','Moneda',['ARS','USD'])
 const customer=lookup('customer','Cliente',state.customers,!['Ventas','Permutas'].includes(page))
 const photos=<Group title="Fotografías">{field('photos','Fotos del equipo o producto',<PhotoPicker/>,false,true)}</Group>
 const phone=<Group title={page==='Permutas'?'Equipo recibido':'Datos del celular'}>
 {input('brand','Marca','Ej. Samsung',false)}{input('model','Modelo','Ej. Galaxy S24',false)}
 {input('imei','IMEI','15 dígitos',false)}{input('imei2','IMEI 2','15 dígitos',false)}
 {select('condition','Condición',['Nuevo','Usado','Reacondicionado'],false)}{input('storage','Almacenamiento','Ej. 128 GB',false)}
 {page==='Permutas'&&<>{number('valuation','Tasación')}{number('repairs','Reparación estimada')}{number('price','Precio de reventa')}</>}
 </Group>
 switch(page){
 case 'Inventario':return <>
 <Group title="Producto">{input('name','Producto','Nombre del producto')}{select('kind','Tipo',['Accesorio','Celular'])}
 {input('category','Categoría','Ej. Fundas',false)}
 {number('quantity','Cantidad',1,0)}
 <Space.Compact className="barcode-row full"><Button icon={<BarcodeOutlined/>} onClick={()=>form.setFieldValue('barcode',generateBarcode(used))}>Generar código</Button>
 {input('barcode','Código de barras','Escaneá o escribí el código',false)}</Space.Compact>
 {field('minimum','Stock mínimo',<InputNumber min={0} precision={0}/>,false)}</Group>
 <Form.Item noStyle shouldUpdate>{({getFieldValue})=>getFieldValue('kind')==='Celular'?phone:null}</Form.Item>
 <Group title="Precios y compra">{currency}{field('cost','Costo',<InputNumber min={0} precision={2} placeholder="0"/>,false)}{number('price','Precio de venta')}
 {lookup('supplier','Proveedor de la compra',state.suppliers,false)}{field('paid','Pago al proveedor',<InputNumber min={0} precision={2} placeholder="0"/>,false)}</Group>{photos}</>
 case 'Ventas':case 'Permutas':return <>
 <Group title="Operación">{customer}{currency}{number('rate','Cotización USD',0.01)}{number('discount','Descuento')}</Group>
 {page==='Ventas'?<Group title="Artículos"><Cart state={state} items/></Group>:<>
 <Group title="Equipo a vender">{lookup('product','Producto',state.products.filter(p=>p.phone&&p.quantity&&!p.reserved))}</Group>{phone}{photos}</>}
 <Group title="Medios de pago"><Cart state={state}/></Group>
 <SaleSummary state={state} trade={page==='Permutas'}/></>
 case 'Reservas':return <Group title="Datos de la reserva">{customer}{lookup('product','Producto',state.products.filter(p=>p.phone&&p.quantity&&!p.reserved))}{number('deposit','Seña')}{field('until','Vencimiento',<Input type="date"/>)}</Group>
 case 'Reparaciones':return <><Group title="Recepción">{customer}{input('device','Equipo','Marca y modelo')}{field('problem','Problema informado',<Input.TextArea rows={3} placeholder="Describí la falla"/>,true,true)}</Group>
 <Group title="Presupuesto">{currency}{number('cost','Costo')}{number('price','Precio')}{number('deposit','Seña')}</Group>{photos}</>
 case 'Caja':return <Group title="Detalle del movimiento">{select('direction','Movimiento',['Ingreso','Egreso'])}{currency}{number('amount','Importe')}{select('method','Medio de pago',['Efectivo','Transferencia','Tarjeta','QR'])}{field('description','Concepto',<Input placeholder="Motivo del movimiento"/>,true,true)}</Group>
 case 'Garantías':return <Group title="Cobertura">{customer}{lookup('product','Producto',state.products)}{field('start','Inicio',<Input type="date"/>)}{field('until','Vencimiento',<Input type="date"/>)}{field('conditions','Condiciones',<Input.TextArea rows={4} placeholder="Cobertura y condiciones de la garantía"/>,true,true)}</Group>
 default:return <Group title="Datos de contacto">{field('name','Nombre',<Input placeholder="Nombre completo o razón social"/>,true,true)}{input('phone','Teléfono','Ej. 11 5555 5555',false)}{field('email','Correo',<Input type="email" placeholder="nombre@correo.com"/>,false)}</Group>
 }
}
