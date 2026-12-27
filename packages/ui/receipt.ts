import type {State} from '../modules/celulares/index'
type Sale=State['sales'][number]
const format=(value:number,currency:string)=>currency+' '+(value/100).toLocaleString('es-AR',{minimumFractionDigits:2})
export function receiptLines(sale:Sale,state:State){
 const lines=['MiSistemaPlus · Comprobante interno','Sin validez fiscal',sale.id,new Date(sale.date).toLocaleString('es-AR')]
 if(sale.returned)lines.push(sale.returned)
 if(sale.customer)lines.push(state.customers.find(c=>c.id===sale.customer)?.name??sale.customer)
 for(const [index,item] of sale.items.entries()){
 const line=sale.lines?.[index]
 const name=line?.name??state.products.find(p=>p.id===item.id)?.name??item.id
 lines.push(item.quantity+' × '+name+(line?' · '+format(line.price,line.currency):''))
 }
 lines.push('Cotización USD '+sale.rate,'Descuento '+format(sale.discount,sale.currency),'Total '+format(sale.total,sale.currency))
 for(const payment of sale.deposits??[])lines.push('Seña '+format(payment.amount,payment.currency))
 for(const payment of sale.payments)lines.push(payment.method+' '+format(payment.amount,payment.currency))
 lines.push('Saldo '+format(sale.balance,sale.currency))
 return lines
}
export async function receiptPDF(lines:string[]){
 const {PDFDocument,StandardFonts}=await import('pdf-lib')
 const doc=await PDFDocument.create()
 const font=await doc.embedFont(StandardFonts.Helvetica)
 let page=doc.addPage([595,842]),y=790
 for(const line of lines){
 const safe=line.replace(/[^\x20-\xff]/g,'?')
 for(const part of safe.match(/.{1,72}/g)??[]){
 if(y<45){page=doc.addPage([595,842]);y=790}
 page.drawText(part,{x:38,y,font,size:11})
 y-=18
 }
 }
 return doc.save()
}
