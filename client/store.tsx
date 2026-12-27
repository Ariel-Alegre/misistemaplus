import {useEffect,useState} from 'react'
import {useParams} from 'react-router-dom'
import {Card,Input,Row,Col,Button,Typography,Spin} from 'antd'
type StoreData={name:string,whatsapp:string,products:{name:string,brand:string,model:string,condition:string,storage:string,price?:number,currency?:string,photos?:string[]}[]}
export function Store(){
 const {slug}=useParams()
 const [store,setStore]=useState<StoreData>()
 const [search,setSearch]=useState('')
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
 const load=async()=>{
 try{
 const result=await fetch(import.meta.env.VITE_API_URL+'/store/'+slug)
 if(!result.ok)throw Error()
 setStore(await result.json());setFailed(false)
 }catch{setFailed(true)}
 }
 load()
 const timer=setInterval(load,15000)
 return ()=>clearInterval(timer)
 },[slug])
 if(failed)return <p>Catálogo no disponible</p>
 if(!store)return <Spin/>
 return <main style={{maxWidth:1024,margin:'auto',padding:24}}>
 <Typography.Title>{store.name}</Typography.Title>
 <Input.Search placeholder="Buscar marca o modelo" onChange={e=>setSearch(e.target.value)}/>
 <Row gutter={[16,16]} style={{marginTop:20}}>{store.products.filter(p=>[p.name,p.brand,p.model].join(' ').toLowerCase().includes(search.toLowerCase())).map((p,i)=><Col key={i} xs={24} sm={12} lg={8}>
 <Card title={p.name} cover={p.photos?.length?<img className="store-photo" loading="lazy" src={import.meta.env.VITE_API_URL+'/store/'+slug+'/photos/'+p.photos[0]} alt={p.name}/>:undefined}><p>{p.brand} {p.model} {p.storage} {p.condition}</p>
 {p.price!==undefined&&<Typography.Title level={3}>{p.currency} {(p.price/100).toLocaleString('es-AR')}</Typography.Title>}
 <Button type="primary" href={'https://wa.me/'+store.whatsapp+'?text='+encodeURIComponent('Hola, quiero consultar por '+p.name)}>Consultar por WhatsApp</Button>
 </Card></Col>)}</Row></main>
}
