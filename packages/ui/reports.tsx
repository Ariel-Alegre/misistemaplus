import {Card,Input,Select,Space,Statistic,Table} from 'antd'
import {useState} from 'react'
import type {State} from '../modules/celulares/index'
import {DocumentButton} from './checkout'
export function Reports({state}:{state:State}){
 const [start,setStart]=useState('')
 const [end,setEnd]=useState('')
 const [currency,setCurrency]=useState('ARS')
 const included=(date:string)=>{const day=new Date(date).toLocaleDateString('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'});return (!start||day>=start)&&(!end||day<=end)}
 const sales=state.sales.filter(s=>!s.returned&&s.currency===currency&&included(s.date))
 const cash=state.cash.filter(c=>c.currency===currency&&included(c.date))
 const total=sales.reduce((n,s)=>n+s.total,0)
 const profit=sales.reduce((n,s)=>n+s.profit,0)
 const flow=cash.reduce((n,p)=>n+p.amount,0)
 const inventory=state.products.filter(p=>p.currency===currency).reduce((n,p)=>n+p.quantity*p.cost,0)
 const metrics={'Facturación':total,'Ganancia en ventas':profit,'Flujo de caja':flow,'Capital en inventario actual':inventory}
 const lines=['MiSistemaPlus · Reporte comercial',currency+' · '+(start||'Inicio')+' a '+(end||'Hoy'),...Object.entries(metrics).map(([k,v])=>k+' '+(v/100).toFixed(2))]
 return <Card>
 <Space wrap>Desde <Input type="date" value={start} onChange={e=>setStart(e.target.value)}/>Hasta <Input type="date" value={end} onChange={e=>setEnd(e.target.value)}/>
 <Select value={currency} onChange={setCurrency} options={['ARS','USD'].map(value=>({value,label:value}))}/>
 <DocumentButton label="Exportar reporte" id="reporte" lines={lines}/></Space>
 <Space wrap>{Object.entries(metrics).map(([key,value])=><Statistic key={key} title={key} value={value/100} precision={2}/>)}</Space>
 <Table rowKey="id" scroll={{x:600}} dataSource={sales} columns={[
 {title:'Fecha',render:(_,s)=>new Date(s.date).toLocaleDateString('es-AR')},
 {title:'Venta',render:(_,s)=>s.total/100},{title:'Ganancia',render:(_,s)=>s.profit/100},
 {title:'Margen',render:(_,s)=>s.total?(100*s.profit/s.total).toFixed(1)+' %':'—'},
 {title:'Saldo',render:(_,s)=>s.balance/100}
 ]}/>
 </Card>
}
