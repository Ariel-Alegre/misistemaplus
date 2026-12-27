import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
const env=parseEnv(readFileSync('.env','utf8'))
await build({entryPoints:['main.ts','preload.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',outdir:'dist',outExtension:{'.js':'.cjs'},define:{
 'process.env.MSP_REMOTE':JSON.stringify(process.env.VITE_REMOTE_API_URL??env.VITE_REMOTE_API_URL),
 'process.env.MSP_PUBLIC':JSON.stringify(readFileSync(process.env.MSP_PUBLIC_PATH??'../server/public.pem','utf8'))
}})
