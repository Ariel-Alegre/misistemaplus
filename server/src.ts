import express from 'express'
import {createServer} from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {Server} from 'socket.io'
import helmet from 'helmet'
import cors from 'cors'
import {rateLimit} from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import {z} from 'zod'
import {config,rows,db} from './db'
import {apply,empty,operation,Conflict,State} from '../packages/modules/celulares/index'
import {sign} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {can,roles} from '../packages/shared/index'
import {upload,prepare,putPhoto,getPhoto,removePhoto} from './photos'
const app=express()
if(process.env.NODE_ENV==='production')app.set('trust proxy',1)
const http=createServer(app)
const origins=config.CORS_ORIGINS.split(',')
const io=new Server(http,{path:config.SOCKET_PATH,cors:{origin:origins}})
app.use(helmet(),cors({origin:origins,credentials:true}),express.json({limit:'32kb'}))
app.get('/health',async (_,res)=>{
 await db.authenticate()
 res.json({ok:true})
})
app.use('/auth/login',rateLimit({windowMs:60000,limit:15}))
app.use('/auth/refresh',rateLimit({windowMs:60000,limit:120}))
const digest=(token:string)=>createHash('sha256').update(token).digest('hex')
const access=(sid:string)=>jwt.sign({sid},config.JWT_SECRET,{expiresIn:config.JWT_ACCESS_EXPIRES_IN,algorithm:'HS256'})
const refresh=(persistent=false)=>jwt.sign({nonce:randomBytes(32).toString('hex'),persistent},config.JWT_REFRESH_SECRET,
 persistent?{algorithm:'HS256'}:{expiresIn:config.JWT_REFRESH_EXPIRES_IN,algorithm:'HS256'})
const browser=z.enum(['root','shop'])
const cookieName=(client:string)=>'msp_'+client
const cookieOptions:express.CookieOptions={httpOnly:true,secure:true,sameSite:'none',partitioned:true,path:'/auth'}
function remember(res:express.Response,client:string,token:string){
 res.cookie(cookieName(client),token,{...cookieOptions,maxAge:400*86400000})
}
function browserToken(req:express.Request,client:string){
 return req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookieName(client)+'='))?.split('=')[1]
}
app.use('/auth',(req,res,next)=>{
 res.set('Cache-Control','no-store')
 if(req.body?.client&&!origins.includes(req.get('Origin')??''))return res.sendStatus(403)
 next()
})
const allowed="(u.business IS NULL OR (b.active AND (b.expires IS NULL OR b.expires>now())))"
type User={id:string,email:string,role:string,reset:boolean,business:string|null,sid:string,hash:string}
async function session(token:string){
 let sid:string
 try{sid=z.string().uuid().parse((jwt.verify(token,config.JWT_SECRET,{algorithms:['HS256']}) as jwt.JwtPayload).sid)}
 catch{return}
 return (await rows<User>(`SELECT u.*,s.id sid FROM sessions s JOIN users u ON u.id=s.owner LEFT JOIN businesses b ON b.id=u.business WHERE s.id=$1 AND (s.expires IS NULL OR s.expires>now()) AND ${allowed}`,sid))[0]
}
app.post('/auth/login',async(req,res)=>{
 const {email,password,client,persistent}=z.object({email:z.string().email(),password:z.string().max(72),client:browser.optional(),persistent:z.boolean().optional()}).parse(req.body)
 const [user]=await rows<User>(`SELECT u.* FROM users u LEFT JOIN businesses b ON b.id=u.business WHERE u.email=$1 AND ${allowed}`,email.toLowerCase())
 if(!user||!await bcrypt.compare(password,user.hash))return res.sendStatus(401)
 if(client&&(client==='root')!==(user.role==='ROOT'))return res.sendStatus(403)
 const keep=!!(persistent||client)&&!user.reset
 const token=refresh(keep)
 const [s]=await rows<{id:string}>("INSERT INTO sessions(owner,refresh,expires) VALUES($1,$2,now()+$3*interval '1 second') RETURNING id",user.id,digest(token),keep?null:config.JWT_REFRESH_EXPIRES_IN)
 if(client&&keep)remember(res,client,token)
 res.json({access:access(s.id),refresh:client?undefined:token,reset:user.reset,role:user.role,email:user.email})
})
app.post('/auth/refresh',async(req,res)=>{
 const client=browser.optional().parse(req.body?.client)
 const old=client?browserToken(req,client):req.body?.refresh
 if(typeof old!=='string')return res.sendStatus(401)
 let claims:jwt.JwtPayload
 try{claims=jwt.verify(old,config.JWT_REFRESH_SECRET,{algorithms:['HS256']}) as jwt.JwtPayload}catch{return res.sendStatus(401)}
 const next=claims.persistent?old:refresh()
 const [s]=await rows<{id:string,role:string,email:string,reset:boolean}>(`UPDATE sessions s SET refresh=$1 FROM users u LEFT JOIN businesses b ON b.id=u.business WHERE s.owner=u.id AND s.refresh=$2 AND (s.expires IS NULL OR s.expires>now()) AND ${allowed} RETURNING s.id,u.role,u.email,u.reset`,digest(next),digest(old))
 if(!s)return res.sendStatus(401)
 if(client){
 if((client==='root')!==(s.role==='ROOT')||s.reset)return res.sendStatus(401)
 remember(res,client,next)
 }
 res.json({access:access(s.id),refresh:client?undefined:next,role:s.role,email:s.email,reset:s.reset})
})
app.post('/license/validate',async(req,res)=>{
 const {payload,signature}=z.object({payload:z.string().max(2000),signature:z.string().max(200)}).parse(req.body)
 const {verify}=await import('node:crypto')
 if(!verify(null,Buffer.from(payload),readFileSync(config.LICENSE_PUBLIC_KEY_PATH),Buffer.from(signature,'base64')))return res.sendStatus(403)
 const {business,device,user}=JSON.parse(payload)
 const [record]=await rows<{name:string,mode:string,license:string,expires:string|null}>(`UPDATE devices d SET last_seen=now() FROM businesses b,users u
 WHERE d.id=$1 AND d.business=$2 AND d.enabled AND b.id=d.business AND b.active AND (b.expires IS NULL OR b.expires>now())
 AND u.id=$3 AND u.business=b.id AND NOT u.reset RETURNING b.name,b.mode,b.license,b.expires`,device,business,user)
 if(!record)return res.sendStatus(403)
 const next=JSON.stringify({...record,device,business,user})
 res.json({payload:next,signature:sign(null,Buffer.from(next),readFileSync(config.LICENSE_PRIVATE_KEY_PATH)).toString('base64')})
})
async function publicStore(slug:string){
 const [result]=await rows<{business:string,name:string,data:State}>(`SELECT b.id business,b.name,c.data FROM commercial c JOIN businesses b ON b.id=c.business
 WHERE b.mode='Cloud' AND b.active AND (b.expires IS NULL OR b.expires>now())
 AND data->'catalog'->>'slug'=$1 AND data->'catalog'->>'enabled'='true'`,slug)
 if(!result)return
 const {catalog,products}=result.data
 return {business:result.business,name:result.name,whatsapp:catalog!.whatsapp,products:products.filter(p=>p.quantity>0&&!p.reserved&&catalog!.products.includes(p.id)).map(p=>({
 photos:p.photos,
 name:p.name,brand:p.phone?.brand,model:p.phone?.model,condition:p.phone?.condition,storage:p.phone?.storage,
 price:catalog!.prices?p.price:undefined,currency:catalog!.prices?p.currency:undefined
 }))}
}
app.get('/store/:slug',async(req,res)=>{
 const result=await publicStore(req.params.slug)
 if(!result)return res.sendStatus(404)
 res.json({name:result.name,whatsapp:result.whatsapp,products:result.products})
})
app.get('/store/:slug/photos/:id',async(req,res)=>{
 const result=await publicStore(req.params.slug)
 const id=z.string().uuid().parse(req.params.id)
 if(!result||!result.products.some(p=>p.photos?.includes(id)))return res.sendStatus(404)
 res.set('Cache-Control','no-store').set('Cross-Origin-Resource-Policy','cross-origin').type('image/webp').send(await getPhoto(result.business,id))
})
app.post('/auth/logout',async(req,res)=>{
 const client=browser.optional().parse(req.body?.client)
 const refreshToken=client?browserToken(req,client):req.body?.refresh
 const user=await session(req.headers.authorization?.split(' ')[1]??'')
 const [revoked]=await rows<{id:string}>('DELETE FROM sessions WHERE id=$1 OR refresh=$2 RETURNING id',user?.sid??null,typeof refreshToken==='string'?digest(refreshToken):null)
 if(client)res.clearCookie(cookieName(client),cookieOptions)
 if(revoked)io.in(revoked.id).disconnectSockets()
 res.sendStatus(204)
})
app.use(async(req,res,next)=>{
 const user=await session(req.headers.authorization?.split(' ')[1]??'')
 if(!user)return res.sendStatus(401)
 res.locals.user=user
 next()
})
app.post('/auth/password',async(req,res)=>{
 const minimum=res.locals.user.role==='ROOT'?6:12
 const password=z.string().min(minimum).refine(p=>Buffer.byteLength(p)<=72).parse(req.body.password)
 const {id}=res.locals.user
 await db.transaction(async transaction=>{
 await db.query('UPDATE users SET hash=$1,reset=false WHERE id=$2',{bind:[await bcrypt.hash(password,12),id],transaction})
 await db.query('DELETE FROM sessions WHERE owner=$1',{bind:[id],transaction})
 })
 io.in(id).disconnectSockets()
 res.sendStatus(204)
})
app.use('/root',(_,res,next)=>{
 if(res.locals.user.role!=='ROOT'||res.locals.user.reset)return res.sendStatus(403)
 next()
})
app.get('/root/businesses',async(_,res)=>res.json(await rows(`SELECT b.*,u.email,d.id device,d.last_seen FROM businesses b JOIN users u ON u.business=b.id
 LEFT JOIN devices d ON d.business=b.id AND d.enabled WHERE u.role='PROPIETARIO' ORDER BY created DESC`)))
app.get('/root/plans',async(_,res)=>res.json(await rows('SELECT * FROM plans ORDER BY mode')))
app.get('/root/payments',async(_,res)=>res.json(await rows('SELECT p.*,b.name FROM payments p JOIN businesses b ON b.id=p.business ORDER BY p.paid DESC')))
app.post('/root/payments',async(req,res)=>{
 const data=z.object({id:z.string().uuid(),business:z.string().uuid(),amount:z.number().int().positive().max(2000000000),
 currency:z.enum(['ARS','USD']),method:z.string().trim().min(1).max(80),paid:z.string().date(),expires:z.string().date().optional(),
 discount:z.number().int().min(0).max(2000000000).default(0),promotion:z.string().max(200).optional()}).parse(req.body)
 await db.transaction(async transaction=>{
 const [result]=await db.query(`INSERT INTO payments(id,business,amount,currency,method,paid,expires,license,discount,promotion,actor)
 SELECT $1,id,$3,$4,$5,$6,$7,license,$8,$9,$10 FROM businesses WHERE id=$2 ON CONFLICT DO NOTHING RETURNING id`,
 {bind:[data.id,data.business,data.amount,data.currency,data.method,data.paid,data.expires??null,data.discount,data.promotion??null,res.locals.user.id],transaction})
 if(!result.length)throw new Conflict('Pago duplicado o negocio inexistente')
 await db.query("INSERT INTO audit(actor,action,target) VALUES($1,'payment',$2)",{bind:[res.locals.user.id,data.business],transaction})
 })
 io.to('root').emit('business:updated')
 res.status(201).json({ok:true})
})
app.get('/root/audit',async(_,res)=>res.json(await rows('SELECT a.id,a.created,a.action,a.target,u.email FROM audit a JOIN users u ON a.actor=u.id ORDER BY a.id DESC LIMIT 100')))
app.post('/root/plans',async(req,res)=>{
 const body=z.object({mode:z.enum(['Cloud','Desktop']),price:z.number().int().min(0).max(2000000000),days:z.number().int().min(1).max(365)}).parse(req.body)
 await db.transaction(async transaction=>{
 await db.query('UPDATE plans SET price=$1,days=$2 WHERE mode=$3',{bind:[body.price,body.days,body.mode],transaction})
 await db.query('INSERT INTO audit(actor,action) VALUES($1,$2)',{bind:[res.locals.user.id,'plan '+body.mode],transaction})
 })
 io.to('root').emit('business:updated')
 res.sendStatus(204)
})
app.post('/root/businesses/:id/manage',async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id)
 const {action}=z.object({action:z.enum(['renew','device','password'])}).parse(req.body)
 const password=randomBytes(18).toString('base64url')
 await db.transaction(async transaction=>{
 const query=(sql:string,...bind:unknown[])=>db.query(sql,{bind,transaction})
 const [business]=await query('SELECT id FROM businesses WHERE id=$1 FOR UPDATE',id)
 if(!business.length)throw new Conflict('Negocio inexistente')
 if(action==='renew')await query(`UPDATE businesses b SET expires=greatest(now(),expires)+CASE WHEN license='trial' THEN p.days*interval '1 day' ELSE interval '1 month' END FROM plans p WHERE p.mode=b.mode AND b.id=$1 AND b.license<>'permanent'`,id)
 if(action==='device')await query('UPDATE devices SET enabled=false WHERE business=$1',id)
 if(action==='password')await query("UPDATE users SET hash=$1,reset=false WHERE business=$2 AND role='PROPIETARIO'",await bcrypt.hash(password,12),id)
 if(action!=='renew')await query('DELETE FROM sessions WHERE owner IN (SELECT id FROM users WHERE business=$1)',id)
 await query('INSERT INTO audit(actor,action,target) VALUES($1,$2,$3)',res.locals.user.id,action,id)
 })
 io.to('root').emit('business:updated')
 if(action!=='renew'){io.to(id).emit('license:suspended');io.in(id).disconnectSockets()}
 else io.to(id).emit('license:renewed')
 res.json(action==='password'?{password}:{ok:true})
})
app.post('/root/businesses',async(req,res)=>{
 const body=z.object({
 name:z.string().trim().min(1),email:z.string().trim().email(),
 industry:z.literal('CELULARES').default('CELULARES'),
 password:z.string().min(6).refine(p=>Buffer.byteLength(p)<=72&&p.trim().length>=6).optional(),
 mode:z.enum(['Cloud','Desktop']),license:z.enum(['trial','monthly','permanent'])
 }).parse(req.body)
 const password=body.password??randomBytes(18).toString('base64url')
 const id=await db.transaction(async transaction=>{
 const [data]=await db.query(`INSERT INTO businesses(name,mode,license,expires,industry) SELECT $1,mode,$3,CASE WHEN $3='trial' THEN now()+days*interval '1 day' WHEN $3='monthly' THEN now()+interval '1 month' END,$4 FROM plans WHERE mode=$2 RETURNING id`,{bind:[body.name,body.mode,body.license,body.industry],transaction})
 const id=(data[0] as {id:string}).id
 await db.query("INSERT INTO users(email,hash,role,business,reset) VALUES($1,$2,'PROPIETARIO',$3,false)",{bind:[body.email.toLowerCase(),await bcrypt.hash(password,12),id],transaction})
 await db.query("INSERT INTO audit(actor,action,target) VALUES($1,'create',$2)",{bind:[res.locals.user.id,id],transaction})
 return id
 })
 io.to('root').emit('business:updated')
 res.status(201).json(body.password?{id}:{id,password})
})
app.patch('/root/businesses/:id',async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id)
 const active=z.boolean().parse(req.body.active)
 await db.transaction(async transaction=>{
 await db.query('UPDATE businesses SET active=$1 WHERE id=$2',{bind:[active,id],transaction})
 if(!active)await db.query('DELETE FROM sessions WHERE owner IN (SELECT id FROM users WHERE business=$1)',{bind:[id],transaction})
 await db.query('INSERT INTO audit(actor,action,target) VALUES($1,$2,$3)',{bind:[res.locals.user.id,active?'activate':'suspend',id],transaction})
 })
 io.to('root').emit('business:updated')
 if(!active){io.to(id).emit('license:suspended');io.in(id).disconnectSockets()}
 res.sendStatus(204)
})
app.use('/shop',async(_,res,next)=>{
 const user:User=res.locals.user
 if(user.reset||!user.business)return res.sendStatus(403)
 const [business]=await rows<{mode:string,name:string,license:string,expires:string|null}>('SELECT mode,name,license,expires FROM businesses WHERE id=$1',user.business)
 res.locals.business=business
 next()
})
app.post('/shop/activate',async(req,res)=>{
 const {business,user}=res.locals
 if(business.mode!=='Desktop'||user.role!=='PROPIETARIO')return res.sendStatus(403)
 const device=z.string().uuid().parse(req.body.device)
 const authorized=await db.transaction(async transaction=>{
 await db.query('SELECT id FROM businesses WHERE id=$1 FOR UPDATE',{bind:[user.business],transaction})
 const [result]=await db.query(`INSERT INTO devices(business,id)
 SELECT $1,$2 WHERE NOT EXISTS(SELECT 1 FROM devices WHERE business=$1 AND enabled AND id<>$2)
 ON CONFLICT(business,id) DO UPDATE SET last_seen=now() WHERE devices.enabled RETURNING id`,{bind:[user.business,device],transaction})
 return result.length>0
 })
 if(!authorized)return res.sendStatus(403)
 const payload=JSON.stringify({...business,device,business:user.business,user:user.id})
 res.json({payload,signature:sign(null,Buffer.from(payload),readFileSync(config.LICENSE_PRIVATE_KEY_PATH)).toString('base64')})
})
app.use('/shop',(_,res,next)=>{
 if(res.locals.business.mode!=='Cloud')return res.sendStatus(403)
 next()
})
app.use('/shop/staff',(_,res,next)=>{
 if(res.locals.user.role!=='PROPIETARIO')return res.sendStatus(403)
 next()
})
app.get('/shop/staff',async(_,res)=>res.json(await rows("SELECT email,id,role FROM users WHERE business=$1 AND role<>'PROPIETARIO'",res.locals.user.business)))
app.post('/shop/staff',async(req,res)=>{
 const {email,role}=z.object({email:z.string().email(),role:z.enum(Object.keys(roles) as [keyof typeof roles])}).parse(req.body)
 const password=randomBytes(18).toString('base64url')
 await rows('INSERT INTO users(email,hash,role,business) VALUES($1,$2,$3,$4)',email.toLowerCase(),await bcrypt.hash(password,12),role,res.locals.user.business)
 res.json({password})
})
app.post('/shop/staff/revoke',async(req,res)=>{
 const id=z.string().uuid().parse(req.body.id)
 const business=res.locals.user.business
 await db.transaction(async transaction=>{
 const [result]=await db.query("UPDATE users SET hash=$1,reset=true WHERE business=$2 AND id=$3 AND role<>'PROPIETARIO' RETURNING id",{bind:[await bcrypt.hash(randomBytes(32).toString('hex'),12),business,id],transaction})
 if(!result.length)throw new Conflict('Empleado inexistente')
 await db.query('DELETE FROM sessions WHERE owner=$1',{bind:[id],transaction})
 })
 io.in(id).disconnectSockets()
 res.sendStatus(204)
})
function visible(state:State,user:User){
 if(can(user.role,'costs'))return state
 return {...state,warranties:[],products:state.products.map(p=>({...p,cost:undefined})),suppliers:[],purchases:[],sales:state.sales.map(s=>({...s,profit:undefined})),repairs:can(user.role,'repair')?state.repairs.map(r=>({...r,cost:undefined})):[],cash:can(user.role,'cash')?state.cash:[],catalog:undefined}
}
app.get('/shop',async(_,res)=>{
 const [record]=await rows<{data:State}>('SELECT data FROM commercial WHERE business=$1',res.locals.user.business)
 res.json(visible(record?.data??empty(),res.locals.user))
})
app.get('/shop/photos/:id',async(req,res)=>{
 const user:User=res.locals.user
 const id=z.string().uuid().parse(req.params.id)
 const [record]=await rows<{data:State}>('SELECT data FROM commercial WHERE business=$1',user.business)
 const state=visible(record?.data??empty(),user)
 if(![...state.products,...state.repairs].some(p=>p.photos?.includes(id)))return res.sendStatus(404)
 res.set('Cache-Control','private, no-store').type('image/webp').send(await getPhoto(user.business!,id))
})
app.post('/shop',upload,async(req,res)=>{
 const multipart=!!req.is('multipart/form-data')
 const input=multipart?JSON.parse(req.body.operation):req.body
 const existing=input?.command?.type==='photos'
 const op=existing?z.object({id:z.string().uuid(),command:z.object({type:z.literal('photos'),data:z.object({target:z.string().uuid(),kind:z.enum(['product','repair'])})})}).parse(input):operation.parse(input)
 const user:User=res.locals.user
 const permission=op.command.type==='photos'?op.command.data.kind:op.command.type
 if(!can(user.role,permission))return res.sendStatus(403)
 const files=await prepare((req.files as Express.Multer.File[]|undefined)??[])
 if(files.length&&!['product','trade','repair'].includes(permission)||existing&&!files.length)return res.sendStatus(400)
 const stored:string[]=[]
 const result=await db.transaction(async transaction=>{
 const query=(sql:string,...bind:unknown[])=>db.query(sql,{bind,transaction})
 const [active]=await query('SELECT id FROM businesses WHERE id=$1 AND active AND (expires IS NULL OR expires>now()) FOR UPDATE',user.business)
 if(!active.length)throw new Conflict('Cuenta suspendida o vencida')
 const [inserted]=await query('INSERT INTO operations(business,id,actor) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',user.business,op.id,user.id)
 const [records]=await query('SELECT data FROM commercial WHERE business=$1',user.business)
 const current=(records[0] as {data:State}|undefined)?.data??empty()
 if(!inserted.length)return current
 const updated=op.command.type==='photos'?structuredClone(current):apply(current,operation.parse(input))
 if(files.length){
 const targetId=op.command.type==='photos'?op.command.data.target:op.id
 const target=(permission==='repair'?updated.repairs:updated.products).find(p=>p.id===targetId)
 if(!target)throw new Conflict('Registro inexistente')
 if((target.photos?.length??0)+files.length>5)throw new Conflict('El registro admite hasta cinco fotos.')
 target.photos=[...target.photos??[],...files.map(f=>f.id)]
 for(const photo of files){
 await putPhoto(user.business!,photo.id,photo.bytes)
 stored.push(photo.id)
 }
 }
 await query('INSERT INTO commercial(business,data) VALUES($1,$2) ON CONFLICT(business) DO UPDATE SET data=excluded.data',user.business,JSON.stringify(updated))
 return updated
 }).catch(async error=>{
 await Promise.allSettled(stored.map(id=>removePhoto(user.business!,id)))
 throw error
 })
 io.to(user.business!).emit('dashboard:updated')
 res.json(visible(result,user))
})
app.use((err:Error,_req:express.Request,res:express.Response,next:express.NextFunction)=>{
 if(res.headersSent)return next(err)
 if(err instanceof Conflict)return res.status(409).json({message:err.message})
 if(err instanceof z.ZodError&&_req.path==='/shop'){
 const fields=err.issues.filter(issue=>issue.path[0]==='command'&&issue.path[1]==='data').map(issue=>{
 const name=issue.path.slice(2).filter(k=>k!=='phone'&&k!=='received')
 return {name,errors:[name.includes('imei')||name.includes('imei2')?'Ingresá 15 dígitos.':'Revisá este dato.']}
 })
 return res.status(400).json({message:'Revisá los datos del formulario.',fields})
 }
 if(err.name==='MulterError')return res.status(413).json({message:'Hasta 5 fotos de 5 MB cada una.'})
 if(err instanceof SyntaxError)return res.sendStatus(400)
 res.sendStatus(err instanceof z.ZodError?400:err.name==='SequelizeUniqueConstraintError'?409:500)
})
io.use(async(socket,next)=>{
 const user=await session(socket.handshake.auth.token).catch(()=>undefined)
 if(!user||user.reset)return next(new Error('Acceso denegado'))
 socket.data.user=user
 next()
})
io.on('connection',socket=>{
 const user:User=socket.data.user
 socket.join([user.id,user.sid,user.business??'root'])
})
await db.authenticate()
http.listen(config.PORT)

