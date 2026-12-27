import {chromium} from 'playwright-core'
import {parseEnv} from 'node:util'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const config=parseEnv(readFileSync('server/.env','utf8'))
assert.equal(config.NODE_ENV,'development')
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const email=randomUUID()+'@example.test'
 const url='http://localhost:5174'
 const admin=await browser.newPage()
 const api='http://localhost:3301'
 const login=await admin.request.post(api+'/auth/login',{data:{email:config.ROOT_EMAIL,password:'Cambio-inicial-2026'}})
 const root=await login.json()
 const headers={Authorization:'Bearer '+root.access}
 assert.ok(!root.reset,'Usá una cuenta raíz de prueba ya activada')
 const response=await admin.request.post(api+'/root/businesses',{headers,data:{name:'Prueba web',mode:'Cloud',license:'trial',email}})
 assert.equal(response.status(),201)
 const account=await response.json()
 const password=account.password
 const pages=[]
 for(let index=0;index<2;index++){
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(30000)
 page.on('response',response=>{if(response.url().startsWith(api))console.log(new URL(response.url()).pathname,response.status())})
 page.on('pageerror',error=>console.error(error.message))
 await page.goto(url)
 await page.locator('input').first().fill(email)
 await page.locator('input[type=password]').fill(password)
 await page.getByRole('button',{name:'Ingresar'}).click()
 await page.getByText('Unidades').waitFor().catch(async error=>{console.log(await page.locator('body').innerText());throw error})
 pages.push(page)
 }
 const [first,second]=pages
 await first.reload()
 await first.getByText('Unidades').waitFor()
 await second.reload()
 await second.getByText('Unidades').waitFor()
 console.log('Sesiones recuperadas tras recargar')
 await second.getByRole('button',{name:'Menú'}).click()
 await second.getByText('Garantías',{exact:true}).last().click()
 await second.getByRole('button',{name:'Registrar',exact:true}).click()
 await second.getByText('Condiciones',{exact:true}).first().waitFor()
 await second.getByRole('button',{name:'Cancelar'}).click()
 await second.getByRole('dialog').waitFor({state:'hidden'})
 await second.getByRole('button',{name:'Menú'}).click()
 await second.getByText('Reportes',{exact:true}).last().click()
 await second.getByText('Facturación',{exact:true}).waitFor()
 await second.getByRole('button',{name:'Menú'}).click()
 await second.getByText('Inicio',{exact:true}).last().click()
 await first.getByRole('button',{name:'Menú'}).click()
 await first.getByText('Inventario',{exact:true}).last().click()
 const auth=await first.request.post(api+'/auth/login',{data:{email,password}})
 const owner={Authorization:'Bearer '+(await auth.json()).access}
 const id=randomUUID()
 const product=await first.request.post(api+'/shop',{headers:owner,data:{id,command:{type:'product',data:{name:'Funda',quantity:1,category:'Accesorios',price:5000,cost:2000,currency:'ARS'}}}})
 assert.equal(product.status(),200)
 await first.getByText('Funda').waitFor()
 const sale=await first.request.post(api+'/shop',{headers:owner,data:{id:randomUUID(),command:{type:'sale',data:{items:[{id,quantity:1}],currency:'ARS',rate:1000,payments:[{amount:5000,method:'Efectivo',currency:'ARS'}]}}}})
 assert.equal(sale.status(),200)
 await second.locator('.summary-card').filter({hasText:'Ventas de hoy'}).getByText(/\$\s*50/).waitFor()
 console.log('Acceso directo y sincronización de venta verificados')
 await first.getByRole('button',{name:'Menú de cuenta'}).click()
 await first.getByRole('menuitem',{name:'Cerrar sesión'}).click()
 await first.getByRole('button',{name:'Ingresar'}).waitFor()
 await first.reload()
 await first.getByRole('button',{name:'Ingresar'}).waitFor()
 await admin.request.patch(api+'/root/businesses/'+account.id,{headers,data:{active:false}})
}finally{await browser.close()}
