'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright'),sharp=require('sharp');
const site=path.join(__dirname,'../../dist');
const token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
const id='aaaaaaaaaaaaaaaaaaaaaaaa',pub='bbbbbbbbbbbbbbbbbbbbbbbb',group='cccccccccccccccccccccccc';
const row=(identifier,name,visibility,own=false)=>({id:identifier,name,category:'reacoes',visibility,own,favorite:false,sound:false,duration:0,uses:2,author:own?'teste':'criador',updatedAt:new Date().toISOString()});
test('Galeria: pesquisa, favoritos, revisão voluntária, grupo e mobile',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 const webp=await sharp({create:{width:120,height:120,channels:4,background:'#558866'}}).webp().toBuffer();
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});t.after(()=>context.close());
   const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[],writes=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.addInitScript(token=>sessionStorage.setItem('piro_jwt',token),token);
   const own=row(id,'bom-dia','private',true),community=row(pub,'legal','published'),groupItem=row(group,'do-grupo','group');
   await page.route('**/*',async route=>{
     const u=new URL(route.request().url()),method=route.request().method();
     if(u.pathname.includes('/api/')){
       const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,PUT,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
       if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});const fulfill=json=>route.fulfill({json,headers:cors});
       if(u.pathname.endsWith('/gallery')){requests.push(Object.fromEntries(u.searchParams));let rows={mine:[own],favorites:own.favorite?[own]:[],public:[community],group:[groupItem]}[u.searchParams.get('tab')]||[];if(u.searchParams.get('q'))rows=rows.filter(x=>x.name.includes(u.searchParams.get('q')));return fulfill({items:rows,total:rows.length,page:1,pageSize:12});}
       if(u.pathname.endsWith('/media'))return fulfill({sticker:{base64:webp.toString('base64'),mime:'image/webp'},audio:null});
       if(u.pathname.includes('/gallery/')&&method!=='GET'){const data=route.request().postDataJSON();writes.push({path:u.pathname,data});if(u.pathname.endsWith('/favorite'))own.favorite=data.enabled; if(u.pathname.endsWith('/publish'))own.visibility='pending';return fulfill({ok:true});}
       if(u.pathname.endsWith('/group-panel/groups'))return fulfill({groups:[{id:'123@g.us',name:'Grupo Teste',canConfigure:true}]});
       if(u.pathname.endsWith('/user/me'))return fulfill({idWhatsApp:'5511000000001@s.whatsapp.net',username:'teste',displayName:'Pessoa Teste',nome:'Pessoa Teste'});
       if(u.pathname.includes('/notifications'))return fulfill({notifications:[],unreadCount:0});
       return fulfill({items:[],requests:[]});
     }
     if(u.hostname!=='localhost')return route.abort();
     try{await route.fulfill({path:path.join(site,decodeURIComponent(u.pathname))});}catch{await route.fulfill({status:404});}
   });
   await page.goto('http://localhost/galeria.html');
   await page.getByRole('button',{name:'Abrir bom-dia'}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.locator('#gallery-type').selectOption('static');
   await page.locator('#gallery-select').waitFor({state:'visible'});
   await page.locator('#gallery-select').press('Enter');
   await page.getByRole('button',{name:'Abrir bom-dia'}).press('Space');
   await page.locator('#gallery-target').fill('humor');
   await page.locator('#gallery-apply').click();
   await page.locator('#gallery-move').waitFor({state:'hidden'});
   assert.deepEqual(writes[0].data,{ids:[id],collection:'humor'});
   assert.ok(requests.some(r=>r.type==='static'));
   await page.locator('#gallery-type').selectOption('');
   await page.locator('#gallery-search').fill('inexistente');await page.getByText('Nenhuma figurinha encontrada.',{exact:true}).waitFor();assert.ok(requests.some(r=>r.q==='inexistente'));
   await page.locator('#gallery-search').fill('');await page.getByRole('button',{name:'Abrir bom-dia'}).click();
   await page.locator('#gallery-detail-image').waitFor({state:'visible'});
   await page.getByRole('button',{name:'☆ Favoritar'}).click();await page.getByRole('button',{name:'★ Remover favorito'}).waitFor();
   await page.getByRole('button',{name:'Fechar detalhes'}).click();await page.getByRole('tab',{name:'Favoritas'}).click();await page.getByRole('button',{name:'Abrir bom-dia'}).click();
   await page.getByRole('button',{name:'Enviar para publicação'}).click();await page.locator('#gallery-dialog').waitFor({state:'hidden'});
   assert.ok(writes.some(w=>w.path.endsWith('/publish')&&w.data.rights));
   await page.getByRole('tab',{name:'Comunidade'}).click();await page.getByRole('button',{name:'Abrir legal'}).click();
   await page.getByRole('button',{name:'Denunciar'}).click();await page.locator('#gallery-report-reason').selectOption('privacy');await page.getByRole('button',{name:'Confirmar denúncia'}).click();await page.locator('#gallery-dialog').waitFor({state:'hidden'});
   assert.ok(writes.some(w=>w.path.endsWith('/report')&&w.data.reason==='privacy'));
   await page.getByRole('tab',{name:'Grupos'}).click();await page.getByRole('option',{name:'Grupo Teste'}).waitFor({state:'attached'});await page.locator('#gallery-group').selectOption('123@g.us');
   await page.getByRole('button',{name:'Abrir do-grupo'}).click();await page.getByRole('button',{name:'Enviar ao grupo'}).click();await page.getByText('Figurinha enviada ao WhatsApp.',{exact:true}).waitFor();
   assert.ok(writes.some(w=>w.path.endsWith('/send')&&w.data.groupId==='123@g.us'));
   await page.getByRole('button',{name:'Fechar detalhes'}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
   await page.screenshot({path:path.join(os.tmpdir(),'tico-gallery-'+width+'.png'),fullPage:true});
   await page.evaluate(()=>{sessionStorage.removeItem('piro_jwt');window.dispatchEvent(new Event('tico-auth-state-change'));});
   assert.equal(await page.locator('.gallery-card').count(),0);
   assert.equal(await page.locator('#gallery-group option').count(),1);
 });
});
