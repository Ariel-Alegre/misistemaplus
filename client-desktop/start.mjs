import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import electron from 'electron'
import {build} from 'vite'

if (!['index.html','main.cjs','preload.cjs'].every(file=>existsSync('dist/'+file))) {
  await build()
  await import('./build.mjs')
}

const env={...process.env}
delete env.ELECTRON_RUN_AS_NODE
const child=spawn(electron,['.',...process.argv.slice(2)],{env,stdio:'inherit'})
child.on('exit',code=>{process.exitCode=code??1})
