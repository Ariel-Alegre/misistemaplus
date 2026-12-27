'use client'
import {useState,useEffect} from 'react'
import {Button,Card,Form,Input,Select,Table,Typography,Popconfirm,Alert,ConfigProvider,Modal,InputNumber,Space,Statistic,Row,Col} from 'antd'
import {io} from 'socket.io-client'
type Business={id:string,name:string,email:string,mode:string,license:string,active:boolean,expires:string,device?:string,last_seen?:string}
const api=process.env.NEXT_PUBLIC_API_URL
export default function Admin(){
 const [token,setToken]=useState('')
 const [reset,setReset]=useState(false)
 const [data,setData]=useState<Business[]>([])
 const [plans,setPlans]=useState<{mode:string,price:number,days:number}[]>([])
 const [payments,setPayments]=useState<{id:string,name:string,amount:number,currency:string,method:string,paid:string,license:string}[]>([])
 const [audit,setAudit]=useState<{id:number,action:string,created:string,email:string,target:string}[]>([])
 const [error,setError]=useState('')
 const [password,setPassword]=useState('')
 const [form]=Form.useForm()
 async function request(path:string,body?:object,method=body?'POST':'GET'){
 try{
 const res=await fetch(api+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)})
 if(!res.ok){
 if(res.status===401)setToken('')
 setError(res.status===409?'El correo ya está registrado':'No se pudo completar la operación ('+res.status+')')
 return
 }
 setError('')
 return res.status===204?true:await res.json()
 }catch{setError('No se pudo conectar con el servidor')}
 }
 useEffect(()=>{
 if(!token||reset)return
 const load=async()=>{
 const [businesses,plans,history,payments]=await Promise.all([request('/root/businesses'),request('/root/plans'),request('/root/audit'),request('/root/payments')])
 if(payments)setPayments(payments)
 if(businesses)setData(businesses)
 if(plans)setPlans(plans)
 if(history)setAudit(history)
 }
 const socket=io(process.env.NEXT_PUBLIC_SOCKET_URL,{path:process.env.NEXT_PUBLIC_SOCKET_PATH,auth:{token}})
 socket.on('connect',load)
 socket.on('business:updated',load)
 load()
 return ()=>{socket.disconnect()}
 },[token,reset])
 return <ConfigProvider theme={{token:{colorPrimary:'#165df5',borderRadius:10}}}>
 <main style={{maxWidth:1100,margin:'auto',padding:24}}>
 <Typography.Title level={2}>MiSistema<span style={{color:'#165df5'}}>Plus</span> · Administración</Typography.Title>
 {error&&<Alert type="error" message={error}/>}
 {token&&<Button onClick={async()=>{await request('/auth/logout',{});setToken('');setData([]);setPassword('')}}>Cerrar sesión</Button>}
 {!token||reset?<Card style={{maxWidth:440,margin:'5vh auto'}} title={reset?'Elegí una nueva contraseña':'Ingresá al panel'}>
 <Form key={String(reset)} layout="vertical" onFinish={async values=>{
 const result=await request(reset?'/auth/password':'/auth/login',values)
 if(!result)return
 if(reset){setToken('');setReset(false);return}
 if(result.role!=='ROOT'){setError('Acceso exclusivo del administrador');return}
 setToken(result.access);setReset(result.reset)
 }}>
 {!reset&&<Form.Item label="Correo" name="email" rules={[{required:true,type:'email'}]}><Input/></Form.Item>}
 <Form.Item label="Contraseña" name="password" rules={[{required:true,min:reset?12:1}]}><Input.Password/></Form.Item>
 <Button type="primary" htmlType="submit">{reset?'Guardar':'Ingresar'}</Button>
 </Form></Card>:<>
 <Row gutter={[12,12]} style={{marginBlock:20}}>{Object.entries({
 Activos:data.filter(b=>b.active).length,Suspendidos:data.filter(b=>!b.active).length,
 Cloud:data.filter(b=>b.mode==='Cloud').length,Desktop:data.filter(b=>b.mode==='Desktop').length,
 Pruebas:data.filter(b=>b.license==='trial').length,Permanentes:data.filter(b=>b.license==='permanent').length
 }).map(([title,value])=><Col key={title} xs={12} md={8} lg={4}><Card><Statistic title={title} value={value}/></Card></Col>)}</Row>
 <Card title="Planes">{plans.map(plan=><Form key={plan.mode} initialValues={plan} layout="inline" onFinish={values=>request('/root/plans',{...values,mode:plan.mode})}>
 <Form.Item name="price" label={plan.mode+' · ARS'} rules={[{required:true}]}><InputNumber min={0} precision={0}/></Form.Item>
 <Form.Item name="days" label="Días de prueba" rules={[{required:true}]}><InputNumber min={1} max={365} precision={0}/></Form.Item>
 <Button htmlType="submit">Guardar</Button>
 </Form>)}</Card>
 <Card title="Nuevo negocio de celulares" style={{marginBlock:20}}>
 <Form form={form} layout="vertical" initialValues={{mode:'Cloud',license:'trial'}} onFinish={async values=>{
 const result=await request('/root/businesses',values)
 if(result){setPassword(result.password);form.resetFields();setData(await request('/root/businesses')??data)}
 }}>
 <Form.Item label="Nombre comercial" name="name" rules={[{required:true}]}><Input/></Form.Item>
 <Form.Item label="Correo del propietario" name="email" rules={[{required:true,type:'email'}]}><Input/></Form.Item>
 <Form.Item label="Modalidad" name="mode"><Select options={['Cloud','Desktop'].map(value=>({value,label:value}))}/></Form.Item>
 <Form.Item label="Licencia" name="license"><Select options={[{value:'trial',label:'Prueba'},{value:'monthly',label:'Mensual'},{value:'permanent',label:'Permanente'}]}/></Form.Item>
 <Button type="primary" htmlType="submit">Crear negocio</Button>
 </Form></Card>
 <Card title={data.length+' negocios'}>
 <Table rowKey="id" scroll={{x:780}} dataSource={data} columns={[
 {title:'Negocio',dataIndex:'name'},{title:'Correo',dataIndex:'email'},{title:'Plan',dataIndex:'mode'},
 {title:'Vencimiento',render:(_,b)=>b.expires?new Date(b.expires).toLocaleDateString('es-AR'):'Permanente'},
 {title:'Estado',render:(_,b)=>b.active?'Activo':'Suspendido'},
 {title:'Acción',render:(_,b)=><Space wrap><Popconfirm title="¿Cambiar el acceso?" onConfirm={async()=>{
 if(await request('/root/businesses/'+b.id,{active:!b.active},'PATCH'))setData(await request('/root/businesses')??data)
 }}><Button>{b.active?'Suspender':'Activar'}</Button></Popconfirm>
 {Object.entries({renew:'Renovar',password:'Restablecer contraseña',device:'Liberar equipo'}).filter(([key])=>key==='password'||key==='device'&&b.device||key==='renew'&&b.expires).map(([action,label])=><Popconfirm key={action} title={label+' · '+b.name} onConfirm={async()=>{
 const result=await request('/root/businesses/'+b.id+'/manage',{action})
 if(result?.password)setPassword(result.password)
 }}><Button>{label}</Button></Popconfirm>)}</Space>}
 ]}/></Card>
 <Card title="Pagos manuales">
 <Form layout="vertical" initialValues={{currency:'ARS',discount:0}} onFinish={async values=>request('/root/payments',{...values,id:crypto.randomUUID(),amount:Math.round(values.amount*100),discount:Math.round(values.discount*100)})}>
 <Form.Item name="business" label="Negocio" rules={[{required:true}]}><Select options={data.map(b=>({label:b.name,value:b.id}))}/></Form.Item>
 <Row gutter={12}>{['amount','discount'].map((key,i)=><Col key={key} xs={24} md={8}><Form.Item name={key} label={i?'Descuento':'Importe cobrado'} rules={[{required:true}]}><InputNumber min={0} precision={2}/></Form.Item></Col>)}
 <Col xs={24} md={8}><Form.Item name="currency" label="Moneda"><Select options={['ARS','USD'].map(value=>({value,label:value}))}/></Form.Item></Col></Row>
 <Form.Item name="method" label="Medio" rules={[{required:true}]}><Input/></Form.Item>
 <Form.Item name="paid" label="Fecha" rules={[{required:true}]}><Input type="date"/></Form.Item>
 <Form.Item name="expires" label="Próximo vencimiento"><Input type="date"/></Form.Item>
 <Form.Item name="promotion" label="Promoción"><Input/></Form.Item>
 <Button type="primary" htmlType="submit">Registrar pago</Button>
 </Form>
 {['ARS','USD'].map(currency=><Statistic key={currency} title={'Ingresos · '+currency} value={payments.filter(p=>p.currency===currency).reduce((n,p)=>n+p.amount,0)/100}/>)}
 <Table rowKey="id" scroll={{x:620}} dataSource={payments} columns={[{title:'Negocio',dataIndex:'name'},{title:'Fecha',dataIndex:'paid'},{title:'Medio',dataIndex:'method'},{title:'Moneda',dataIndex:'currency'},{title:'Importe',render:(_,p)=>p.amount/100}]}/>
 </Card>
 <Card title="Actividad reciente"><Table rowKey="id" scroll={{x:680}} dataSource={audit} columns={[{title:'Fecha',render:(_,row)=>new Date(row.created).toLocaleString('es-AR')},{title:'Usuario',dataIndex:'email'},{title:'Acción',dataIndex:'action'},{title:'Negocio',render:(_,row)=>data.find(b=>b.id===row.target)?.name}]}/></Card>
 <Modal title="Contraseña inicial" open={!!password} onCancel={()=>setPassword('')} onOk={()=>setPassword('')}><Typography.Text copyable>{password}</Typography.Text></Modal>
 </>}
 </main></ConfigProvider>
}
