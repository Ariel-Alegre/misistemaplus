import {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import sharp from 'sharp'
import multer from 'multer'
import {z} from 'zod'
import {Conflict} from '../packages/modules/celulares/index'

const env=process.env
const bucket=env.AWS_S3_BUCKET_NAME
const remote=env.STORAGE_DRIVER==='s3'||!!bucket
const storage=remote?new S3Client({
 region:env.AWS_DEFAULT_REGION||'auto',endpoint:z.string().url().parse(env.AWS_ENDPOINT_URL),forcePathStyle:true
}):undefined
if(remote&&!bucket)throw Error('Falta AWS_S3_BUCKET_NAME')
const folder=env.STORAGE_PATH||'./uploads'
export const upload=multer({limits:{files:5,fileSize:5*1024*1024,fields:1,fieldSize:32768}}).array('photos',5)
export async function prepare(files:Express.Multer.File[]){
 const result=[]
 for(const file of files){
 try{
 const source=sharp(file.buffer,{limitInputPixels:25000000,failOn:'error'})
 const {format}=await source.metadata()
 if(!['jpeg','png','webp'].includes(format??''))throw Error()
 const bytes=await source.rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer()
 result.push({id:randomUUID(),bytes})
 }catch{throw new Conflict('La foto debe ser JPG, PNG o WebP y tener hasta 25 megapíxeles.')}
 }
 return result
}
const key=(business:string,id:string)=>business+'/'+id+'.webp'
export async function putPhoto(business:string,id:string,bytes:Buffer){
 const Key=key(business,id)
 if(storage)await storage.send(new PutObjectCommand({Bucket:bucket,Key,Body:bytes,ContentType:'image/webp'}))
 else{
 await mkdir(join(folder,business),{recursive:true})
 await writeFile(join(folder,Key),bytes,{flag:'wx'})
 }
}
export async function getPhoto(business:string,id:string){
 const Key=key(business,id)
 if(!storage)return readFile(join(folder,Key))
 const result=await storage.send(new GetObjectCommand({Bucket:bucket,Key}))
 return Buffer.from(await result.Body!.transformToByteArray())
}
export async function removePhoto(business:string,id:string){
 const Key=key(business,id)
 if(storage)await storage.send(new DeleteObjectCommand({Bucket:bucket,Key}))
 else await unlink(join(folder,Key))
}
