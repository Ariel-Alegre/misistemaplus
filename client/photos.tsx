import {useEffect,useRef,useState} from 'react'
import {Alert,Button,Modal,Spin,Space} from 'antd'
import {CameraOutlined,CloseOutlined,PictureOutlined} from '@ant-design/icons'

function Preview({file,remove}:{file:File,remove:()=>void}){
 const [url,setUrl]=useState('')
 useEffect(()=>{
 const src=URL.createObjectURL(file)
 setUrl(src)
 return ()=>URL.revokeObjectURL(src)
 },[file])
 return <div className="photo-tile">{url&&<img src={url} alt={file.name}/>}
 <Button aria-label={'Quitar '+file.name} icon={<CloseOutlined/>} size="small" onClick={remove}/></div>
}
export function PhotoPicker({value=[],onChange,limit=5}:{value?:File[],onChange?:(files:File[])=>void,limit?:number}){
 const input=useRef<HTMLInputElement>(null)
 const [error,setError]=useState('')
 function choose(files:File[]){
 setError('')
 if(value.length+files.length>limit)return setError('Podés incluir hasta '+limit+' fotos.')
 if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024||!f.size))return setError('Elegí imágenes JPG, PNG o WebP de hasta 5 MB.')
 onChange?.([...value,...files])
 }
 return <div className={'photo-picker'+(error?' invalid':'')}>
 <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{choose(Array.from(e.target.files??[]));e.target.value=''}}/>
 <div className="photo-grid">{value.map((file,i)=><Preview key={i} file={file} remove={()=>onChange?.(value.filter((_,index)=>index!==i))}/>)}
 {value.length<limit&&<Button className="photo-add" aria-invalid={!!error} type="dashed" onClick={()=>input.current?.click()} icon={<CameraOutlined/>}>Agregar fotos</Button>}</div>
 <small>JPG, PNG o WebP · Hasta 5 MB por foto · {value.length} de {limit}</small>
 {error&&<Alert type="error" message={error}/>}
 </div>
}
function Photo({id,read}:{id:string,read:(id:string)=>Promise<Blob>}){
 const [url,setUrl]=useState('')
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
 let active=true
 let src=''
 read(id).then(blob=>{if(active){src=URL.createObjectURL(blob);setUrl(src)}}).catch(()=>setFailed(true))
 return ()=>{active=false;if(src)URL.revokeObjectURL(src)}
 },[id])
 return failed?<Alert type="error" message="Foto no disponible"/>:url?<img className="photo-full" src={url} alt="Foto del registro"/>:<Spin/>
}
export function Photos({ids,read,add}:{ids:string[],read:(id:string)=>Promise<Blob>,add?:(files:File[])=>Promise<void>}){
 const [open,setOpen]=useState(false)
 const [files,setFiles]=useState<File[]>([])
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 if(!ids.length&&!add)return null
 return <><Button icon={<PictureOutlined/>} onClick={()=>setOpen(true)}>Fotos{ids.length?' ('+ids.length+')':''}</Button>
 <Modal className="entry-dialog" title="Fotos" open={open} centered destroyOnHidden onCancel={()=>{setOpen(false);setFiles([])}} footer={null}>
 {error&&<Alert type="error" message={error}/>}
 <div className="photo-gallery">{ids.map(id=><Photo key={id} id={id} read={read}/>)}</div>
 {add&&ids.length<5&&<PhotoPicker value={files} onChange={setFiles} limit={5-ids.length}/>}
 <Space className="entry-actions"><Button onClick={()=>{setOpen(false);setFiles([])}}>Cerrar</Button>
 {add&&files.length>0&&<Button type="primary" loading={busy} onClick={async()=>{setBusy(true);setError('');try{await add(files);setFiles([]);setOpen(false)}catch(e){setError(e instanceof Error?e.message:'No se pudo subir la foto')}finally{setBusy(false)}}}>Guardar fotos</Button>}</Space>
 </Modal></>
}
