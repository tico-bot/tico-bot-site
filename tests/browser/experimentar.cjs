'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('Experimente o Tico em navegador isolado',async t=>{
  const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
  for(const width of [1440,390,320])for(const member of [false,true])await t.test(width+' '+(member?'conta':'visitante'),async t=>{
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    t.after(()=>page.close());page.setDefaultTimeout(4000);
    const errors=[],requests=[],writes=[];
    page.on('pageerror',err=>errors.push(err.message));
    if(member)await page.addInitScript(value=>sessionStorage.setItem('piro_jwt',value),token);
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      requests.push(req.url());
      if(!['GET','OPTIONS'].includes(req.method()))writes.push(req.method());
      if(url.pathname.includes('/api/')){
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'};
        if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
        return route.fulfill({headers,json:url.pathname.endsWith('/user/me')?
          {idWhatsApp:'5511000000001@s.whatsapp.net',username:'lia',displayName:'Lia Teste',nome:'Lia Teste'}:{notifications:[],unreadCount:0}});
      }
      if(url.hostname!=='localhost')return route.abort();
      return route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)}).catch(()=>route.fulfill({status:404}));
    });
    await page.goto('http://localhost/experimentar.html');
    const input=page.locator('#demo-input'),log=page.locator('#demo-history');
    await page.locator('#demo-examples button').first().waitFor();
    if(member)await page.locator('.tico-floating-nav').waitFor();
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    assert.ok(await fits());
    await page.screenshot({path:path.join(os.tmpdir(),'tico-demo-'+width+'-'+member+'.png'),fullPage:true});
    await input.focus();
    assert.ok(await input.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===el;
    }),'campo livre da barra inferior');
    await input.fill('/per');await input.press('ArrowDown');await input.press('Enter');
    assert.equal(await input.inputValue(),'/perfil ');await input.press('Enter');
    assert.match(await log.innerText(),/PERFIL DO USUÁRIO/);
    await input.fill('/f');await page.getByRole('button',{name:'Enviar na simulação'}).click();
    assert.match(await log.innerText(),/FIGURINHA/);
    await page.locator('#demo-category').selectOption('games');
    await page.locator('#demo-examples button').click();
    await page.locator('#demo-choices button').nth(1).click();
    assert.match(await log.innerText(),/ACERTOU/);
    for(const value of ['/antilink on','/afk estudando']){
      await input.fill(value);await input.press('Enter');await page.locator('#demo-choices button').first().click();
    }
    assert.match(await log.innerText(),/advertência/);assert.match(await log.innerText(),/há 2min/);
    await input.fill('/sa15');await input.press('Enter');await page.getByText('Ouvir figurinha').click();
    await input.fill('<img src=x onerror=privateMarker>');await input.press('Enter');
    assert.equal(await log.locator('img').count(),0);assert.match(await log.innerText(),/Não reconheci/);
    await input.fill('/ping');await input.press('Enter');assert.ok(await log.locator('a[href="comandos.html"]').count());
    await page.evaluate(()=>{const f=document.querySelector('#demo-form'),i=document.querySelector('#demo-input');
      for(let n=0;n<40;n++){i.value='/teste'+n;f.requestSubmit();}});
    assert.equal(await log.locator(':scope > div').count(),32);
    await page.locator('#demo-reset').click();assert.equal(await log.locator(':scope > div').count(),2);
    assert.ok(await fits());assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    assert.equal(requests.filter(url=>url.endsWith('/command-catalog.json')).length,1);
    assert.ok(!requests.some(url=>/privateMarker|\/api\/(?:studio|gallery|public\/commands|commands)/.test(url)));
    if(member)assert.ok(requests.some(url=>url.endsWith('/user/me')));
  });
});
