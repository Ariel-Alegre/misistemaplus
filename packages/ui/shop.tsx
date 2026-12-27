import {useState,useEffect} from 'react'
import {Button,Card,Form,Input,InputNumber,Select,Table,Typography,Alert,ConfigProvider,Layout,Menu,Row,Col,Statistic,theme,Drawer,Grid,Space,Popconfirm} from 'antd'
import {useLocation,useNavigate} from 'react-router-dom'
import {io} from 'socket.io-client'
import type {State,Operation} from '../modules/celulares/index'
import {can,roles} from '../shared/index'
import {Cart,Receipt,DocumentButton} from './checkout'
import {Reports} from './reports'
type Credentials={email:string,password:string}
type Desktop={backups:(value?:number)=>Promise<{hours:number,history:string[],folder:string}>,login:(credentials:Credentials)=>Promise<State|'reset'>,password:(password:string)=>Promise<void>,read:()=>Promise<State>,write:(op:Operation)=>Promise<State>,logout:()=>Promise<void>,backup:()=>Promise<void>,restore:()=>Promise<State>}
declare global{interface Window{desktop?:Desktop}}
const desktop=window.desktop
const api=import.meta.env.VITE_API_URL
const sections=['Inicio','Inventario','Clientes','Proveedores','Ventas','Permutas','Reservas','Reparaciones','Caja','Garantías','Reportes']
const money=(value:number)=>value.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})
const cents=(value:number)=>Math.round(value*100)
export function Shop(){
 const [state,setState]=useState<State>()
 const [copies,setCopies]=useState<{hours:number,history:string[],folder:string}>()
 const [role,setRole]=useState('PROPIETARIO')
 const [staff,setStaff]=useState<{email:string,id:string,role:string}[]>([])
 const [initialPassword,setInitialPassword]=useState('')
 const [token,setToken]=useState('')
 const [reset,setReset]=useState(false)
 const [error,setError]=useState('')
 const [dark,setDark]=useState(false)
 const [open,setOpen]=useState(false)
 const [busy,setBusy]=useState(false)
 const [search,setSearch]=useState('')
 const [selected,setSelected]=useState<string[]>([])
 const [percentage,setPercentage]=useState(0)
 const [form]=Form.useForm()
 const navigate=useNavigate()
 const location=useLocation()
 const route=(label:string)=>'/'+label.toLowerCase().replace('í','i')
 const page=sections.find(label=>route(label)===location.pathname)??'Inicio'
 const wide=Grid.useBreakpoint().lg
 async function request(path:string,body?:object){
 const res=await fetch(api+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(res.status===401){setState(undefined);setToken('')}
 if(!res.ok)throw Error(res.status===409?(await res.json()).message:'Acceso u operación rechazados')
 return res.status===204?undefined:res.json()
 }
 async function run(action:()=>Promise<void>){
 setBusy(true);setError('')
 try{await action()}catch(e){setError(e instanceof Error?e.message:'Error de conexión')}finally{setBusy(false)}
 }
 useEffect(()=>{
 if(!token||reset||desktop)return
 const sync=()=>run(async()=>setState(await request('/shop')))
 const socket=io(import.meta.env.VITE_SOCKET_URL,{auth:{token},path:import.meta.env.VITE_SOCKET_PATH})
 socket.on('connect',sync)
 socket.on('dashboard:updated',sync)
 socket.on('disconnect',reason=>{if(reason==='io server disconnect'){setToken('');setState(undefined)}})
 sync()
 return ()=>{socket.disconnect()}
 },[token,reset])
 async function save(command:Operation['command']){
 const op={id:crypto.randomUUID(),command}
 await run(async()=>{setState(desktop?await desktop.write(op):await request('/shop',op));form.resetFields()})
 }
 const title=<Typography.Title level={3} style={{margin:0}}>MiSistema<span style={{color:'#246bff'}}>Plus</span></Typography.Title>
 const alert=error&&<Alert type="error" message={error} showIcon/>
 if(!state)return <main style={{maxWidth:430,margin:'10vh auto',padding:20}}>{title}<p>Tu negocio, tu sistema.</p>{alert}
 <Card title={reset?'Cambiar contraseña inicial':'Ingresar'}>
 <Form key={String(reset)} layout="vertical" onFinish={values=>run(async()=>{
 if(reset){if(desktop)await desktop.password(values.password);else await request('/auth/password',values);setReset(false);setToken('');return}
 if(desktop){const result=await desktop.login(values);if(result==='reset')setReset(true);else setState(result);return}
 const result=await request('/auth/login',values)
 setToken(result.access);setReset(result.reset);setRole(result.role)
 })}>
 {!reset&&<Form.Item name="email" label="Correo" rules={[{required:true,type:'email'}]}><Input/></Form.Item>}
 <Form.Item name="password" label="Contraseña" rules={[{required:true,min:reset?12:1}]}><Input.Password/></Form.Item>
 <Button type="primary" htmlType="submit" loading={busy}>{reset?'Guardar':'Ingresar'}</Button>
 </Form></Card></main>
 const actions:Record<string,string>={Inventario:'product',Clientes:'customer',Proveedores:'supplier',Ventas:'sale',Permutas:'trade',Reservas:'reserve',Reparaciones:'repair',Caja:'cash',Garantías:'warranty',Reportes:'costs'}
 const menu=<Menu selectedKeys={[page]} items={sections.filter(key=>key==='Inicio'||key==='Inventario'||can(role,actions[key])).map(key=>({key,label:key}))} onClick={({key})=>{setSearch('');setOpen(false);navigate(route(key))}}/>
 const options=(items:{id:string,name:string}[])=>items.map(p=>({value:p.id,label:p.name}))
 const field=(name:string,label:string,control=<Input/>,required=true)=><Form.Item name={name} label={label} rules={[{required}]}>{control}</Form.Item>
 const amount=(name:string,label:string)=>field(name,label,<InputNumber min={0} precision={2} style={{width:'100%'}}/>)
 const select=(name:string,label:string,values:string[])=>field(name,label,<Select options={values.map(value=>({label:value,value}))}/>)
 const currency=select('currency','Moneda',['ARS','USD'])
 const customer=field('customer','Cliente',<Select showSearch optionFilterProp="label" options={options(state.customers)}/>,!['Ventas','Permutas'].includes(page))
 const product=field('product','Producto',<Select showSearch optionFilterProp="label" options={options(state.products.filter(p=>p.quantity>0&&(page==='Ventas'||p.phone&&!p.reserved)).map(p=>({...p,name:p.name+' · '+(p.phone?.imei??p.barcode??'')+' · '+money(p.price/100)+' '+p.currency})))}/>)
 const phone=<>{field('brand','Marca')}{field('model','Modelo')}{field('imei','IMEI')}{field('imei2','IMEI 2',<Input/>,false)}{select('condition','Condición',['Nuevo','Usado','Reacondicionado'])}{field('storage','Almacenamiento',<Input/>,false)}</>
 const isSale=['Ventas','Permutas'].includes(page)
 const changes=state.products.filter(p=>selected.includes(p.id)).map(p=>({id:p.id,previous:p.price,price:Math.round(p.price*(1+percentage/100))}))
 const fields=page==='Inventario'?<>{field('name','Producto')}{field('category','Categoría')}{field('quantity','Cantidad',<InputNumber min={1} precision={0}/>)}{amount('cost','Costo')}{amount('price','Precio')}{currency}{field('barcode','Código de barras',<Input/>,false)}{select('kind','Tipo',['Accesorio','Celular'])}<Form.Item noStyle shouldUpdate>{({getFieldValue})=>getFieldValue('kind')==='Celular'?phone:null}</Form.Item></>:isSale?<>{page==='Permutas'?<>{product}<Form.Item name="quantity" hidden><InputNumber/></Form.Item></>:<Cart state={state} items/>}{customer}{currency}{amount('rate','Cotización USD')}{amount('discount','Descuento')}<Cart state={state}/>{page==='Permutas'&&<>{phone}{amount('valuation','Tasación')}{amount('repairs','Reparación estimada')}{amount('price','Precio de reventa')}</>}</>:page==='Reservas'?<>{product}{customer}{amount('deposit','Seña')}{field('until','Vencimiento',<Input type="date"/>)}</>:page==='Reparaciones'?<>{customer}{field('device','Equipo')}{field('problem','Problema')}{amount('cost','Costo')}{amount('price','Precio')}{amount('deposit','Seña')}{currency}</>:page==='Caja'?<>{select('direction','Movimiento',['Ingreso','Egreso'])}{amount('amount','Importe')}{currency}{field('method','Medio de pago')}{field('description','Concepto')}</>:<>{field('name','Nombre')}{field('phone','Teléfono')}{field('email','Correo',<Input/>,false)}</>
 function submit(v:Record<string,string|number>){
 const data={...v}
 for(const key of ['amount','deposit','price','cost','valuation','repairs','discount','paid'])if(key in data&&data[key]!=null)data[key]=cents(Number(data[key]))
 const device={brand:v.brand,model:v.model,imei:v.imei,imei2:v.imei2,condition:v.condition,storage:v.storage}
 if(page==='Inventario')Object.assign(data,{phone:v.kind==='Celular'?device:undefined})
 if(isSale){
 const checkout=v as unknown as {items:{id:string,quantity:number}[],payments:{amount:number,method:string,currency:string}[]}
 Object.assign(data,{items:page==='Ventas'?checkout.items:[{id:v.product,quantity:1}],
 payments:checkout.payments.map(p=>({...p,amount:cents(p.amount)})),
 received:{name:v.brand+' '+v.model,category:'Celulares',quantity:1,phone:device,price:data.price,cost:0,currency:v.currency}})
 }
 const types:Record<string,string>={Inventario:'product',Clientes:'customer',Proveedores:'supplier',Ventas:'sale',Permutas:'trade',Reservas:'reserve',Reparaciones:'repair',Caja:'cash',Garantías:'warranty',Reportes:'costs'}
 save({type:types[page],data} as Operation['command'])
 }
 const list:Record<string,object[]>={Inventario:state.products,Clientes:state.customers,Proveedores:state.suppliers,Ventas:state.sales,Permutas:state.sales.filter(s=>s.trade),Reservas:state.reservations,Reparaciones:state.repairs,Caja:state.cash,Garantías:(state.warranties??[]).map(w=>({...w,name:state.customers.find(c=>c.id===w.customer)?.name,device:state.products.find(p=>p.id===w.product)?.name}))}
 const labels:Record<string,string>={name:'Nombre',phone:'Teléfono',category:'Categoría',quantity:'Stock',price:'Precio',currency:'Moneda',cost:'Costo',total:'Total',balance:'Saldo',profit:'Ganancia',date:'Fecha',device:'Equipo',problem:'Problema',status:'Estado',deposit:'Seña',until:'Vence',description:'Concepto',amount:'Importe',method:'Medio',active:'Activa',start:'Inicio',conditions:'Condiciones'}
 const records=(list[page]??[]).filter(row=>JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
 const columns=Object.entries(labels).filter(([key])=>records.some(row=>key in row)).map(([key,title])=>({title,dataIndex:key,render:(v:unknown)=>typeof v==='number'&&key!=='quantity'?money(v/100):typeof v==='object'&&v?'imei' in v?String(v.imei):'':typeof v==='boolean'?v?'Sí':'No':String(v??'')}))
 return <ConfigProvider theme={{algorithm:dark?theme.darkAlgorithm:theme.defaultAlgorithm,token:{colorPrimary:'#246bff',borderRadius:10}}}>
 <Layout style={{minHeight:'100vh'}}>{wide?<Layout.Sider theme={dark?'dark':'light'} collapsible>{menu}</Layout.Sider>:<Drawer open={open} onClose={()=>setOpen(false)}>{menu}</Drawer>}
 <Layout><Layout.Content style={{padding:20,minWidth:0}}>
 <Space wrap>{!wide&&<Button onClick={()=>setOpen(true)}>Menú</Button>}{title}<Button onClick={()=>setDark(!dark)}>{dark?'Claro':'Oscuro'}</Button>
 {desktop&&<><Button onClick={()=>run(()=>desktop.backup())}>Copia</Button><Button onClick={()=>run(async()=>setState(await desktop.restore()))}>Restaurar</Button></>}
 <Button onClick={()=>run(async()=>{if(desktop)await desktop.logout();else await request('/auth/logout',{});setToken('');setState(undefined)})}>Salir</Button></Space>
 <Typography.Title level={2}>{page}</Typography.Title>{alert}
 {page==='Inicio'&&desktop&&<Card title="Copias automáticas">
 <Button onClick={()=>run(async()=>setCopies(await desktop.backups()))}>Configuración e historial</Button>
 {copies&&<><p>{copies.folder}</p><Select value={copies.hours} onChange={hours=>run(async()=>setCopies(await desktop.backups(hours)))} options={[0,1,6,12,24,168].map(value=>({value,label:value?'Cada '+value+' horas':'Desactivadas'}))}/>
 {copies.history.map(date=><p key={date}>{date}</p>)}</>}
 </Card>}
 {page==='Inicio'&&!desktop&&role==='PROPIETARIO'&&<Card title="Empleados" style={{marginBottom:20}}>
 <Form layout="inline" onFinish={values=>run(async()=>{
 const result=await request('/shop/staff',values)
 setInitialPassword(result.password)
 setStaff(await request('/shop/staff'))
 })}>
 {field('email','Correo')}{select('role','Rol',Object.keys(roles))}
 <Button htmlType="submit">Crear empleado</Button>
 <Button onClick={()=>run(async()=>setStaff(await request('/shop/staff')))}>Consultar empleados</Button>
 </Form>
 {initialPassword&&<Typography.Text copyable>{initialPassword}</Typography.Text>}
 {staff.map(person=><p key={person.id}>{person.email} · {person.role} <Popconfirm title="¿Revocar el acceso?" onConfirm={()=>run(async()=>{await request('/shop/staff/revoke',{id:person.id});setStaff(await request('/shop/staff'))})}><Button>Revocar</Button></Popconfirm></p>)}
 </Card>}
 {page==='Inicio'&&!desktop&&can(role,'catalog')&&<Card title="Catálogo público" style={{marginBottom:20}}>
 <Form layout="vertical" initialValues={state.catalog??{enabled:false,prices:true,products:[]}} onFinish={data=>save({type:'catalog',data})}>
 {field('slug','Enlace de la tienda',<Input addonBefore="/tienda/" placeholder="mi-negocio"/>)}
 {field('whatsapp','WhatsApp con código de país')}
 {field('products','Productos visibles',<Select mode="multiple" options={options(state.products)}/>,false)}
 {field('enabled','Publicar',<Select options={[{label:'Sí',value:true},{label:'No',value:false}]}/>)}
 {field('prices','Mostrar precios',<Select options={[{label:'Sí',value:true},{label:'No',value:false}]}/>)}
 <Button htmlType="submit" type="primary">Guardar catálogo</Button>
 {state.catalog?.enabled&&<Button href={'/tienda/'+state.catalog.slug}>Ver tienda</Button>}
 </Form></Card>}
 {page==='Reportes'&&can(role,'costs')?<Reports state={state}/>:page==='Inicio'?<Row gutter={[16,16]}>{['ARS','USD'].map(c=><Col key={c} xs={24} md={12}><Card title={c}>
 <Statistic title="Ventas" value={state.sales.filter(s=>s.currency===c&&!s.returned).reduce((a,s)=>a+s.total,0)/100}/>
 {can(role,'costs')&&<Statistic title="Ganancia en ventas" value={state.sales.filter(s=>s.currency===c&&!s.returned).reduce((a,s)=>a+s.profit,0)/100}/>}
 <Statistic title="Flujo de caja" value={state.cash.filter(s=>s.currency===c).reduce((a,s)=>a+s.amount,0)/100}/>
 </Card></Col>)}<Col span={24}><Card title="Inventario"><Statistic title="Unidades" value={state.products.reduce((a,p)=>a+p.quantity,0)}/><Statistic title="Stock bajo" value={state.products.filter(p=>p.quantity<=p.minimum).length}/></Card></Col></Row>:<>
 {can(role,actions[page])&&<Card title="Registrar"><Form key={page} form={form} layout="vertical" initialValues={{quantity:1,currency:'ARS',discount:0,deposit:0,amount:0,kind:'Accesorio',method:'Efectivo'}} onFinish={submit}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}>{page==='Garantías'?<>{customer}{field('product','Producto',<Select showSearch optionFilterProp="label" options={options(state.products)}/>)}{field('start','Inicio',<Input type="date"/>)}{field('until','Vencimiento',<Input type="date"/>)}{field('conditions','Condiciones',<Input.TextArea/>)}</>:fields}
 {page==='Inventario'&&<>{field('supplier','Proveedor de la compra',<Select allowClear options={options(state.suppliers)}/>,false)}{field('paid','Pago al proveedor',<InputNumber min={0} precision={2}/>,false)}</>}
 </div><Button type="primary" loading={busy} htmlType="submit">Guardar</Button></Form></Card>}
 {page==='Proveedores'&&<Card title="Compras"><Table rowKey="id" scroll={{x:680}} dataSource={state.purchases??[]} columns={[
 {title:'Proveedor',render:(_,p)=>state.suppliers.find(s=>s.id===p.supplier)?.name},{title:'Producto',dataIndex:'product'},{title:'Moneda',dataIndex:'currency'},
 ...['cost','paid','balance'].map((dataIndex,i)=>({title:['Total','Pago','Saldo'][i],dataIndex,render:(v:number)=>money(v/100)}))
 ]}/></Card>}
 {page==='Inventario'&&can(role,'prices')&&changes.length>0&&<Card title="Actualizar precios">
 <InputNumber min={-100} max={10000} value={percentage} addonAfter="%" onChange={n=>setPercentage(n??0)}/>
 {changes.map(p=><p key={p.id}>{state.products.find(item=>item.id===p.id)?.name} · {money(p.previous/100)} → {money(p.price/100)}</p>)}
 <Popconfirm title="¿Aplicar estos precios?" onConfirm={()=>save({type:'prices',data:{changes}})}><Button>Confirmar</Button></Popconfirm>
 </Card>}
 <Card style={{marginTop:20}}><Input.Search placeholder="Buscar" value={search} onChange={e=>setSearch(e.target.value)}/>
 <Table scroll={{x:'max-content'}} rowKey="id" dataSource={records} rowSelection={page==='Inventario'&&can(role,'prices')?{selectedRowKeys:selected,onChange:keys=>setSelected(keys.map(String))}:undefined} columns={[...columns,{title:'Acciones',render:(_,row)=>{
 const r=row as {id:string,active?:boolean}
 if(page==='Garantías'){
 const w=state.warranties!.find(w=>w.id===r.id)!
 const days=Math.ceil((Date.parse(w.until)-Date.now())/86400000)
 return <Space wrap>{days<0?'Vencida':days<=15?'Vence en '+days+' días':'Vigente'}
 <DocumentButton id={w.id} label="Certificado" lines={['MiSistemaPlus · Garantía',state.customers.find(c=>c.id===w.customer)!.name,state.products.find(p=>p.id===w.product)!.name,w.start+' a '+w.until,w.conditions]}/>
 <Form layout="inline" onFinish={values=>save({type:'claim',data:{warranty:w.id,description:values.description}})}>
 <Form.Item name="description" rules={[{required:true}]}><Input placeholder="Reclamo"/></Form.Item><Button htmlType="submit">Registrar</Button></Form>
 {w.claims.map((claim,i)=><p key={i}>{claim.date.slice(0,10)} · {claim.description}</p>)}</Space>
 }
 if(isSale){
 const sale=state.sales.find(s=>s.id===r.id)!
 return <Space wrap><Receipt sale={sale} state={state}/>{sale.returned}
 {!sale.trade&&!sale.returned&&can(role,'return')&&(['Anulación','Devolución'] as const).map(reason=><Popconfirm key={reason} title={reason+' de la venta completa'} onConfirm={()=>save({type:'return',data:{sale:r.id,reason}})}><Button>{reason}</Button></Popconfirm>)}</Space>
 }
 return page==='Reservas'&&r.active?<Button onClick={()=>save({type:'release',data:{reservation:r.id}})}>Cancelar</Button>:page==='Reparaciones'?<Select style={{width:210}} placeholder="Cambiar estado" options={['EN_DIAGNOSTICO','ESPERANDO_APROBACION','ESPERANDO_REPUESTO','EN_REPARACION','REPARADO','ENTREGADO','CANCELADO'].map(value=>({value,label:value}))} onChange={status=>save({type:'status',data:{repair:r.id,status}})}/>:null
 }}]}/></Card></>}
 </Layout.Content></Layout></Layout></ConfigProvider>
}
