'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
test('jogos comunitários e links para catálogo em desktop e mobile',async t=>{
 const browser=await chromium.launch({channel:'chrome'});
 t.after(()=>browser.close());
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
  const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
  t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(7000);
  await page.addInitScript(()=>sessionStorage.setItem('piro_jwt','teste'));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname.includes('/api/')){
    if(url.pathname.endsWith('/public/commands'))return route.fulfill({path:path.join(__dirname,'../../apps/website/assets/data/command-catalog.json'),contentType:'application/json'});
    return route.fulfill({json:{name:'Teste'}});
   }
   if(url.hostname!=='localhost')return route.abort();
   try{await route.fulfill({path:path.join(__dirname,'../../apps/website',decodeURIComponent(url.pathname))});}
   catch{return route.fulfill({status:404});}
  });
  await page.goto('http://localhost/Jogos/cassino.html');
  assert.equal(await page.locator('.community-game:visible').count(),5);
  assert.deepEqual((await page.locator('.community-game-command').allTextContents()).map(x=>x.trim().split(/\s+/)[0]),['/stop','/caca','/sudoku','/historia','/tq']);
  assert.match(await page.locator('.community-lobby-note').innerText(),/avançam automaticamente/);
  assert.equal(await page.locator('[data-game-link]:visible').count(),4);
  await page.locator('[data-category="corrida"]').click();
  assert.equal(await page.locator('[data-game-link]:visible').count(),1);
  assert.equal(await page.locator('.community-game:visible').count(),5);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const link=page.locator('.community-game').filter({hasText:'Torneio de quiz'});
  await link.focus();await page.keyboard.press('Enter');
  await page.waitForURL('**/comandos.html?q=tq#command-heading');
  await page.locator('#command-list .command-card').first().waitFor();
  assert.equal(await page.locator('#command-search').inputValue(),'tq');
  assert.match(await page.locator('#command-list').innerText(),/\/tq.*B/i);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
 });
});