'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright'),sharp=require('sharp');
const site=path.join(__dirname,'../../dist');
test('Painel admin: revisão de figurinhas requer prévia e registra decisão',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(10000);
 const image=await sharp({create:{width:100,height:100,channels:3,background:'#339955'}}).webp().toBuffer();
 const writes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>sessionStorage.setItem('piro_admin_token','fixture-admin'));
 let pending=true;
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url()),method=route.request().method();
  if(u.pathname.includes('/api/')){
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'authorization,content-type'};if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});const ok=json=>route.fulfill({json,headers:cors});
    if(u.pathname.endsWith('/admin/verify'))return ok({ok:true,expiresAt:Date.now()+3600000});
    if(u.pathname.endsWith('/admin/stickers'))return ok({items:pending?[{id:'aaaaaaaaaaaaaaaaaaaaaaaa',name:'teste-revisao',author:'teste',category:'reacoes',sound:false,visibility:'pending',updatedAt:'2026-12-29T00:00:00Z'}]:[],total:pending?1:0,pageSize:12});
    if(u.pathname.includes('/admin/stickers/')&&u.pathname.endsWith('/media'))return ok({sticker:{base64:image.toString('base64'),mime:'image/webp'},audio:null});
    if(u.pathname.endsWith('/review')){writes.push(route.request().postDataJSON());pending=false;return ok({ok:true});}
    if(u.pathname.endsWith('/grupos'))return ok({grupos:[]});
    if(u.pathname.includes('warn'))return ok({warns:[],banidos:[]});
    return ok({items:[],grupos:[],requests:[],rows:[]});
  }
  if(u.hostname!=='localhost')return route.abort();
  try{await route.fulfill({path:path.join(site,decodeURIComponent(u.pathname))});}catch{return route.fulfill({status:404});}
 });
 await page.goto('http://localhost/admin.html#figurinhas');
 const root=page.locator('#sticker-review-admin');await root.getByText('teste-revisao',{exact:true}).waitFor();
 const approve=root.getByRole('button',{name:'Aprovar',exact:true});assert.equal(await approve.isDisabled(),true);
 await root.getByRole('button',{name:'Ver mídia'}).click();await root.getByRole('button',{name:'Mídia carregada'}).waitFor();assert.equal(await approve.isDisabled(),false);
 await approve.click();await root.getByText('Nenhuma figurinha nesta fila.',{exact:true}).waitFor();
 assert.deepEqual(writes,[{decision:'published',expected:'pending',reason:'',revision:'2026-12-29T00:00:00Z'}]);assert.deepEqual(errors,[]);
});
