import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:900}})
 page.setDefaultTimeout(15000)
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/socket.io/**',route=>route.abort())
 await page.route('**/auth/refresh',route=>route.fulfill({status:401}))
 await page.route('**/shop/staff',route=>route.fulfill({json:[]}))
 await page.route('**/auth/login',route=>route.fulfill({json:{role:'PROPIETARIO',access:'test',reset:false}}))
 await page.route('**/shop',route=>route.fulfill({json:{products:[{id:'1',name:'Funda azul',quantity:3,minimum:1,price:1000,cost:500,currency:'ARS'}],sales:[{id:'sale',date:new Date().toISOString(),currency:'ARS',total:5000,balance:0,rate:1000,discount:0,items:[{id:'1',quantity:1}],payments:[]}],cash:[],customers:[],suppliers:[],repairs:[],reservations:[],movements:[]}}))
 await page.goto('http://localhost:5173')
 await page.getByRole('img',{name:'Mi Sistema Plus'}).waitFor()
 await page.getByLabel('Correo').fill('demo@example.test')
 await page.locator('input[type=password]').fill('demo123')
 await page.getByRole('button',{name:'Ingresar'}).click()
 await page.getByText('Unidades').waitFor()
 await page.locator('.summary-card').filter({hasText:'Ventas de hoy'}).getByText(/\$\s*50/).waitFor()
 await page.getByRole('button',{name:'Mi cuenta'}).click()
 await page.getByLabel('Confirmar contraseña').waitFor()
 await page.getByRole('button',{name:'Cancelar'}).click()
 await page.getByRole('dialog').waitFor({state:'hidden'})
 await page.getByRole('button',{name:'Comprobante'}).click()
 await page.getByRole('button',{name:'Descargar PDF'}).waitFor()
 await page.getByRole('dialog').getByRole('button',{name:'Close'}).click()
 await page.getByRole('dialog').waitFor({state:'hidden'})
 const go=async name=>{
 if(width===390)await page.getByRole('button',{name:'Menú'}).click()
 await page.getByRole('menuitem',{name}).click()
 }
 await go('Inventario')
 await page.getByText('Funda azul').waitFor()
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 await page.getByRole('button',{name:'Registrar'}).click()
 await page.getByText('Proveedor de la compra',{exact:true}).waitFor()
 const picker=page.locator('input[type=file]')
 await picker.setInputFiles({name:'foto.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
 await page.getByRole('img',{name:'foto.png'}).waitFor()
 await page.getByRole('button',{name:'Quitar foto.png'}).click()
 await page.getByRole('img',{name:'foto.png'}).waitFor({state:'hidden'})
 await page.getByRole('button',{name:'Cancelar'}).click()
 await page.getByRole('dialog').waitFor({state:'hidden'})
 for(const section of ['Clientes','Proveedores','Ventas','Permutas','Reservas','Reparaciones','Caja','Garantías','Reportes']){
 await go(section)
 await page.getByRole('heading',{name:section,exact:true}).waitFor()
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 if(section==='Reportes')continue
 await page.getByRole('button',{name:'Registrar',exact:true}).click()
 const modal=page.getByRole('dialog')
 await modal.getByRole('button',{name:'Guardar'}).waitFor()
 if(section==='Ventas'){
 await modal.getByLabel('Artículo').click()
 await page.getByText(/Funda azul · ARS/).last().click()
 await modal.locator('.entry-summary').getByText(/\$\s*10/).first().waitFor()
 await modal.getByRole('button',{name:'Agregar medio de pago'}).click()
 }
 assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await modal.getByRole('button',{name:'Cancelar'}).click()
 await modal.waitFor({state:'hidden'})
 }
 await go('Catálogo')
 await page.getByText('Guardar catálogo').waitFor()
 await go('Empleados')
 await page.getByText('Crear empleado').waitFor()
 assert.deepEqual(errors,[])
 console.log('Cliente web verificado a '+width+' px')
 await page.close()
 }
}finally{await browser.close()}
