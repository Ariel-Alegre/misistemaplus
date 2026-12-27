import {useState,useEffect,type ReactNode,type ComponentType} from 'react'
import {Button,Card,Form,Input,InputNumber,Select,Table,Typography,Alert,ConfigProvider,Layout,Menu,Row,Col,Statistic,theme,Drawer,Grid,Space,Popconfirm,Modal} from 'antd'
import {useLocation,useNavigate} from 'react-router-dom'
import {io} from 'socket.io-client'
import type {State,Operation} from '../modules/celulares/index'
import {can,roles} from '../shared/index'
import {Cart,Receipt,DocumentButton} from './checkout'
import {Reports} from './reports'
import {useWebSession} from '../shared/session'
type Credentials={email:string,password:string}
type Desktop={resume:()=>Promise<State|null>,backups:(value?:number)=>Promise<{hours:number,history:string[],folder:string}>,login:(credentials:Credentials)=>Promise<State|'reset'>,password:(password:string)=>Promise<void>,read:()=>Promise<State>,write:(op:Operation)=>Promise<State>,logout:()=>Promise<void>,backup:()=>Promise<void>,restore:()=>Promise<State>}
declare global{interface Window{desktop?:Desktop}}
const desktop=window.desktop
const api=import.meta.env.VITE_API_URL
const sections=['Inicio','Inventario','Clientes','Proveedores','Ventas','Permutas','Reservas','Reparaciones','Caja','Garantías','Reportes']
const money=(value:number)=>value.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})
const cents=(value:number)=>Math.round(value*100)
type Branding={
 logo:ReactNode
 icons:Record<string,ReactNode>
 descriptions:Record<string,string>
 Navigation:ComponentType<{pages:string[],page:string,go:(key:string)=>void,icons:Record<string,ReactNode>,logo:ReactNode}>
 Header:ComponentType<{email?:string,role:string,dark:boolean,setDark:(value:boolean)=>void,account:()=>void,logout:()=>void,menu:()=>void,wide:boolean,logo:ReactNode}>
 Dashboard:ComponentType<{state:State,role:string,go:(page:string)=>void}>
 Entry:ComponentType<{state:State,page:string}>
 EntryTitle:ComponentType<{page:string,icon:ReactNode}>
 Photos:ComponentType<{ids:string[],read:(id:string)=>Promise<Blob>,add?:(files:File[])=>Promise<void>}>
 records:(page:string,state:State,role:string)=>{rows:{id:string}[],columns:{title:string,dataIndex:string,render:(value:unknown,row:{id:string})=>ReactNode}[]}
}
export function Shop({branding}:{branding?:Branding}={}){
 const [state,setState]=useState<State>()
 const [resuming,setResuming]=useState(!!desktop)
 const [copies,setCopies]=useState<{hours:number,history:string[],folder:string}>()
 const [role,setRole]=useState('PROPIETARIO')
 const [staff,setStaff]=useState<{email:string,id:string,role:string}[]>([])
 const [initialPassword,setInitialPassword]=useState('')
 const auth=useWebSession(api,'shop',!desktop)
 const token=auth.session?.access
 const [desktopReset,setDesktopReset]=useState(false)
 const reset=desktop?desktopReset:!!auth.session?.reset
 const [error,setError]=useState('')
 const [dark,setDark]=useState(()=>!!branding&&localStorage.getItem('msp-theme')==='dark')
 useEffect(()=>{if(branding)localStorage.setItem('msp-theme',dark?'dark':'light')},[branding,dark])
 const [open,setOpen]=useState(false)
 const [register,setRegister]=useState(false)
 const [account,setAccount]=useState(false)
 const [busy,setBusy]=useState(false)
 const [search,setSearch]=useState('')
 const [filter,setFilter]=useState<string>()
 const [selected,setSelected]=useState<string[]>([])
 const [percentage,setPercentage]=useState(0)
 const [form]=Form.useForm()
 const navigate=useNavigate()
 const location=useLocation()
 const route=(label:string)=>'/'+label.toLowerCase().replace('í','i').replace('á','a')
 const available=[...sections]
 if(branding&&role==='PROPIETARIO')available.push('Empleados')
 if(branding&&can(role,'catalog'))available.push('Catálogo')
 const page=available.find(label=>route(label)===location.pathname)??'Inicio'
 const wide=Grid.useBreakpoint().lg
 useEffect(()=>{
 if(page==='Empleados'&&token&&!auth.session?.reset)void run(async()=>setStaff(await request('/shop/staff')))
 },[page,token,auth.session?.reset])
 const go=(key:string)=>{setSearch('');setFilter(undefined);setOpen(false);setRegister(false);navigate(route(key))}
 async function request(path:string,body?:object){
 const res=await auth.request(path,body)
 if(res.status===401){setState(undefined);auth.clear()}
 if(!res.ok){
 const detail=await res.json().catch(()=>null)
 if(detail?.fields&&register){
 form.setFields(detail.fields)
 form.scrollToField(detail.fields[0].name,{focus:true})
 }
 throw Error(detail?.message??(res.status===403?'No tenés permiso para esta operación.':res.status===401?'Volvé a ingresar para continuar.':res.status===400?'Revisá los datos del formulario.':'No se pudo guardar. Intentá nuevamente.'))
 }
 return res.status===204?undefined:res.json()
 }
 async function run(action:()=>Promise<void>){
 setBusy(true);setError('')
 try{await action()}catch(e){setError(e instanceof Error?e.message:'Error de conexión')}finally{setBusy(false)}
 }
 useEffect(()=>{
 if(!desktop)return
 desktop.resume().then(value=>{if(value)setState(value)}).catch(()=>setError('No se pudo recuperar la sesión local')).finally(()=>setResuming(false))
 },[])
 useEffect(()=>{
 if(desktop)return
 if(!token){setState(undefined);return}
 if(auth.session?.reset)return
 setRole(auth.session?.role??'PROPIETARIO')
 const sync=()=>run(async()=>setState(await request('/shop')))
 const socket=io(import.meta.env.VITE_SOCKET_URL,{auth:{token},path:import.meta.env.VITE_SOCKET_PATH})
 socket.on('connect',sync)
 socket.on('dashboard:updated',sync)
 socket.on('disconnect',reason=>{if(reason==='io server disconnect'){auth.clear();setState(undefined)}})
 sync()
 return ()=>{socket.disconnect()}
 },[token,auth.session?.reset])
 async function save(command:Operation['command']|{type:'photos',data:{kind:'repair'|'product',target:string}},photos:File[]=[]){
 const op={id:crypto.randomUUID(),command}
 const body=new FormData()
 if(photos.length){
 body.append('operation',JSON.stringify(op))
 for(const photo of photos)body.append('photos',photo)
 }
 const persist=async()=>{
 setState(desktop?await desktop.write(op as Operation):await request('/shop',photos.length?body:op))
 if(command.type!=='photos'){form.resetFields();setRegister(false)}
 }
 if(command.type==='photos')return persist()
 await run(persist)
 }
 async function readPhoto(id:string){
 const res=await auth.request('/shop/photos/'+id)
 if(!res.ok)throw Error('Foto no disponible')
 return res.blob()
 }
 const title=<Typography.Title level={3} style={{margin:0}}>MiSistema<span style={{color:'#246bff'}}>Plus</span></Typography.Title>
 const alert=error&&<Alert type="error" message={error} showIcon/>
 if(resuming||auth.restoring||(!desktop&&token&&!auth.session?.reset&&!state&&busy))return <main aria-busy="true">Recuperando sesión…</main>
 if(auth.unavailable)return <Button onClick={auth.restore}>Reintentar conexión</Button>
 if(!state)return <main className={branding?'web-login':undefined} style={branding?undefined:{maxWidth:430,margin:'10vh auto',padding:20}}>
 {branding&&<aside><h1>Tu negocio,<br/>tu sistema.</h1><p>Gestioná tus ventas, inventario y reparaciones.</p></aside>}
 <section>{branding?.logo??title}{!branding&&<p>Tu negocio, tu sistema.</p>}{alert}
 <Card title={reset?'Cambiar contraseña inicial':'Ingresar'}>
 <Form key={String(reset)} layout="vertical" onFinish={values=>run(async()=>{
 if(reset){if(desktop)await desktop.password(values.password);else await request('/auth/password',values);setDesktopReset(false);auth.clear();return}
 if(desktop){const result=await desktop.login(values);if(result==='reset')setDesktopReset(true);else setState(result);return}
 const result=await auth.login(values)
 if(!result.ok)throw Error('Correo o contraseña incorrectos')
 })}>
 {!reset&&<Form.Item name="email" label="Correo" rules={[{required:true,type:'email'}]}><Input/></Form.Item>}
 <Form.Item name="password" label={reset?'Nueva contraseña':'Contraseña'} rules={[{required:true,min:reset?12:1,message:reset?'Ingresá al menos 12 caracteres':'Ingresá tu contraseña'}]}><Input.Password autoComplete={reset?'new-password':'current-password'}/></Form.Item>
 <Button type="primary" htmlType="submit" loading={busy}>{reset?'Guardar':'Ingresar'}</Button>
 </Form></Card></section></main>
 const actions:Record<string,string>={Inventario:'product',Clientes:'customer',Proveedores:'supplier',Ventas:'sale',Permutas:'trade',Reservas:'reserve',Reparaciones:'repair',Caja:'cash',Garantías:'warranty',Reportes:'costs'}
 const pages=available.filter(key=>['Inicio','Inventario','Empleados','Catálogo'].includes(key)||can(role,actions[key]))
 const menu=branding?<branding.Navigation pages={pages} page={page} go={go} icons={branding.icons} logo={branding.logo}/>:<Menu selectedKeys={[page]} items={pages.map(key=>({key,label:key}))} onClick={({key})=>go(key)}/>
 const logout=()=>run(async()=>{setState(undefined);setStaff([]);setInitialPassword('');if(desktop)await desktop.logout();else await auth.logout()})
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
 for(const key of Object.keys(data))if(data[key]===''||data[key]==null)delete data[key]
 for(const key of ['amount','deposit','price','cost','valuation','repairs','discount','paid'])if(key in data&&data[key]!=null)data[key]=cents(Number(data[key]))
 const device={brand:v.brand,model:v.model,imei:v.imei,imei2:v.imei2,condition:v.condition,storage:v.storage}
 if(page==='Inventario')Object.assign(data,{phone:v.kind==='Celular'?device:undefined})
 if(isSale){
 const checkout=v as unknown as {items:{id:string,quantity:number}[],payments:{amount:number,method:string,currency:string}[]}
 Object.assign(data,{items:page==='Ventas'?checkout.items:[{id:v.product,quantity:1}],
 payments:checkout.payments.map(p=>({...p,amount:cents(p.amount)})),
 received:{name:[v.brand,v.model].filter(Boolean).join(' ')||'Celular recibido',category:'Celulares',quantity:1,phone:device,price:data.price,cost:0,currency:v.currency}})
 }
 const types:Record<string,string>={Inventario:'product',Clientes:'customer',Proveedores:'supplier',Ventas:'sale',Permutas:'trade',Reservas:'reserve',Reparaciones:'repair',Caja:'cash',Garantías:'warranty',Reportes:'costs'}
 save({type:types[page],data} as Operation['command'],form.getFieldValue('photos')??[])
 }
 const list:Record<string,{id:string}[]>={Inventario:state.products,Clientes:state.customers,Proveedores:state.suppliers,Ventas:state.sales,Permutas:state.sales.filter(s=>s.trade),Reservas:state.reservations,Reparaciones:state.repairs,Caja:state.cash,Garantías:(state.warranties??[]).map(w=>({...w,name:state.customers.find(c=>c.id===w.customer)?.name,device:state.products.find(p=>p.id===w.product)?.name}))}
 const labels:Record<string,string>={name:'Nombre',phone:'Teléfono',category:'Categoría',quantity:'Stock',price:'Precio',currency:'Moneda',cost:'Costo',total:'Total',balance:'Saldo',profit:'Ganancia',date:'Fecha',device:'Equipo',problem:'Problema',status:'Estado',deposit:'Seña',until:'Vence',description:'Concepto',amount:'Importe',method:'Medio',active:'Activa',start:'Inicio',conditions:'Condiciones'}
 const view=branding?.records(page,state,role)
 const rows=view?.rows??list[page]??[]
 const filterKey=page==='Inventario'?'stock':page==='Caja'?'method':'status'
 const values=[...new Set(rows.map(row=>Reflect.get(row,filterKey)).filter(Boolean))]
 const records=rows.filter(row=>(!filter||Reflect.get(row,filterKey)===filter)&&JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
 const columns=Object.entries(labels).filter(([key])=>records.some(row=>key in row)).map(([key,title])=>({title,dataIndex:key,render:(v:unknown)=>typeof v==='number'&&key!=='quantity'?money(v/100):typeof v==='object'&&v?'imei' in v?String(v.imei):'':typeof v==='boolean'?v?'Sí':'No':String(v??'')}))
 const entryForm=<Form key={page} form={form} layout="vertical" preserve={false} scrollToFirstError initialValues={{quantity:1,minimum:0,currency:'ARS',discount:0,deposit:0,amount:0,kind:'Accesorio',method:'Efectivo'}} onFinish={submit}>
 {branding?<branding.Entry state={state} page={page}/>:<>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}>{page==='Garantías'?<>{customer}{field('product','Producto',<Select showSearch optionFilterProp="label" options={options(state.products)}/>)}{field('start','Inicio',<Input type="date"/>)}{field('until','Vencimiento',<Input type="date"/>)}{field('conditions','Condiciones',<Input.TextArea/>)}</>:fields}
 {page==='Inventario'&&<>{field('supplier','Proveedor de la compra',<Select allowClear options={options(state.suppliers)}/>,false)}{field('paid','Pago al proveedor',<InputNumber min={0} precision={2}/>,false)}</>}
 </div></>}
 <div className="entry-actions">{branding&&<Button onClick={()=>{setRegister(false);setError('')}}>Cancelar</Button>}<Button type="primary" loading={busy} htmlType="submit">Guardar</Button></div></Form>
 return <ConfigProvider theme={{algorithm:dark?theme.darkAlgorithm:theme.defaultAlgorithm,token:{colorPrimary:'#155df5',borderRadius:10,fontFamily:'"Segoe UI", Arial, sans-serif'}}}>
 <Layout className={branding?'web-shop'+(dark?' dark':''):undefined} style={{minHeight:'100vh'}}>{wide?<Layout.Sider width={branding?240:200} theme={dark?'dark':'light'} collapsible>{menu}</Layout.Sider>:<Drawer placement="left" width={270} open={open} onClose={()=>setOpen(false)}>{menu}</Drawer>}
 <Layout><Layout.Content style={{padding:20,minWidth:0}}>
 {branding?<branding.Header email={auth.session?.email} role={role} dark={dark} setDark={setDark} wide={!!wide} logo={branding.logo} menu={()=>setOpen(true)} account={()=>{setError('');setAccount(true)}} logout={logout}/>:<Space wrap className="shop-bar">{!wide&&<Button onClick={()=>setOpen(true)}>Menú</Button>}{title}<Button onClick={()=>setDark(!dark)}>{dark?'Claro':'Oscuro'}</Button>
 {desktop&&<><Button onClick={()=>run(()=>desktop.backup())}>Copia</Button><Button onClick={()=>run(async()=>setState(await desktop.restore()))}>Restaurar</Button></>}
 <Button onClick={logout}>Salir</Button></Space>}
 <Modal className="account-dialog" title="Mi cuenta" open={account} footer={null} onCancel={()=>setAccount(false)} destroyOnHidden centered>
 <p className="account-email">{auth.session?.email}</p>
 {error&&<Alert type="error" message={error}/>}
 <Form layout="vertical" onFinish={values=>run(async()=>{
 await request('/auth/password',values)
 setAccount(false);setState(undefined);auth.clear()
 })}>
 <Form.Item label="Nueva contraseña" name="password" rules={[{required:true,min:12,message:'Ingresá al menos 12 caracteres'}]}><Input.Password autoComplete="new-password"/></Form.Item>
 <Form.Item label="Confirmar contraseña" name="confirmation" dependencies={['password']} rules={[{required:true},({getFieldValue})=>({validator:(_,value)=>value===getFieldValue('password')?Promise.resolve():Promise.reject(new Error('Las contraseñas no coinciden'))})]}><Input.Password autoComplete="new-password"/></Form.Item>
 <div className="entry-actions"><Button onClick={()=>setAccount(false)}>Cancelar</Button><Button type="primary" htmlType="submit" loading={busy}>Cambiar contraseña</Button></div>
 </Form></Modal>
 <div className="shop-heading"><div><Typography.Title level={2}><span aria-hidden="true">{branding?.icons[page]}</span>{page}</Typography.Title>
 {branding&&<p>{branding.descriptions[page]}</p>}</div>
 {branding&&page!=='Reportes'&&can(role,actions[page])&&<Button type="primary" onClick={()=>{setError('');setRegister(true)}}>Registrar</Button>}</div>{!register&&!account&&alert}
 {page==='Inicio'&&desktop&&<Card title="Copias automáticas">
 <Button onClick={()=>run(async()=>setCopies(await desktop.backups()))}>Configuración e historial</Button>
 {copies&&<><p>{copies.folder}</p><Select value={copies.hours} onChange={hours=>run(async()=>setCopies(await desktop.backups(hours)))} options={[0,1,6,12,24,168].map(value=>({value,label:value?'Cada '+value+' horas':'Desactivadas'}))}/>
 {copies.history.map(date=><p key={date}>{date}</p>)}</>}
 </Card>}
 {page===(branding?'Empleados':'Inicio')&&!desktop&&role==='PROPIETARIO'&&<Card title="Empleados" style={{marginBottom:20}}>
 <Form layout="vertical" className="staff-form" onFinish={values=>run(async()=>{
 const result=await request('/shop/staff',values)
 setInitialPassword(result.password)
 setStaff(await request('/shop/staff'))
 })}>
 {field('email','Correo')}{select('role','Rol',Object.keys(roles))}
 <Button type="primary" htmlType="submit" loading={busy}>Crear empleado</Button>
 </Form>
 {initialPassword&&<Alert type="success" closable onClose={()=>setInitialPassword('')} message={<>Contraseña inicial <Typography.Text copyable>{initialPassword}</Typography.Text></>}/>}
 <Table rowKey="id" dataSource={staff} scroll={{x:500}} locale={{emptyText:'Todavía no hay empleados'}} columns={[
 {title:'Correo',dataIndex:'email'},{title:'Rol',render:(_,p)=>p.role.toLowerCase()},
 {title:'Acceso',render:(_,p)=><Popconfirm title="¿Revocar el acceso?" onConfirm={()=>run(async()=>{await request('/shop/staff/revoke',{id:p.id});setStaff(await request('/shop/staff'))})}><Button danger>Revocar</Button></Popconfirm>}
 ]}/>
 </Card>}
 {page===(branding?'Catálogo':'Inicio')&&!desktop&&can(role,'catalog')&&<Card title="Catálogo público" style={{marginBottom:20}}>
 <Form layout="vertical" className="catalog-form" initialValues={state.catalog??{enabled:false,prices:true,products:[]}} onFinish={data=>save({type:'catalog',data})}>
 {field('slug','Enlace de la tienda',<Input addonBefore="/tienda/" placeholder="mi-negocio"/>)}
 {field('whatsapp','WhatsApp con código de país')}
 {field('products','Productos visibles',<Select mode="multiple" options={options(state.products)}/>,false)}
 {field('enabled','Publicar',<Select options={[{label:'Sí',value:true},{label:'No',value:false}]}/>)}
 {field('prices','Mostrar precios',<Select options={[{label:'Sí',value:true},{label:'No',value:false}]}/>)}
 <Space wrap><Button htmlType="submit" type="primary" loading={busy}>Guardar catálogo</Button>
 {state.catalog?.enabled&&<Button href={'/tienda/'+state.catalog.slug}>Ver tienda</Button>}
 </Space></Form>
 {branding&&<Table rowKey="id" scroll={{x:480}} dataSource={state.products.filter(p=>state.catalog?.products.includes(p.id))} locale={{emptyText:'No hay productos seleccionados'}} columns={[
 {title:'Producto',dataIndex:'name'},{title:'Stock',dataIndex:'quantity'},
 {title:'Visibilidad',render:(_,p)=>state.catalog?.enabled&&p.quantity>0&&!p.reserved?'Publicado':'Oculto'}
 ]}/>}
 </Card>}
 {['Empleados','Catálogo'].includes(page)?null:page==='Reportes'&&can(role,'costs')?<Reports state={state}/>:page==='Inicio'&&branding?<branding.Dashboard state={state} role={role} go={go}/>:page==='Inicio'?<Row gutter={[16,16]}>{['ARS','USD'].map(c=><Col key={c} xs={24} md={12}><Card title={c}>
 <Statistic title="Ventas" value={state.sales.filter(s=>s.currency===c&&!s.returned).reduce((a,s)=>a+s.total,0)/100}/>
 {can(role,'costs')&&<Statistic title="Ganancia en ventas" value={state.sales.filter(s=>s.currency===c&&!s.returned).reduce((a,s)=>a+s.profit,0)/100}/>}
 <Statistic title="Flujo de caja" value={state.cash.filter(s=>s.currency===c).reduce((a,s)=>a+s.amount,0)/100}/>
 </Card></Col>)}<Col span={24}><Card title="Inventario"><Statistic title="Unidades" value={state.products.reduce((a,p)=>a+p.quantity,0)}/><Statistic title="Stock bajo" value={state.products.filter(p=>p.quantity<=p.minimum).length}/></Card></Col></Row>:<>
 {can(role,actions[page])&&(branding?<Modal className="entry-dialog" open={register} width={isSale||page==='Inventario'?820:620} title={<branding.EntryTitle page={page} icon={branding.icons[page]}/>} footer={null} destroyOnHidden centered onCancel={()=>{setRegister(false);setError('')}}>
 {alert}{entryForm}</Modal>:<Card title="Registrar">{entryForm}</Card>)}
 {page==='Proveedores'&&<Card title="Compras"><Table rowKey="id" scroll={{x:680}} dataSource={state.purchases??[]} columns={[
 {title:'Proveedor',render:(_,p)=>state.suppliers.find(s=>s.id===p.supplier)?.name},{title:'Producto',dataIndex:'product'},{title:'Moneda',dataIndex:'currency'},
 ...['cost','paid','balance'].map((dataIndex,i)=>({title:['Total','Pago','Saldo'][i],dataIndex,render:(v:number)=>money(v/100)}))
 ]}/></Card>}
 {page==='Inventario'&&can(role,'prices')&&changes.length>0&&<Card title="Actualizar precios">
 <InputNumber min={-100} max={10000} value={percentage} addonAfter="%" onChange={n=>setPercentage(n??0)}/>
 {changes.map(p=><p key={p.id}>{state.products.find(item=>item.id===p.id)?.name} · {money(p.previous/100)} → {money(p.price/100)}</p>)}
 <Popconfirm title="¿Aplicar estos precios?" onConfirm={()=>save({type:'prices',data:{changes}})}><Button>Confirmar</Button></Popconfirm>
 </Card>}
 <Card className="registry"><div className="registry-tools">
 {branding&&<strong>{records.length} {records.length===1?'registro':'registros'}</strong>}
 <Input.Search allowClear placeholder={'Buscar en '+page.toLowerCase()} value={search} onChange={e=>setSearch(e.target.value)}/>
 {branding&&values.length>0&&<Select allowClear placeholder={filterKey==='method'?'Medio de pago':'Estado'} value={filter} onChange={setFilter} options={values.map(value=>({label:String(value).replaceAll('_',' '),value}))}/>}
 </div>
 <Table scroll={{x:'max-content'}} rowKey="id" dataSource={records} locale={{emptyText:search||filter?'Sin coincidencias':'Todavía no hay registros'}} rowSelection={page==='Inventario'&&can(role,'prices')?{selectedRowKeys:selected,onChange:keys=>setSelected(keys.map(String))}:undefined} columns={[...(view?.columns??columns),...((['Ventas','Permutas','Reservas','Reparaciones','Garantías'].includes(page)||branding&&page==='Inventario')?[{title:'Acciones',render:(_:unknown,row:object)=>{
 const r=row as {id:string,active?:boolean}
 const kind=page==='Reparaciones'?'repair':'product'
 const photos=branding&&['Inventario','Reparaciones','Permutas'].includes(page)?<branding.Photos
 ids={(kind==='repair'?state.repairs:state.products).find(item=>item.id===r.id)?.photos??[]}
 read={readPhoto} add={can(role,kind)?files=>save({type:'photos',data:{kind,target:r.id}},files):undefined}/>:null
 if(page==='Inventario')return photos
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
 return <Space wrap>{photos}<Receipt sale={sale} state={state}/>{sale.returned}
 {!sale.trade&&!sale.returned&&can(role,'return')&&(['Anulación','Devolución'] as const).map(reason=><Popconfirm key={reason} title={reason+' de la venta completa'} onConfirm={()=>save({type:'return',data:{sale:r.id,reason}})}><Button>{reason}</Button></Popconfirm>)}</Space>
 }
 return page==='Reservas'&&r.active?<Button onClick={()=>save({type:'release',data:{reservation:r.id}})}>Cancelar</Button>:page==='Reparaciones'?<Space>{photos}<Select style={{width:210}} placeholder="Cambiar estado" options={['EN_DIAGNOSTICO','ESPERANDO_APROBACION','ESPERANDO_REPUESTO','EN_REPARACION','REPARADO','ENTREGADO','CANCELADO'].map(value=>({value,label:value}))} onChange={status=>save({type:'status',data:{repair:r.id,status}})}/></Space>:null
 }}]:[])]}/></Card></>}
 </Layout.Content></Layout></Layout></ConfigProvider>
}
