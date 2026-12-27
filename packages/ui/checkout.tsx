import {Button,Form,InputNumber,Select,Space,Modal} from 'antd'
import {useState} from 'react'
import type {State} from '../modules/celulares/index'

export function Cart({state,items=false}:{state:State,items?:boolean}){
 const name=items?'items':'payments'
 return <div style={{gridColumn:'1 / -1'}}>
 <Form.List name={name} initialValue={[items?{quantity:1}:{currency:'ARS',method:'Efectivo',amount:0}]}>
 {(fields,{add,remove})=><div className="cart-list">
 {fields.map(({key,name})=><Space key={key} className={items?'cart-row cart-items':'cart-row'} wrap align="start">
 {items?<Form.Item label="Artículo" name={[name,'id']} rules={[{required:true}]}>
 <Select showSearch optionFilterProp="label" style={{width:260}} options={state.products.filter(p=>p.quantity>0).map(p=>({
 value:p.id,label:[p.name,p.phone?.imei,p.barcode,p.currency,p.price/100].filter(Boolean).join(' · ')
 }))}/>
 </Form.Item>:<>
 <Form.Item label="Medio" name={[name,'method']} rules={[{required:true}]}>
 <Select style={{width:150}} options={['Efectivo','Transferencia','Tarjeta','QR'].map(value=>({value,label:value}))}/>
 </Form.Item>
 <Form.Item label="Moneda" name={[name,'currency']} rules={[{required:true}]}>
 <Select style={{width:90}} options={['ARS','USD'].map(value=>({value,label:value}))}/>
 </Form.Item></>}
 <Form.Item label={items?'Cantidad':'Cobro'} name={[name,items?'quantity':'amount']} rules={[{required:true}]}>
 <InputNumber min={items?1:0} precision={items?0:2}/>
 </Form.Item>
 <Button type="text" danger disabled={fields.length===1} onClick={()=>remove(name)}>Quitar</Button>
 </Space>)}
 <Button type="dashed" disabled={fields.length>=(items?100:20)} onClick={()=>add(items?{quantity:1}:{currency:'ARS',method:'Efectivo',amount:0})}>
 {items?'Agregar artículo':'Agregar medio de pago'}
 </Button>
 </div>}
 </Form.List>
 </div>
}

import {receiptLines,receiptPDF} from './receipt'
type Sale=State['sales'][number]
export function Receipt({sale,state}:{sale:Sale,state:State}){
 return <DocumentButton lines={receiptLines(sale,state)} id={sale.id} label="Comprobante"/>
}
export function DocumentButton({lines,id,label}:{lines:string[],id:string,label:string}){
 const [open,setOpen]=useState(false)
 const [width,setWidth]=useState('A4')
 async function download(){
 const bytes=await receiptPDF(lines)
 const anchor=document.createElement('a')
 anchor.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}))
 anchor.download='MiSistemaPlus-'+id+'.pdf'
 anchor.click()
 setTimeout(()=>URL.revokeObjectURL(anchor.href),30000)
 }
 return <><Button onClick={()=>setOpen(true)}>{label}</Button>
 <Modal className="document-dialog" title={label} centered open={open} destroyOnHidden onCancel={()=>setOpen(false)} footer={<Space><Button onClick={download}>Descargar PDF</Button><Button type="primary" onClick={()=>window.print()}>Imprimir</Button></Space>}>
 <style>{'@media print {body * {visibility:hidden} #receipt,#receipt * {visibility:visible} #receipt {position:absolute;inset:0;color:black;background:white} .ant-modal {top:0!important}}'}</style>
 <div className="paper-options"><span>Formato de impresión</span><Select aria-label="Formato de impresión" value={width} onChange={setWidth} options={['A4','58 mm','80 mm'].map(value=>({label:value,value}))}/></div>
 <style>{'@media print {#receipt {width:'+ (width==='A4'?'100%':width==='58 mm'?'48mm':'70mm')+';overflow-wrap:anywhere;font-size:12px}}'}</style>
 <div id="receipt">{lines.map((line,i)=><p key={i}>{line}</p>)}</div>
 </Modal></>
}
