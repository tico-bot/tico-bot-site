
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright'),sharp=require('sharp');
const site=path.join(__dirname,'../../apps/website');
const token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('Tico Studio edita, cancela, confirma destino e mostra prévia em desktop e celular',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 const png=await sharp({create:{width:300,height:200,channels:3,background:'#55886a'}}).png().toBuffer();
 const webp=await sharp(png).resize(384,384,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).webp().toBuffer();
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(10000);
  const renderBodies=[],sends=[],saves=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.addInitScript(token=>sessionStorage.setItem('piro_jwt',token),token);
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname.includes('/api/')){
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    const fulfill=json=>route.fulfill({json,headers:cors});
    if(u.pathname.endsWith('/studio/render')){renderBodies.push(route.request().postDataJSON());return fulfill({id:'preview-example',expiresAt:Date.now()+300000,mode:'silent',duration:0,animated:false,sticker:{base64:webp.toString('base64'),bytes:webp.length,mime:'image/webp'},audio:null});}
    if(u.pathname.endsWith('/studio/save')){saves.push(route.request().postDataJSON());return fulfill({id:'saved'});}
    if(u.pathname.endsWith('/studio/send')){sends.push(route.request().postDataJSON());return fulfill({ok:true});}
    if(u.pathname.endsWith('/group-panel/groups'))return fulfill({groups:[{id:'123@g.us',name:'Comunidade Teste',canConfigure:true}]});
    if(u.pathname.endsWith('/user/me'))return fulfill({idWhatsApp:'5511000000001@s.whatsapp.net',username:'teste',displayName:'Pessoa Teste',nome:'Pessoa Teste'});
    if(u.pathname.includes('/notifications'))return fulfill({notifications:[],unreadCount:0});
    return fulfill({requests:[],items:[]});
   }
   if(u.hostname!=='localhost')return route.abort();
   try {await route.fulfill({path:path.join(site,decodeURIComponent(u.pathname))});}catch{await route.fulfill({status:404});}
  });
  await page.goto('http://localhost/studio.html');
  await page.getByRole('heading',{name:'Uma figurinha. Do seu jeito.'}).waitFor();
  await page.locator('#studio-visual').setInputFiles({name:'teste.png',mimeType:'image/png',buffer:png});
  await page.locator('#source-image').waitFor({state:'visible'});
  await page.getByRole('button',{name:'Ajustar enquadramento'}).click();
  await page.getByRole('button',{name:'Usar este recorte'}).click();
  await page.getByText('recorte.png',{exact:true}).waitFor();
  await page.locator('#studio-shape').selectOption('circle');
  await page.locator('#studio-border').check();
  await page.locator('#studio-text').fill('Criado no Tico');
  await page.locator('#studio-rights').check();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow inicial');
  await page.screenshot({path:path.join(os.tmpdir(),'tico-studio-editor-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Gerar figurinha'}).click();
  try { await page.getByText('Figurinha pronta! Confira a prévia e escolha o destino.',{exact:true}).waitFor(); } catch(e) { console.log('diagnostic', await page.locator('#studio-status').textContent(), 'renders',renderBodies.length,'errors', errors, 'valid', await page.locator('#studio-form').evaluate(f=>f.checkValidity())); throw e; }
  assert.equal(renderBodies[0].appearance.shape,'circle');assert.equal(renderBodies[0].appearance.border,true);assert.equal(renderBodies[0].appearance.text,'Criado no Tico');
  assert.ok(renderBodies[0].visual);assert.equal(renderBodies[0].rights,true);assert.equal(renderBodies[0].soundSource,'none');
  await page.locator('#studio-library-name').fill('minha-figurinha');
  await page.locator('#studio-library-rights').check();
  await page.getByRole('button',{name:'Guardar figurinha'}).click();
  await page.getByText('Figurinha guardada no acervo.',{exact:true}).waitFor();
  assert.deepEqual(saves,[{id:'preview-example',name:'minha-figurinha',category:'',scope:'personal',rights:true}]);
  await page.locator('#studio-destination').selectOption('group');
  await page.getByRole('option',{name:'Comunidade Teste'}).waitFor({state:'attached'});
  await page.locator('#studio-group').selectOption('123@g.us');
  await page.getByRole('button',{name:'Enviar figurinha'}).click();
  await page.getByText('Figurinha enviada ao WhatsApp.',{exact:true}).waitFor();
  assert.deepEqual(sends,[{id:'preview-example',destination:'group',groupId:'123@g.us'}]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow resultado');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(os.tmpdir(),'tico-studio-result-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Limpar editor'}).click();
  assert.equal(await page.locator('#preview-delivery').isVisible(),false);
 });
});
