import {useState} from 'react'
import {Button,Card,Empty,Segmented,Table,Tag} from 'antd'
import {ShoppingCartOutlined,WalletOutlined,ShopOutlined,WarningOutlined,ArrowRightOutlined,ToolOutlined,CalendarOutlined} from '@ant-design/icons'
import type {State} from '../packages/modules/celulares/index'
import {can} from '../packages/shared/index'
import {Receipt} from '../packages/ui/checkout'

const day=(value:Date)=>value.toLocaleDateString('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'})
export const formatMoney=(value:number,currency:string)=>new Intl.NumberFormat('es-AR',{style:'currency',currency,minimumFractionDigits:0}).format(value/100)
export function Dashboard({state,role,go}:{state:State,role:string,go:(page:string)=>void}){
 const [currency,setCurrency]=useState('ARS')
 const today=day(new Date())
 const sales=state.sales.filter(s=>!s.returned&&s.currency===currency)
 const recent=sales.filter(s=>day(new Date(s.date))===today)
 const cash=state.cash.filter(c=>c.currency===currency&&day(new Date(c.date))===today)
 const low=state.products.filter(p=>p.quantity<=p.minimum&&!p.reserved)
 const repairs=state.repairs.filter(r=>!['ENTREGADO','CANCELADO'].includes(r.status))
 const metrics=[
 {label:'Ventas de hoy',value:formatMoney(recent.reduce((v,s)=>v+s.total,0),currency),icon:<ShoppingCartOutlined/>,tone:'blue',detail:recent.length+' operaciones'},
 {label:'Flujo de caja de hoy',value:formatMoney(cash.reduce((v,c)=>v+c.amount,0),currency),icon:<WalletOutlined/>,tone:'green',detail:cash.length+' movimientos'},
 {label:'Unidades',value:state.products.reduce((v,p)=>v+p.quantity,0),icon:<ShopOutlined/>,tone:'violet',detail:state.products.filter(p=>p.reserved).length+' reservadas'},
 {label:'Stock bajo',value:low.length,icon:<WarningOutlined/>,tone:'orange',detail:'Productos por reponer'}
 ]
 const week=Array.from({length:7},(_,i)=>{
 const date=new Date(Date.now()-(6-i)*86400000)
 return {date:day(date),label:date.toLocaleDateString('es-AR',{weekday:'short',timeZone:'America/Argentina/Buenos_Aires'}),total:sales.filter(s=>day(new Date(s.date))===day(date)).reduce((n,s)=>n+s.total,0)}
 })
 const peak=Math.max(1,...week.map(d=>d.total))
 return <div className="overview">
 <div className="overview-head"><span>{new Date().toLocaleDateString('es-AR',{dateStyle:'full',timeZone:'America/Argentina/Buenos_Aires'})}</span><Segmented options={['ARS','USD']} value={currency} onChange={setCurrency}/></div>
 <div className="summary-grid">{metrics.map(m=><div key={m.label} className="summary-card"><div className="metric-label"><span className={'metric-icon '+m.tone}>{m.icon}</span>{m.label}</div><strong>{m.value}</strong><small>{m.detail}</small></div>)}</div>
 <div className="overview-grid">
 <Card title="Ventas de los últimos 7 días" extra={<strong>{formatMoney(week.reduce((n,d)=>n+d.total,0),currency)}</strong>}>
 <div className="week-chart">{week.map(d=><div key={d.date} title={d.date+' · '+formatMoney(d.total,currency)}>
 <span className="bar" style={{height:Math.max(2,Math.round(d.total/peak*120))}}/><small>{d.label}</small></div>)}</div>
 </Card>
 <Card title="Pendientes">
 {[
 {page:'Reparaciones',label:'Reparaciones abiertas',icon:<ToolOutlined/>,count:repairs.length,show:can(role,'repair')},
 {page:'Reservas',label:'Reservas activas',icon:<CalendarOutlined/>,count:state.reservations.filter(r=>r.active).length,show:can(role,'reserve')},
 {page:'Inventario',label:'Stock bajo',icon:<WarningOutlined/>,count:low.length,show:true}
 ].filter(i=>i.show).map(i=><button className="pending-row" key={i.page} onClick={()=>go(i.page)}>{i.icon}<span>{i.label}</span><b>{i.count}</b><ArrowRightOutlined/></button>)}
 </Card></div>
 <Card title="Últimas ventas" extra={can(role,'sale')&&<Button type="link" onClick={()=>go('Ventas')}>Ver todas <ArrowRightOutlined/></Button>}>
 <Table rowKey="id" pagination={false} scroll={{x:620}} dataSource={sales.slice(-5).reverse()} locale={{emptyText:<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Todavía no hay ventas en esta moneda"/>}} columns={[
 {title:'Fecha',render:(_,s)=>new Date(s.date).toLocaleDateString('es-AR')},
 {title:'Cliente',render:(_,s)=>state.customers.find(c=>c.id===s.customer)?.name??'Consumidor final'},
 {title:'Total',render:(_,s)=><strong>{formatMoney(s.total,s.currency)}</strong>},
 {title:'Estado',render:(_,s)=><Tag color={s.balance?'orange':'green'}>{s.balance?'Saldo pendiente':'Pagada'}</Tag>},
 {title:'Comprobante',render:(_,s)=><Receipt sale={s} state={state}/>}
 ]}/>
 </Card>
 </div>
}
