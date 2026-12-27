'use client'
import {useState,useEffect,useCallback} from 'react'
import Image from 'next/image'
import {Button,Form,Input,Select,Table,Typography,Alert,ConfigProvider,Modal,InputNumber,Space,Menu,Drawer,Avatar,Dropdown,Empty,App} from 'antd'
import {AppstoreOutlined,ShopOutlined,WalletOutlined,TagsOutlined,HistoryOutlined,LogoutOutlined,MenuOutlined,PlusOutlined,SearchOutlined,MoreOutlined,UserOutlined,CheckCircleOutlined,PauseCircleOutlined,ClockCircleOutlined,ReloadOutlined,CloudOutlined,DesktopOutlined,EditOutlined,LockOutlined} from '@ant-design/icons'
import {io} from 'socket.io-client'
import {useWebSession} from '../../packages/shared/session'
type Business={id:string,name:string,email:string,mode:string,license:string,active:boolean,expires:string|null,device?:string,last_seen?:string}
type Plan={mode:string,price:number,days:number}
type Payment={id:string,name:string,amount:number,currency:string,method:string,paid:string,license:string,discount:number,promotion?:string,expires?:string}
type Activity={id:number,action:string,created:string,email:string,target:string}
const api=process.env.NEXT_PUBLIC_API_URL
const sections=[
 {key:'Resumen',icon:<AppstoreOutlined/>},
 {key:'Negocios',icon:<ShopOutlined/>},
 {key:'Pagos',icon:<WalletOutlined/>},
 {key:'Planes',icon:<TagsOutlined/>},
 {key:'Actividad',icon:<HistoryOutlined/>}
]
const license:Record<string,string>={trial:'Prueba',monthly:'Mensual',permanent:'Permanente'}
const actions:Record<string,string>={create:'Alta de negocio',activate:'Activación',suspend:'Suspensión',renew:'Renovación',password:'Restablecimiento de contraseña',device:'Liberación de equipo',payment:'Registro de pago',root_credentials_updated:'Actualización de credenciales'}
const date=(d:string)=>new Date(d.length===10?d+'T12:00:00':d).toLocaleDateString('es-AR')
const amount=(value:number,currency='ARS')=>value.toLocaleString('es-AR',{style:'currency',currency,minimumFractionDigits:0})
const logo=<Image className="brand" src="/misistemaplus.png" alt="Mi Sistema Plus" width={2172} height={724} priority/>
export default function Admin(){
 return <ConfigProvider theme={{token:{colorPrimary:'#155df5',borderRadius:9,fontFamily:'Inter, "Segoe UI", Arial, sans-serif',colorText:'#13213b',controlHeight:40},components:{Menu:{itemSelectedBg:'#edf3ff',itemColor:'#50617b'}}}}>
 <App><Panel/></App></ConfigProvider>
}
function Panel(){
 const {modal,message}=App.useApp()
 const auth=useWebSession(api!,'root')
 const {access:token,email,reset}=auth.session??{}
 const send=auth.request
 const [data,setData]=useState<Business[]>([])
 const [plans,setPlans]=useState<Plan[]>([])
 const [payments,setPayments]=useState<Payment[]>([])
 const [audit,setAudit]=useState<Activity[]>([])
 const [error,setError]=useState('')
 const [password,setPassword]=useState('')
 const [page,setPage]=useState('Resumen')
 const [drawer,setDrawer]=useState(false)
 const [search,setSearch]=useState('')
 const [status,setStatus]=useState('Todos')
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(false)
 const [editor,setEditor]=useState<'Negocio'|'Pago'|Plan>()
 const [formId,setFormId]=useState(0)
 const request=useCallback(async(path:string,body?:object,method=body?'POST':'GET')=>{
 try{
 const res=await send(path,body,method)
 if(!res.ok){
 setError(res.status===401?(path==='/auth/login'?'Correo o contraseña incorrectos.':'La sesión venció. Volvé a ingresar.'):res.status===409?'El registro ya existe o la operación no está disponible.':'No se pudo completar la operación ('+res.status+')')
 return
 }
 return res.status===204?true:await res.json()
 }catch{setError('No se pudo conectar con el servidor.')}
 },[send])
 const load=useCallback(async()=>{
 setLoading(true)
 const [businesses,plans,history,payments]=await Promise.all([request('/root/businesses'),request('/root/plans'),request('/root/audit'),request('/root/payments')])
 if(payments)setPayments(payments)
 if(businesses)setData(businesses)
 if(plans)setPlans(plans)
 if(history)setAudit(history)
 setLoading(false)
 },[request])
 useEffect(()=>{
 if(!token||reset)return
 const socket=io(process.env.NEXT_PUBLIC_SOCKET_URL,{path:process.env.NEXT_PUBLIC_SOCKET_PATH,auth:{token}})
 socket.on('connect',load)
 socket.on('business:updated',load)
 load()
 return ()=>{socket.disconnect()}
 },[token,reset,load])
 async function login(values:{email:string,password:string}){
 setError('');setBusy(true)
 try{
 if(reset){
 if(await request('/auth/password',values)){auth.clear();message.success('Contraseña actualizada. Volvé a ingresar.')}
 }else{
 const res=await auth.login(values)
 if(!res.ok)setError(res.status===401?'Correo o contraseña incorrectos.':'No se pudo acceder al panel.')
 }
 }catch{setError('No se pudo conectar con el servidor.')}finally{setBusy(false)}
 }
 if(auth.restoring)return <main className="signin" aria-busy="true">Recuperando sesión…</main>
 if(auth.unavailable)return <main className="signin"><Button onClick={auth.restore}>Reintentar conexión</Button></main>
 if(!token||reset)return <main className="login">
 <aside className="cover"><div className="symbol" aria-hidden="true"><i/><i/><i/><i/></div>
 <div><h1>Tu negocio,<br/>tu sistema.</h1><p>Administrá negocios, licencias y pagos desde un solo lugar.</p></div>
 <span>Desarrollado por Elaritech</span></aside>
 <div className="signin"><section>{logo}
 <h1>{reset?'Nueva contraseña':'Panel de administración'}</h1>
 <p className="muted">{reset?'Elegí una contraseña de al menos seis caracteres.':'Ingresá con tu cuenta de administrador.'}</p>
 {error&&<Alert type="error" showIcon message={error}/>}
 <Form key={String(reset)} layout="vertical" size="large" onFinish={login}>
 {!reset&&<Form.Item label="Correo electrónico" name="email" rules={[{required:true,type:'email',message:'Ingresá un correo válido'}]}><Input autoComplete="username" prefix={<UserOutlined/>} placeholder="nombre@correo.com"/></Form.Item>}
 <Form.Item label="Contraseña" name="password" rules={[{required:true,min:reset?6:1,message:reset?'Ingresá al menos seis caracteres':'Ingresá tu contraseña'}]}><Input.Password autoComplete={reset?'new-password':'current-password'} prefix={<LockOutlined/>}/></Form.Item>
 <Button type="primary" block loading={busy} htmlType="submit">{reset?'Guardar contraseña':'Ingresar'}</Button>
 </Form></section></div></main>
 const go=(key:string)=>{setPage(key);setDrawer(false);setSearch('');setStatus('Todos');setError('')}
 const nav=<div className="nav">{logo}<small>ADMINISTRACIÓN</small>
 <Menu mode="inline" selectedKeys={[page]} items={sections.map(s=>({...s,label:s.key}))} onClick={({key})=>go(key)}/>
 <footer><Button type="text" icon={<LogoutOutlined/>} onClick={async()=>{setData([]);setPayments([]);setAudit([]);setPlans([]);setPassword('');go('Resumen');try{await auth.logout()}catch{setError('No se pudo confirmar el cierre de sesión.')}}}>Cerrar sesión</Button></footer></div>
 const active=data.filter(b=>b.active).length
 const metrics=[
 {label:'Negocios',value:data.length,icon:<ShopOutlined/>,color:'#155df5',bg:'#eaf1ff'},
 {label:'Activos',value:active,icon:<CheckCircleOutlined/>,color:'#0c9666',bg:'#e4f8ee'},
 {label:'En prueba',value:data.filter(b=>b.license==='trial'&&b.active&&b.expires&&Date.parse(b.expires)>Date.now()).length,icon:<ClockCircleOutlined/>,color:'#a66705',bg:'#fff3db'},
 {label:'Suspendidos',value:data.length-active,icon:<PauseCircleOutlined/>,color:'#c34459',bg:'#fff0f3'}
 ]
 const query=search.trim().toLowerCase()
 const businesses=data.filter(b=>(b.name+' '+b.email).toLowerCase().includes(query)&&(status==='Todos'||(status==='Activos'?b.active:!b.active)))
 const open=(value:typeof editor)=>{setFormId(id=>id+1);setEditor(value);setError('')}
 const defaults=typeof editor==='object'?editor:editor==='Negocio'?{mode:'Cloud',license:'trial',industry:'CELULARES',password:'123456'}:{currency:'ARS',discount:0,paid:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'})}
 async function save(values:Record<string,string|number>){
 setBusy(true);setError('')
 const result=editor==='Negocio'?await request('/root/businesses',values):editor==='Pago'?await request('/root/payments',{...values,id:crypto.randomUUID(),amount:Math.round(Number(values.amount)*100),discount:Math.round(Number(values.discount)*100),expires:values.expires||undefined}):await request('/root/plans',{...values,mode:editor?.mode})
 setBusy(false)
 if(!result)return
 if(editor==='Negocio'&&result.password!==undefined){
 setError('El servidor todavía genera la contraseña automáticamente. Usá la contraseña generada para este negocio.')
 setPassword(result.password)
 }
 else message.success('Cambios guardados')
 setEditor(undefined);load()
 }
 function manage(b:Business,action:string,label:string){
 modal.confirm({title:label,content:b.name,okText:'Confirmar',cancelText:'Cancelar',onOk:async()=>{
 const path='/root/businesses/'+b.id
 const result=action==='access'?await request(path,{active:!b.active},'PATCH'):await request(path+'/manage',{action})
 if(result?.password)setPassword(result.password)
 if(result)load()
 }})
 }
 const businessTable=<section className="panel">
 <div className="toolbar"><h2>{page==='Resumen'?'Negocios recientes':businesses.length+' negocios'}</h2>
 {page==='Resumen'?<Button type="link" onClick={()=>go('Negocios')}>Ver todos</Button>:<div className="filters">
 <Input allowClear placeholder="Buscar negocio o correo" prefix={<SearchOutlined/>} value={search} onChange={e=>setSearch(e.target.value)}/>
 <Select value={status} onChange={setStatus} options={['Todos','Activos','Suspendidos'].map(value=>({value,label:value}))}/></div>}</div>
 <Table<Business> rowKey="id" loading={loading} scroll={{x:830}} dataSource={page==='Resumen'?data.slice(0,5):businesses} pagination={page==='Resumen'?false:{pageSize:10,showSizeChanger:false}} locale={{emptyText:<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={query||status!=='Todos'?'Sin coincidencias':'Todavía no hay negocios'}/>}} columns={[
 {title:'Negocio',render:(_,b)=><div className="identity"><Avatar shape="square" size={38}>{b.name.slice(0,2).toUpperCase()}</Avatar><div><strong>{b.name}</strong><p className="muted">{b.email}</p></div></div>},
 {title:'Modalidad',render:(_,b)=><Space>{b.mode==='Cloud'?<CloudOutlined/>:<DesktopOutlined/>}{b.mode}</Space>},
 {title:'Licencia',render:(_,b)=>license[b.license]},
 {title:'Vencimiento',render:(_,b)=>b.expires?date(b.expires):'—'},
 {title:'Estado',render:(_,b)=><span className={'status'+(b.active?'':' off')}>{b.active?'Activo':'Suspendido'}</span>},
 {title:'Acciones',align:'center',render:(_,b)=><Dropdown trigger={['click']} menu={{items:[
 {key:'access',label:b.active?'Suspender':'Activar',danger:b.active},
 ...(b.expires?[{key:'renew',label:'Renovar licencia'}]:[]),
 {key:'password',label:'Restablecer contraseña'},
 ...(b.device?[{key:'device',label:'Liberar equipo'}]:[])
 ],onClick:({key})=>manage(b,key,key==='access'?(b.active?'Suspender acceso':'Activar acceso'):key==='renew'?'Renovar licencia':key==='device'?'Liberar equipo':'Restablecer contraseña')}}><Button type="text" aria-label={'Acciones de '+b.name} icon={<MoreOutlined/>}/></Dropdown>}
 ]}/></section>
 const paymentRows=payments.filter(p=>(p.name+' '+p.method+' '+p.currency).toLowerCase().includes(query))
 const activityRows=audit.filter(a=>(a.email+' '+(actions[a.action]??a.action)+' '+(data.find(b=>b.id===a.target)?.name??'')).toLowerCase().includes(query))
 const filter=<Input allowClear placeholder="Buscar en la tabla" prefix={<SearchOutlined/>} value={search} onChange={e=>setSearch(e.target.value)} style={{maxWidth:260}}/>
 return <div className="shell"><aside className="sidebar">{nav}</aside>
 <Drawer placement="left" width={270} open={drawer} onClose={()=>setDrawer(false)} styles={{body:{padding:0}}}>{nav}</Drawer>
 <div className="workspace"><header className="top">
 <Button className="mobile" icon={<MenuOutlined/>} aria-label="Abrir menú" onClick={()=>setDrawer(true)}/>
 <span className="muted desktop">Panel de administración</span>
 <div className="profile"><Button type="text" aria-label="Actualizar datos" icon={<ReloadOutlined spin={loading}/>} onClick={load}/><Avatar icon={<UserOutlined/>}/><span>{email}</span></div></header>
 <main className="content"><div className="heading"><div><h1>{page==='Resumen'?'Resumen general':page}</h1>
 <p className="muted">{{Resumen:'Estado de tu plataforma',Negocios:'Cuentas comerciales y licencias',Pagos:'Historial de cobros registrados',Planes:'Precios y duración de las pruebas',Actividad:'Últimas acciones administrativas'}[page]}</p></div>
 {['Resumen','Negocios','Pagos'].includes(page)&&<Button type="primary" icon={<PlusOutlined/>} onClick={()=>open(page==='Pagos'?'Pago':'Negocio')}>{page==='Pagos'?'Registrar pago':'Nuevo negocio'}</Button>}</div>
 {error&&!editor&&<Alert showIcon type="error" message={error}/>}
 {page==='Resumen'&&<div className="metrics">{metrics.map(m=><div className="metric" key={m.label}><div className="icon" style={{color:m.color,background:m.bg}}>{m.icon}</div><div><span className="muted">{m.label}</span><strong>{m.value}</strong></div></div>)}</div>}
 {['Resumen','Negocios'].includes(page)&&businessTable}
 {page==='Pagos'&&<section className="panel"><div className="toolbar"><h2>{paymentRows.length} pagos</h2>{filter}</div>
 <div className="totals">{['ARS','USD'].map(currency=><div key={currency}><span className="muted">Ingresos en {currency}</span><strong>{amount(paymentRows.filter(p=>p.currency===currency).reduce((sum,p)=>sum+p.amount,0)/100,currency)}</strong></div>)}</div>
 <Table rowKey="id" loading={loading} scroll={{x:850}} dataSource={paymentRows} columns={[
 {title:'Negocio',render:(_,p)=><><strong>{p.name}</strong>{p.promotion&&<p className="muted">{p.promotion}</p>}</>},{title:'Fecha',render:(_,p)=>date(p.paid)},{title:'Medio',dataIndex:'method'},{title:'Licencia',render:(_,p)=>license[p.license]},{title:'Vencimiento',render:(_,p)=>p.expires?date(p.expires):'—'},{title:'Descuento',render:(_,p)=>amount(p.discount/100,p.currency)},{title:'Importe',render:(_,p)=><strong>{amount(p.amount/100,p.currency)}</strong>}
 ]}/></section>}
 {page==='Planes'&&<section className="panel"><Table rowKey="mode" loading={loading} scroll={{x:560}} pagination={false} dataSource={plans} columns={[
 {title:'Modalidad',dataIndex:'mode'},{title:'Precio',render:(_,p)=>amount(p.price)},{title:'Prueba gratuita',render:(_,p)=>p.days+' días'},{title:'Acciones',render:(_,p)=><Button icon={<EditOutlined/>} onClick={()=>open(p)}>Editar</Button>}
 ]}/></section>}
 {['Resumen','Actividad'].includes(page)&&<section className="panel"><div className="toolbar"><h2>Actividad reciente</h2>{page==='Resumen'?<Button type="link" onClick={()=>go('Actividad')}>Ver actividad</Button>:filter}</div>
 <Table rowKey="id" loading={loading} scroll={{x:680}} pagination={page==='Resumen'?false:{pageSize:10}} dataSource={page==='Resumen'?audit.slice(0,5):activityRows} columns={[
 {title:'Fecha',render:(_,a)=>new Date(a.created).toLocaleString('es-AR')},{title:'Acción',render:(_,a)=>actions[a.action]??a.action},{title:'Usuario',dataIndex:'email'},{title:'Negocio',render:(_,a)=>data.find(b=>b.id===a.target)?.name??'—'}
 ]}/></section>}
 </main></div>
 <Modal open={!!editor} title={editor==='Negocio'?'Nuevo negocio':editor==='Pago'?'Registrar pago':'Editar plan '+editor?.mode} onCancel={()=>setEditor(undefined)} footer={null}>
 {error&&<Alert type="error" message={error}/>}
 {editor&&<Form key={formId} initialValues={defaults} layout="vertical" onFinish={save} preserve={false}>
 {editor==='Negocio'?<>
 <Form.Item name="name" label="Nombre comercial" rules={[{required:true,whitespace:true}]}><Input/></Form.Item>
 <Form.Item name="industry" label="Tipo de negocio" rules={[{required:true}]}><Select options={[{value:'CELULARES',label:'Venta de celulares'}]}/></Form.Item>
 <Form.Item name="email" label="Correo" rules={[{required:true,type:'email',message:'Ingresá un correo válido'}]}><Input autoComplete="off"/></Form.Item>
 <Form.Item name="password" label="Contraseña inicial" extra="El propietario podrá ingresar directamente con esta contraseña." rules={[{required:true,min:6,whitespace:true,message:'Ingresá al menos 6 caracteres'}]}><Input.Password autoComplete="new-password" maxLength={72}/></Form.Item>
 <div className="pair"><Form.Item name="mode" label="Modalidad"><Select options={['Cloud','Desktop'].map(value=>({value,label:value}))}/></Form.Item>
 <Form.Item name="license" label="Licencia"><Select options={Object.entries(license).map(([value,label])=>({value,label}))}/></Form.Item></div>
 </>:editor==='Pago'?<>
 <Form.Item name="business" label="Negocio" rules={[{required:true}]}><Select showSearch optionFilterProp="label" options={data.map(b=>({value:b.id,label:b.name}))}/></Form.Item>
 <div className="pair"><Form.Item name="amount" label="Importe cobrado" rules={[{required:true}]}><InputNumber min={0.01} precision={2} style={{width:'100%'}}/></Form.Item>
 <Form.Item name="currency" label="Moneda"><Select options={['ARS','USD'].map(value=>({value,label:value}))}/></Form.Item>
 <Form.Item name="method" label="Medio de pago" rules={[{required:true}]}><Input/></Form.Item>
 <Form.Item name="discount" label="Descuento" rules={[{required:true}]}><InputNumber min={0} precision={2} style={{width:'100%'}}/></Form.Item>
 <Form.Item name="paid" label="Fecha de pago" rules={[{required:true}]}><Input type="date"/></Form.Item>
 <Form.Item name="expires" label="Próximo vencimiento"><Input type="date"/></Form.Item></div>
 <Form.Item name="promotion" label="Promoción"><Input/></Form.Item>
 </>:<div className="pair"><Form.Item name="price" label="Precio en ARS" rules={[{required:true}]}><InputNumber min={0} precision={0} style={{width:'100%'}}/></Form.Item>
 <Form.Item name="days" label="Días de prueba" rules={[{required:true}]}><InputNumber min={1} max={365} precision={0} style={{width:'100%'}}/></Form.Item></div>}
 <Space><Button onClick={()=>setEditor(undefined)}>Cancelar</Button><Button type="primary" htmlType="submit" loading={busy}>{editor==='Negocio'?'Crear negocio':editor==='Pago'?'Registrar pago':'Guardar cambios'}</Button></Space>
 </Form>}</Modal>
 <Modal title="Contraseña inicial" open={!!password} onCancel={()=>setPassword('')} onOk={()=>setPassword('')} cancelButtonProps={{style:{display:'none'}}} okText="Cerrar"><Typography.Text copyable>{password}</Typography.Text></Modal>
 </div>
}
