import {verify} from 'node:crypto'
import {z} from 'zod'
const license=z.object({
 device:z.string().uuid(),business:z.string().uuid(),user:z.string().uuid(),
 expires:z.string().datetime({offset:true}).nullable(),license:z.enum(['trial','permanent','monthly'])
})
export type SignedLicense={device:string,payload:string,signature:string}
export function verifyLicense(a:SignedLicense,key:string,now=Date.now()){
 if(!verify(null,Buffer.from(a.payload),key,Buffer.from(a.signature,'base64')))throw Error('Firma inválida')
 const data=license.parse(JSON.parse(a.payload))
 if(data.device!==a.device||(data.license==='permanent')!==(data.expires===null)||data.expires&&Date.parse(data.expires)<=now)throw Error('Licencia vencida o inválida')
 return data
}
