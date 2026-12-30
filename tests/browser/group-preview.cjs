'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
test('Abas da ilustração do grupo',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  for(const width of [1440,390,320])await t.test(String(width),async t=>{
    const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<500});
    t.after(()=>page.close());
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      return url.hostname==='localhost'?route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)}):route.abort();
    });
    await page.goto('http://localhost/tico.html');
    const panel=page.getByRole('tabpanel');
    const tab=name=>page.getByRole('tab',{name,exact:true});
    for(const [name,text] of [['Moderação','Anti-Flood'],['Configurações','Boas-vindas'],['Visão geral','Proteção Anti-Link']]){
      if(width<500)await tab(name).tap();else await tab(name).click();
      assert.equal(await panel.count(),1);
      assert.ok((await panel.innerText()).includes(text));
      assert.equal(await tab(name).getAttribute('aria-selected'),'true');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await tab('Visão geral').press('ArrowLeft');
    assert.match(await panel.innerText(),/Prefixo/);
    await page.keyboard.press('Home');
    assert.match(await panel.innerText(),/Membros/);
  });
});
