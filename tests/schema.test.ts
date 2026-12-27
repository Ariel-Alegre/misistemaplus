import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
test('Planes iniciales, integridad de licencias y pertenencia de usuarios',async()=>{
 const db=new PGlite()
 try{
 const sql=readFileSync('server/migrate.ts','utf8').split('`')[1]
 await db.exec(sql)
 await db.exec(sql)
 assert.equal((await db.query('SELECT * FROM plans')).rows.length,2)
 await assert.rejects(db.exec("INSERT INTO businesses(name,mode,license) VALUES('Demo','Cloud','trial')"))
 await assert.rejects(db.exec("INSERT INTO users(email,hash,role) VALUES('demo','x','PROPIETARIO')"))
 }finally{await db.close()}
})
