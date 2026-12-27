import {db} from './db'
import bcrypt from 'bcryptjs'
import {z} from 'zod'
import {QueryTypes} from 'sequelize'
const email=z.string().email().parse(process.env.ROOT_EMAIL).toLowerCase()
const password=z.string().min(6).refine(p=>Buffer.byteLength(p)<=72).parse(process.env.ROOT_PASSWORD)
try{
 await db.transaction(async transaction=>{
 const roots=await db.query<{id:string,email:string,hash:string}>("SELECT id,email,hash FROM users WHERE role='ROOT' FOR UPDATE",{transaction,type:QueryTypes.SELECT})
 if(roots.length!==1)throw Error('Se requiere una única cuenta raíz')
 const root=roots[0]
 if(root.email===email&&await bcrypt.compare(password,root.hash))return
 const hash=await bcrypt.hash(password,12)
 await db.query('UPDATE users SET email=$1,hash=$2,reset=true WHERE id=$3',{bind:[email,hash,root.id],transaction})
 await db.query('DELETE FROM sessions WHERE owner=$1',{bind:[root.id],transaction})
 await db.query("INSERT INTO audit(actor,action) VALUES($1,'root_credentials_updated')",{bind:[root.id],transaction})
 })
 console.log('Cuenta raíz sincronizada')
}finally{await db.close()}
