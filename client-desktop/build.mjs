import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {loadEnv} from 'vite'
const env=loadEnv('production',process.cwd(),'VITE_')
const remote=new URL(env.VITE_REMOTE_API_URL).origin
const socket=new URL(env.VITE_REMOTE_SOCKET_URL).origin
await build({entryPoints:['main.ts','preload.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',outdir:'dist',outExtension:{'.js':'.cjs'},define:{
 'process.env.MSP_REMOTE':JSON.stringify(remote),
 'process.env.MSP_SOCKET':JSON.stringify(socket),
 'process.env.MSP_SOCKET_PATH':JSON.stringify(env.VITE_SOCKET_PATH??'/socket.io'),
 'process.env.MSP_PUBLIC':JSON.stringify(readFileSync(process.env.MSP_PUBLIC_PATH??'../server/public.pem','utf8'))
}})
