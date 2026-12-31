import {test,expect} from '@playwright/test'
test('visualizador local',async({page})=>{
 const base='C:/Users/Rosilene/.codex/visualizations/2026/12/23/01a2a3af-ee47-7990-9a0c-9761556e09d5/refino/'
 const errors:string[]=[]
 page.on('pageerror',e=>{errors.push(e.message.slice(0,270))})
 await page.setViewportSize({width:990,height:892})
 await page.goto('file:///'+base+'Rodrigo-Morante-3D.html')
 await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:20000})
 for(const pose of ['corpo','frente','perfil','costas','rosto']){
   const button=page.locator('[data-pose="'+pose+'"]')
   await button.click()
   await expect(button).toHaveAttribute('aria-pressed','true')
   await page.screenshot({path:base+'viewer-'+pose+'.png'})
 }
 await page.mouse.move(486,473)
 await page.mouse.down()
 await page.mouse.move(566,455,{steps:5})
 await page.mouse.up()
 await page.mouse.wheel(0,-100)
 await expect(page.locator('[aria-pressed=true]')).toHaveCount(0)
 await page.setViewportSize({width:390,height:800})
 await page.locator('[data-pose=corpo]').click()
 await page.screenshot({path:base+'viewer-compacto.png'})
 expect(errors).toEqual([])
})
test('planta',async({page})=>{
 const base='C:/Users/Rosilene/.codex/visualizations/2026/12/23/01a2a3af-ee47-7990-9a0c-9761556e09d5/refino/'
 const errors:string[]=[]
 page.on('pageerror',e=>{console.log(e.message.slice(0,300));errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,180));errors.push(m.text().slice(0,180))}})
 await page.routeWebSocket(/.*/,()=>{})
 await page.setViewportSize({width:588,height:995})
 await page.goto('/rod-audit.local.html',{waitUntil:'domcontentloaded'})
 await expect(page.locator('canvas').first()).toBeVisible({timeout:30000})
 const data=await page.evaluate(()=>window.examine())
 console.log('GLB',data)
 expect(data.skins).toBeGreaterThanOrEqual(7)
 expect(data.dims[1]).toBeCloseTo(1.854,3)
 expect(data.feet).toBeCloseTo(0,4)
 expect(data.gap).toBeGreaterThan(.005)
 expect(data.limited).toBe(true)
 await expect(page.locator('img#floor-symbol')).toHaveCount(1,{timeout:30000})
 const topView=await page.locator('img#floor-symbol').getAttribute('src')
 await import('node:fs/promises').then(m=>m.writeFile(base+'superior.png',Buffer.from(topView.split(',')[1],'base64')))
 const frames=()=>page.evaluate(async()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
 const pose=async(view,shot=view)=>{
   await frames();await page.evaluate(v=>window.look(v),view);await frames()
   await page.screenshot({path:base+'erp-'+shot+'.png'})
   console.log(shot)
 }
 const change=async(...args)=>{await page.evaluate(a=>window.show(...a),args);await frames()}
 await pose('rodrigo')
 await page.setViewportSize({width:792,height:750});await pose('detalhe')
 await page.setViewportSize({width:1300,height:860})
 await change('scene')
 await pose('cozinha')
 await page.evaluate(()=>window.door(true))
 await page.waitForTimeout(700)
 await page.evaluate(()=>window.door(false))
 await page.waitForTimeout(400)
 await page.evaluate(()=>window.door(true))
 await page.waitForTimeout(3000)
 await pose('emUso')
 if(!process.env.CURTO){
  await page.setViewportSize({width:768,height:1024})
  await change('paneleiro-vidro-50')
  await pose('moldura')
  await change('balcao-40','angelin')
  await pose('tampo')
  await page.setViewportSize({width:1100,height:745})
  await change('cozinha-6p-320','canary')
  await pose('frontal','canary')
  await change('cozinha-6p-320','angelin')
  await pose('conjunto','angelin')
 }
 expect(errors).toEqual([])
})
test('verificar volumes e exportar',async({page})=>{
 const base='C:/Users/Rosilene/.codex/visualizations/2026/12/23/01a2a3af-ee47-7990-9a0c-9761556e09d5/refino/'
 const errors:string[]=[]
 page.on('pageerror',e=>{console.log(e.message.slice(0,400));errors.push(e.message)})
 page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,235))})
 await page.route('**/estudo-rosto.png',r=>r.fulfill({path:'C:/Users/Rosilene/.codex/visualizations/2026/12/23/01a2a3af-ee47-7990-9a0c-9761556e09d5/refino/fontes/textura.png',contentType:'image/png'}))
 await page.goto('/rod-study.local.html')
 const canvas=page.locator('canvas')
 await expect(canvas).toBeVisible({timeout:17000})
 const stats=await page.evaluate(()=>[window.dimensions,window.triangles])
 console.log('metros, faces',stats)
 for(const view of (process.env.FOTOS || 'posicao,rosto,lado,perfil,costas,mini,frente').split(',')){
  await page.evaluate(v=>window.preview(v),view)
  await canvas.screenshot({path:base+view+'.png',omitBackground:view==='mini'})
 }
 expect(errors).toEqual([])
 const file=page.waitForEvent('download')
 await page.evaluate(()=>window.exportRod())
 await (await file).saveAs(base+'rodrigo-morante.glb')
})
