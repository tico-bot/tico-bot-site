'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const WEB = path.join(__dirname,'../../apps/website');
const profile = name => ({telefone:'5511999999999',mostrarTelefonePublico:true,profileId:'000000000000000000000001',nome:name,displayName:name,username:'teste',level:1,xp:25,gold:100,bio:'',grupos:[]});

for (const width of [390, 1440]) test('perfil reaproveita sessão e dados sociais, atualiza silenciosamente e revalida revogação ('+width+'px)', async t=>{
  const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});t.after(()=>context.close());
  const jwt='e30.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture-profile';
  await context.addInitScript(token=>{if(!sessionStorage.getItem('profile-fixture-init')){sessionStorage.setItem('profile-fixture-init','1');sessionStorage.setItem('piro_jwt',token);}},jwt);
  const page=await context.newPage();page.setDefaultTimeout(10000);
  const requests=[];let name='Primeira conta', slow=false, revoked=false;
  let release;
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()),p=url.pathname;
    if(p.includes('/api/')){
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET, OPTIONS'}});
      requests.push(p);
      if(p.endsWith('/user/me')&&slow)await new Promise(resolve=>{release=resolve;});
      const data=p.endsWith('/user/me')?profile(name):p.endsWith('/user/social/me')?{followingCount:12,followersCount:34,pendingCount:2}:p.endsWith('/user/profile-views')?{total:9,enabled:true}:p.endsWith('/admin/verify')?{ok:false}:{};
      return route.fulfill({status:revoked&&p.endsWith('/user/me')?401:200,json:data,headers:{'access-control-allow-origin':'*'}});
    }
    if(url.hostname!=='localhost')return route.abort();
    try{const f=path.join(WEB,decodeURIComponent(p));if(!fs.statSync(f).isFile())throw Error();return route.fulfill({path:f});}catch{return route.fulfill({status:404});}
  });
  const relevant=()=>requests.filter(p=>['/user/me','/user/social/me','/user/profile-views'].some(x=>p.endsWith(x)));
  const waitName=async value=>{await page.waitForFunction(v=>document.getElementById('perfil-nome')?.textContent===v,value);};
  const expiredCache=async()=>page.evaluate(()=>{for(let i=0;i<sessionStorage.length;i++){const k=sessionStorage.key(i);if(k.startsWith('tico:session-cache:v1:profile-')){const record=JSON.parse(sessionStorage.getItem(k));record.savedAt=Date.now()-56_000;sessionStorage.setItem(k,JSON.stringify(record));}}});
  await page.goto('http://localhost/perfil.html');
  await waitName(name);
  await page.waitForFunction(()=>document.getElementById('own-followers-count')?.textContent==='34');
  await page.waitForFunction(()=>!!window.TicoInteligente?.getCachedUserProfile?.()&&!!window.TicoInteligente?.getCachedProfileStats?.());
  assert.equal(await page.locator('#profile-refresh-status').isVisible(),false);
  assert.equal(relevant().filter(p=>p.endsWith('/user/me')).length,1);
  const before=relevant().length;
  await page.reload();
  await waitName(name);
  await page.waitForFunction(()=>document.getElementById('own-followers-count')?.textContent==='34');
  await page.waitForTimeout(400);
  assert.equal(relevant().length,before,'dados recentes não voltam à API');
  assert.equal(await page.locator('#profile-refresh-status').isVisible(),false);
  assert.equal(await page.locator('#tela-loading').isVisible(),false);

  await page.goto('http://localhost/index.html');
  await page.waitForFunction(()=>window.TICO_AUTH_STATE?.member && !window.TICO_AUTH_STATE?.verifying);
  const afterRanking=relevant().length;
  await page.goto('http://localhost/perfil.html');
  await waitName(name);
  await page.waitForFunction(()=>document.getElementById('own-followers-count')?.textContent==='34');
  await page.waitForTimeout(350);
  assert.equal(relevant().length,afterRanking,'voltar ao perfil pelo ranking também reutiliza o cache');
  await expiredCache();
  slow=true;name='Conta atualizada';
  await page.reload();
  await waitName('Primeira conta');
  assert.equal(await page.locator('#profile-refresh-status').isVisible(),false);
  assert.equal(await page.locator('#tela-loading').isVisible(),false);
  assert.ok(release,'consulta em segundo plano iniciou');
  slow=false;release();await waitName(name);
  await page.evaluate(()=>window.TicoInteligente.invalidateUserProfile());
  assert.equal(await page.evaluate(()=>window.TicoInteligente.getCachedUserProfile()),null);
  name='Após edição';await page.reload();await waitName(name);

  await expiredCache();revoked=true;
  await page.reload();await page.waitForURL('**/login.html**');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('piro_jwt')),null);
  revoked=false;name='Outra conta';
  await page.evaluate(token=>sessionStorage.setItem('piro_jwt',token),jwt+'-next');
  const differentAccount=relevant().filter(p=>p.endsWith('/user/me')).length;
  await page.goto('http://localhost/perfil.html');await waitName(name);
  assert.equal(relevant().filter(p=>p.endsWith('/user/me')).length,differentAccount+1,'a nova sessão não usa o retrato da conta anterior');
});
