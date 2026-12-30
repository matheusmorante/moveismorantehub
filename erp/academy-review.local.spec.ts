import {test,expect} from '@playwright/test'

test.beforeEach(async ({context,page})=>{
  await context.route('https://fonts.googleapis.com/**',route=>route.abort())
  await context.route('**/src/context/AuthContext.tsx*',route=>route.fulfill({contentType:'application/javascript',body:'export const useAuth = () => ({ user: { id: "academy-content-audit" } });'}))
  page.on('pageerror', error=>console.log('page error',error.message.slice(0,160)))
})
const visit = (page, query='') => page.goto('/academy-review.local.html?'+query,{waitUntil:'domcontentloaded'})
const section = (page,id) => page.locator('[data-academy-section="'+id+'"]')

for(const [width,appearance] of [[360,'dark'],[1360,'light']] as const){
  test('all groups '+width, async({page},info)=>{
    await page.setViewportSize({width,height:850})
    await visit(page,'appearance='+appearance)
    await expect(page.getByRole('heading',{name:'Academia Morante'})).toBeVisible({timeout:50000})
    const groups = await page.evaluate(()=>window.academyData)
    console.log('Groups',groups.length,'themes',new Set(groups.map(g=>g.tema)).size,'topics',groups.reduce((n,g)=>n+g.topicCount,0),'sections',groups.flatMap(g=>g.slides).length)
    for(const g of groups) {
      await page.evaluate(query=>{
        window.history.pushState(null,'','?'+query)
        window.dispatchEvent(new PopStateEvent('popstate'))
      },new URLSearchParams({tema:g.tema,topico:g.topico,appearance}).toString())
      await expect(section(page,g.slides[0])).toBeVisible()
      await expect(page.locator('[data-academy-section]')).toHaveCount(g.slides.length)
      await expect(page.locator('[data-academy-topic]')).toHaveCount(g.topicCount)
      await expect(page.locator('article input, article textarea, article form')).toHaveCount(0)
      // O conector horizontal de uma etapa chega ao círculo da próxima. Confira o caminho inteiro e o texto de cada etapa.
      const overflow = await page.evaluate(()=>[...document.querySelectorAll('article, section[data-academy-section], table, li:not(.academy-path > li), .academy-path, .academy-path li > div, .academy-diagram, td, th, footer, .academy-page')].filter(x=>x.clientWidth>0 && x.scrollWidth>x.clientWidth+1).map(x=>[x.tagName,x.closest('[data-academy-section]')?.getAttribute('data-academy-section'),x.clientWidth,x.scrollWidth]))
      expect.soft(overflow,g.topico).toEqual([])
      for(const id of ['ven-pp-1','ven-cr-simulacoes','ven-pg-2','ven-cli-1','ent-as-pagamento-parcial','est-ci-3','atd-qf-2','int-pl-visita','fin-lt-1','mnt-ad-1','ven-st-1']){
        if(!g.slides.includes(id)) continue
        const el = section(page,id)
        await el.scrollIntoViewIfNeeded()
        if(id==='ven-pg-2') await expect(el.locator('img')).toHaveJSProperty('complete',true)
        const path=info.outputPath(id+'.png')
        await el.screenshot({path,animations:'disabled'})
        console.log('capture',path)
        if(id==='ven-pg-2'){
          const points=el.locator('figure button')
          const a = await points.nth(0).boundingBox()
          const b = await points.nth(1).boundingBox()
          expect(a!.x).toBeGreaterThan(b!.x+b!.width)
          await points.first().click()
          await expect(points.first()).toHaveAttribute('aria-pressed','true')
          await expect(el.getByText(/campo Taxa R\$/)).toBeVisible()
        }
        if(id==='ven-cr-simulacoes'||id==='ven-pg-2'){
          const table = el.getByRole('table')
          await expect(table.getByRole('columnheader')).toHaveCount(2)
          const row=table.getByRole('rowheader').first()
          const detail=table.getByRole('cell').first()
          const a=await row.boundingBox(), b=await detail.boundingBox()
          if(id==='ven-cr-simulacoes' && width===360) expect(b!.y).toBeGreaterThan(a!.y)
          else expect(b!.x).toBeGreaterThan(a!.x)
        }
      }
    }
  })
}
test('keyboard and free reading',async({page},info)=>{
  await page.setViewportSize({width:320,height:760})
  await visit(page,'tema=vendas&topico=ven-cadastro-cliente&appearance=dark')
  const guide=page.getByRole('group',{name:'Como selecionar ou cadastrar o cliente na venda'})
  const list=guide.getByRole('button',{name:'Ler todos os passos'})
  await list.focus()
  await page.keyboard.press('ArrowRight')
  await expect(guide.getByText('Passo 2 de 6',{exact:true})).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(guide.getByRole('listitem')).toHaveCount(6)
  await page.keyboard.press('Enter')
  await expect(guide.getByText('Passo 2 de 6',{exact:true})).toBeVisible()
  const customer=page.getByRole('article',{name:'Cadastro de cliente'})
  await customer.locator('footer').screenshot({path:info.outputPath('footer.png')})
  console.log('capture',info.outputPath('footer.png'))
  await customer.getByRole('button',{name:'Próximo tópico'}).click()
  await expect(page.getByRole('article',{name:'Status do pedido e cancelamento'})).toBeVisible()
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('morante-academy-progress-v1:academy-content-audit')!).completedLessonIds)).toEqual([])
})
