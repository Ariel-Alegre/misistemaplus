import {useCallback,useEffect,useRef,useState} from 'react'

type Session={access:string,role:string,email:string,reset:boolean}
type Client='root'|'shop'
export function useWebSession(api:string,client:Client,enabled=true){
 const [session,setSession]=useState<Session>()
 const [restoring,setRestoring]=useState(enabled)
 const [unavailable,setUnavailable]=useState(false)
 const current=useRef<Session|undefined>(undefined)
 const pending=useRef<Promise<Session|undefined>|undefined>(undefined)
 const version=useRef(0)
 const update=useCallback((value?:Session)=>{
 current.current=value
 setSession(value)
 },[])
 const renew=useCallback(()=>{
 if(pending.current)return pending.current
 const generation=version.current
 const task=(async()=>{
 const res=await fetch(api+'/auth/refresh',{method:'POST',credentials:'include',
 headers:{'Content-Type':'application/json'},body:JSON.stringify({client})})
 if(generation!==version.current)return
 if(res.status===401||res.status===403){update();return}
 if(!res.ok)throw Error('No se pudo recuperar la sesión')
 const value:Session=await res.json()
 if(generation!==version.current)return
 update(value)
 return value
 })().finally(()=>{if(pending.current===task)pending.current=undefined})
 pending.current=task
 return task
 },[api,client,update])
 const restore=useCallback(async()=>{
 setRestoring(true);setUnavailable(false)
 try{await renew()}catch{setUnavailable(true)}finally{setRestoring(false)}
 },[renew])
 useEffect(()=>{if(enabled)void restore()},[enabled,restore])
 useEffect(()=>{
 if(!session||session.reset)return
 const payload=session.access.split('.')[1]
 if(!payload)return
 const {exp}=JSON.parse(atob(payload.replace(/-/g,'+').replace(/_/g,'/')))
 const delay=Math.max(1000,exp*1000-Date.now()-30000)
 const timer=setTimeout(()=>renew().catch(()=>undefined),delay)
 return ()=>clearTimeout(timer)
 },[session,renew])
 const request=useCallback(async(path:string,body?:object,method=body?'POST':'GET')=>{
 const send=(access?:string)=>fetch(api+path,{method,credentials:path.startsWith('/auth/')?'include':'omit',
 headers:{...(body instanceof FormData?{}:{'Content-Type':'application/json'}),...(access?{Authorization:'Bearer '+access}:{})},
 body:body instanceof FormData?body:JSON.stringify(body)})
 const initial=current.current
 let response=await send(initial?.access)
 if(response.status===401&&initial&&!initial.reset&&path!=='/auth/login'){
 const next=initial===current.current?await renew():current.current
 if(next)response=await send(next.access)
 }
 return response
 },[api,renew])
 async function login(values:{email:string,password:string}){
 const response=await request('/auth/login',{...values,client})
 if(response.ok){
 const value:Session=await response.json()
 version.current++
 update(value)
 }
 return response
 }
 async function logout(){
 version.current++
 const access=current.current?.access
 update()
 const res=await fetch(api+'/auth/logout',{method:'POST',credentials:'include',
 headers:{'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},body:JSON.stringify({client})})
 if(!res.ok)throw Error('No se pudo cerrar la sesión en el servidor')
 }
 return {session,restoring,unavailable,restore,request,login,logout,clear:()=>update(),renew}
}
