'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const dist=path.resolve(__dirname,'../../dist');
const contexts=[
 ['login.html','login'],['cadastro.html','register'],['perfil.html','profile'],
 ['progresso.html','progress'],['index.html','ranking'],['Jogos/cassino.html','games'],
 ['suporte.html','support'],['planos.html','plans'],['assinaturas.html','subscriptions'],
 ['novidades.html','news'],['recuperar.html','expired'],['403.html','forbidden'],
 ['404.html','missing'],['500.html','failure'],['503.html','failure']
];
async function fixture(page,file,webgl){
 const errors=[],requests=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url()),name=url.pathname.split('/').at(-1);
   if(url.hostname!=='localhost')return route.fulfill({body:'',contentType:'text/css'});
   if(url.pathname.endsWith('.js')&&!['tico-3d.js','tico-model.js','session-cache.js'].includes(name))return route.fulfill({body:'',contentType:'application/javascript'});
   if(name==='tico-model.js')requests.push(name);
   const local=path.join(dist,url.pathname);
   if(fs.existsSync(local)&&fs.statSync(local).isFile())return route.fulfill({path:local});
   return route.fulfill({status:404,body:''});
 });
 await page.addInitScript(()=>localStorage.setItem('tico-mascot-paused','1'));
 await page.goto('http://localhost/'+file);
 // Keep the real markup/layout; replace only auth-gate visibility for isolated component tests.
 if(file==='perfil.html')await page.evaluate(()=>document.querySelector('#painel').classList.remove('hidden'));
 const stage=page.locator('.tico-stage').first();
 await stage.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>!!window.createTicoModel);
 const target=stage.locator(webgl?'canvas':'img');
 await target.waitFor();
 if(!webgl)assert.ok(await target.evaluate(el=>el.complete&&el.naturalWidth>0));
 return {stage,errors,requests};
}
test('mascote contextual: rotas, modo estático, tamanhos e interação',async t=>{
 for(const webgl of [true,false]){
  const browser=await chromium.launch({channel:'chrome',args:[webgl?'--enable-unsafe-swiftshader':'--disable-webgl']});
  try{
   for(const [file,context] of contexts)await t.test(context+' WebGL '+webgl,async()=>{
    const page=await browser.newPage({viewport:{width:webgl?1440:390,height:940},reducedMotion:'reduce'});
    try{
     const {stage,errors,requests}=await fixture(page,file,webgl);
     assert.equal(await stage.getAttribute('data-context'),context);
     assert.ok(await stage.evaluate(el=>el.getBoundingClientRect().width>0));
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     assert.equal(await stage.locator('.tico-pause').count(),0);
     if(webgl){
      await stage.locator('canvas').waitFor();
      if(context==='login'){
       await page.locator('#password').focus();
       assert.equal(await stage.getAttribute('data-pose'),'privacy');
       await page.locator('#identifier').focus();
       assert.equal(await stage.getAttribute('data-pose'),'curious');
      }
      if(context==='profile'){
       await page.evaluate(()=>window.TicoMascot.companion(true));
       const trainer=page.locator('[data-context=trainer]');
       await trainer.scrollIntoViewIfNeeded();await trainer.locator('canvas').waitFor();
       assert.equal(await trainer.getAttribute('data-pose'),'trainer');
       assert.equal(requests.length,1,'um carregamento compartilhado da malha');
       await page.evaluate(()=>window.TicoMascot.companion(false));
       assert.equal(await trainer.isVisible(),false);
      }
      if(context==='ranking'){
       await page.evaluate(()=>{sessionStorage.setItem('piro_jwt','a.b.c');window.TicoMascot.observe('rank',9,'xp');window.TicoMascot.observe('rank',3,'xp')});
       assert.equal(await stage.getAttribute('data-pose'),'medal');
       assert.ok(await stage.locator('.tico-prop').isVisible());
      }
      if(context==='subscriptions'){
       await page.evaluate(()=>{sessionStorage.setItem('piro_jwt','a.b.c');window.TicoMascot.observe('subscriptions',[]);window.TicoMascot.observe('subscriptions',['confirmed'])});
       assert.equal(await stage.getAttribute('data-pose'),'clap');
      }
      await stage.locator('canvas').press('Enter');
      assert.ok(await stage.getAttribute('data-pose'));
     }
     if(process.env.TICO_MASCOT_PREVIEWS){
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.TICO_MASCOT_PREVIEWS,file.replaceAll('/','-')+'-'+(webgl?'3d':'static')+'.png')});
     }
     assert.deepEqual(errors,[]);
    }finally{await page.close();}
   });
  }finally{await browser.close();}
 }
});
test('ranking: mascote lateral sem ocupar o espaço do título',async t=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  for(const width of [1920,1440,768,390,320])await t.test(String(width),async()=>{
   const page=await browser.newPage({viewport:{width,height:940},reducedMotion:'reduce'});
   try{
    const {stage,errors}=await fixture(page,'index.html',true);
    const mascot=await stage.boundingBox(),title=await page.locator('.hero-title').boundingBox(),actions=await page.locator('.community-hero-actions').boundingBox();
    assert.ok(mascot&&title&&actions);
    if(width>760){assert.ok(mascot.x>=title.x+title.width);assert.ok(mascot.y<title.y+title.height);}
    else {assert.ok(mascot.y>=title.y+title.height);assert.ok(mascot.x>=actions.x+actions.width);}
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.TICO_MASCOT_PREVIEWS)await page.screenshot({path:path.join(process.env.TICO_MASCOT_PREVIEWS,'ranking-position-'+width+'.png')});
    assert.deepEqual(errors,[]);
   }finally{await page.close();}
  });
 }finally{await browser.close();}
});
test('páginas de erro mantêm navegação e mascote sem JavaScript',async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:800}});
  await page.route('**/*',route=>route.fulfill({path:path.join(dist,new URL(route.request().url()).pathname)}));
  await page.goto('http://localhost/404.html');
  assert.ok(await page.locator('.tico-stage img').isVisible());
  assert.ok(await page.getByRole('link',{name:'Voltar ao ranking'}).isVisible());
 }finally{await browser.close();}
});
