import {spawn} from 'node:child_process'
import {mkdtempSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'msp-desktop-'))
const exe=resolve('client-desktop/release/win-unpacked/MiSistemaPlus Desktop.exe')
const child=spawn(exe,['--user-data-dir='+dir,'--enable-logging=stderr'],{env:{...process.env,ELECTRON_RUN_AS_NODE:undefined},windowsHide:true,stdio:['ignore','ignore','pipe']})
let log=''
child.stderr.on('data',chunk=>{log+=chunk.toString()})
try{
 for(let i=0;i<40&&child.exitCode===null&&!existsSync(join(dir,'data','PG_VERSION'));i++)await pause(500)
 await pause(2000)
 assert.equal(child.exitCode,null,log)
 assert.ok(existsSync(join(dir,'data','PG_VERSION')),log)
 assert.doesNotMatch(log,/Uncaught|Cannot find module|Failed to load|UnhandledPromiseRejection/)
 console.log('Electron inició y creó la base local')
}finally{child.kill()}
