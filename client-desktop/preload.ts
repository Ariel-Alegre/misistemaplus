import {contextBridge,ipcRenderer} from 'electron'
contextBridge.exposeInMainWorld('desktop',Object.fromEntries(['resume','login','password','read','write','logout','backup','restore','backups'].map(key=>[key,(body:unknown)=>ipcRenderer.invoke(key,body)])))
