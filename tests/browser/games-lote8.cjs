const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
test('central e corrida em três larguras',async t=>{
 const browser=await chromium.launch({channel:'chrome'});
 t.after(()=>browser.close());
 for(const width of [1440,390,320]) await t.test(String(width),async t=>{
  const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
  t.after(()=>context.close());
  const page=await context.newPage();
  page.setDefaultTimeout(6000);
  await page.addInitScript(()=>sessionStorage.setItem('piro_jwt','teste'));
  let requests=0;
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname.includes('/api/')){
    if(url.pathname.endsWith('/user/grupos')) return route.fulfill({json:{grupos:[{jid:'123@g.us',nome:'Teste',gold:1000}]}});
    if(url.pathname.endsWith('/corrida/apostar')){
     requests++;
     await new Promise(resolve=>setTimeout(resolve,250));
     return route.fulfill({json:{vencedorIdx:0,escolhaIdx:0,ganhou:true,aposta:50,premio:185,lucroLiq:135,saldoFinal:1135}});
    }
    return route.fulfill({json:{name:'Teste'}});
   }
   if(url.hostname!=='localhost')return route.abort();
   try { await route.fulfill({path:path.join(__dirname,'../../apps/website',decodeURIComponent(url.pathname))}); }
   catch { await route.fulfill({status:404}); }
  });
  await page.goto('http://localhost/cassino.html?origem=teste#jogos');
  await page.waitForURL('**/Jogos/cassino.html?origem=teste#jogos');
  await page.locator('[data-category="corrida"]').click();
  assert.equal(await page.locator('[data-game-link]:visible').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>innerWidth).map(e=>[e.className,e.getBoundingClientRect().right]))));
  await page.locator('[data-game-link]:visible').click();
  await page.locator('.bicho-card').first().click();
  await page.locator('#aposta-input').fill('50');
  await page.locator('#btn-correr').click();
  assert.equal(await page.locator('#grupo-select').isDisabled(),true);
  await page.evaluate(()=>apostar());
  await page.locator('.corrida-result.show').waitFor();
  assert.equal(requests,1);
  assert.equal(await page.locator('#grupo-select').isDisabled(),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>innerWidth).map(e=>[e.className,e.getBoundingClientRect().right]))));
 });
});
