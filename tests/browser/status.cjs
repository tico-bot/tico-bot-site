'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('Central de status em navegador isolado',async t=>{
  const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
  for(const width of [1440,390,320])for(const member of [false,true])await t.test(width+' '+(member?'conta':'visitante'),async t=>{
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    t.after(()=>page.close());page.setDefaultTimeout(4000);
    const errors=[],requests=[],writes=[];
    page.on('pageerror',err=>errors.push(err.message));
    if(member)await page.addInitScript(value=>sessionStorage.setItem('piro_jwt',value),token);
    let mode='healthy',calls=0;
    await page.clock.install();
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      requests.push(req.url());
      if(!['GET','OPTIONS','HEAD'].includes(req.method()))writes.push(req.method());
      if(url.pathname.includes('/api/')){
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'};
        if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
        if(url.pathname.endsWith('/public/status')){
          calls++;
          if(mode==='down')return route.fulfill({headers,status:503,body:'private'});
          if(mode==='timeout')return;
          const json={checkedAt:await page.evaluate(()=>Date.now())-(mode==='stale'?300000:0),whatsapp:mode==='partial'?'unavailable':'operational',queries:'operational',debug:'private'};
          if(mode==='missing')delete json.queries;
          return route.fulfill({headers,json});
        }
        return route.fulfill({headers,json:url.pathname.endsWith('/user/me')?
          {idWhatsApp:'5511000000001@s.whatsapp.net',username:'lia',displayName:'Lia Teste',nome:'Lia Teste'}:{notifications:[],unreadCount:0}});
      }
      if(url.hostname!=='localhost')return route.abort();
      return route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)}).catch(()=>route.fulfill({status:404}));
    });
    await page.goto('http://localhost/status.html');
    const button=page.locator('#refresh');
    const done=()=>page.waitForFunction(()=>document.getElementById('refresh').textContent==='Atualizar agora');
    await done();
    assert.equal(calls,2);
    assert.equal(await page.locator('#overall').innerText(),'Operacional');
    assert.equal(await page.locator('#components article').count(),4);
    if(member)await page.locator('.tico-floating-nav').waitFor();
    assert.equal(await button.isDisabled(),true);
    for(const [state,level] of [['partial','partial'],['missing','operational'],['stale','unknown'],['down','unknown'],['timeout','unknown']]){
      mode=state;
      await page.clock.fastForward(16000);
      await button.focus();
      await button.press('Enter');
      if(mode==='timeout')await page.clock.fastForward(6000);
      await done();
      assert.equal(await page.locator('#overall').getAttribute('data-level'),level);
      if(mode==='stale')assert.match(await page.locator('#components').innerText(),/Dados desatualizados/);
      if(mode==='missing')assert.equal(await page.locator('#components [data-level=unknown]').count(),2);
      assert.doesNotMatch(await page.locator('main').innerText(),/private|onrender|https:/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    assert.equal(calls,12);
    mode='healthy';
    await page.clock.fastForward(121000);
    await done();
    assert.equal(calls,14);
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes,[]);
  });
});
