import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto'
import {verifyLicense} from '../packages/modules/core/index'
test('Validación sin red, vencimiento, cambio de dispositivo y alteración',()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const key=publicKey.export({type:'spki',format:'pem'}).toString()
 const device=randomUUID()
 const issue=(license:string,expires:string|null)=>{
 const payload=JSON.stringify({device,business:randomUUID(),user:randomUUID(),license,expires})
 return {device,payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64')}
 }
 const permanent=issue('permanent',null)
 assert.equal(verifyLicense(permanent,key).device,device)
 assert.throws(()=>verifyLicense({...permanent,device:randomUUID()},key))
 assert.throws(()=>verifyLicense({...permanent,payload:permanent.payload+' '},key))
 const trial=issue('trial','2026-01-01T00:00:00Z')
 assert.throws(()=>verifyLicense(trial,key,Date.UTC(2026,0,1)))
})
