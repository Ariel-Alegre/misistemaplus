import 'dotenv/config'
import {Sequelize} from 'sequelize'
import {z} from 'zod'
const duration=z.string().regex(/^[1-9]\d{0,5}[smhd]$/).transform(value=>Number(value.slice(0,-1))*({s:1,m:60,h:3600,d:86400}[value.slice(-1)]!))
export const config=z.object({
 DATABASE_URL:z.string().url(),PORT:z.coerce.number().int().positive(),
 JWT_SECRET:z.string().min(32),JWT_REFRESH_SECRET:z.string().min(32),
 JWT_ACCESS_EXPIRES_IN:duration,JWT_REFRESH_EXPIRES_IN:duration,
 ROOT_EMAIL:z.string().email(),ROOT_PASSWORD:z.string().min(12),
 CORS_ORIGINS:z.string().min(1),SOCKET_PATH:z.string().startsWith('/'),
 LICENSE_PRIVATE_KEY_PATH:z.string().min(1),LICENSE_PUBLIC_KEY_PATH:z.string().min(1)
}).parse(process.env)
export const db=new Sequelize(config.DATABASE_URL,{logging:false})
export async function rows<T extends object>(sql:string,...bind:unknown[]):Promise<T[]>{
 const [data]=await db.query(sql,{bind})
 return data as T[]
}
