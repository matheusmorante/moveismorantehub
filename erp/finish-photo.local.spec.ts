import {test,expect} from '@playwright/test'
test('cores',async({page},info)=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
  await page.goto('/finish-photo.local.html',{waitUntil:'domcontentloaded'})
  await expect(page.locator('canvas')).toBeVisible()
  const frames=()=>page.evaluate(async()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
  const change=async(unit,finish,open=false)=>{
    await page.evaluate(([u,f,o])=>window.kitchen(u,f,o),[unit,finish,open])
    await frames()
    if(open)await page.waitForTimeout(1250)
  }
  const render=async(view,file=view)=>{
    await page.evaluate(v=>window.look(v),view)
    await frames()
    await page.screenshot({path:info.outputPath(file+'.png')})
    console.log(file)
  }
  await frames()
  await render('moldura')
  await render('frente')
  await change('balcao-40','angelin')
  await render('tampo')
  await render('borda')
  await page.setViewportSize({width:1100,height:745})
  await change('cozinha-6p-320','canary')
  await render('aereo')
  await render('brilho')
  if(process.env.ALL_VIEWS) {
    await render('conjunto','canary')
    await change('cozinha-6p-320','angelin')
    await render('conjunto','angelin')
    await change('cozinha-6p-320','canary',true)
    await render('conjunto','aberta')
  }
  expect(errors).toEqual([])
})
