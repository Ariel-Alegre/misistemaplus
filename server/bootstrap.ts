import {config,db,rows} from './db'
import bcrypt from 'bcryptjs'
try{
 await rows("INSERT INTO users(email,hash,role) VALUES($1,$2,'ROOT') ON CONFLICT DO NOTHING",config.ROOT_EMAIL.toLowerCase(),await bcrypt.hash(config.ROOT_PASSWORD,12))
}finally{await db.close()}
