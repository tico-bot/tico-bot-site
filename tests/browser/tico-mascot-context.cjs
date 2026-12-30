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
       assert.equal(await stage.locator('.tico-prop').isVisible(),false,'o acessório deve estar dentro do canvas');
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
test('progresso: mascote integrado ao cartão de conquistas',async t=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  for(const width of [1920,1440,768,390,320])await t.test(String(width),async()=>{
   const page=await browser.newPage({viewport:{width,height:940},reducedMotion:'reduce'});
   try{
    const {stage,errors}=await fixture(page,'progresso.html',true);
    assert.equal(await stage.evaluate(el=>el.closest('aside')?.classList.contains('progress-mascot-card')),true);
    const mascot=await stage.boundingBox(),card=await page.locator('.progress-mascot-card').boundingBox(),desc=await page.locator('.progress-mascot-card>p').boundingBox();
    assert.ok(mascot&&card&&desc&&mascot.x>=card.x&&mascot.x+mascot.width<=card.x+card.width&&mascot.y+mascot.height<=desc.y);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.TICO_MASCOT_PREVIEWS)await page.screenshot({path:path.join(process.env.TICO_MASCOT_PREVIEWS,'progress-position-'+width+'.png')});
    assert.deepEqual(errors,[]);
   }finally{await page.close();}
  });
 }finally{await browser.close();}
});
test('perfil: mascote no cartão sem competir com identidade ou métricas',async t=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  for(const width of [1920,1440,768,390,320])await t.test(String(width),async()=>{
   const page=await browser.newPage({viewport:{width,height:940},reducedMotion:'reduce'});
   try{
    const {stage,errors}=await fixture(page,'perfil.html',true);
    await page.evaluate(()=>{document.querySelector('#perfil-nome').textContent='Pessoa de Teste';document.querySelector('#perfil-username').textContent='@perfilteste';document.querySelector('#avatar-iniciais').textContent='PT';});
    const mascot=await stage.boundingBox(),card=await page.locator('.profile-social-hero').boundingBox(),name=await page.locator('#perfil-nome').boundingBox(),metrics=await page.locator('.profile-social-metrics').boundingBox();
    assert.ok(mascot&&card&&name&&metrics&&mascot.x>=card.x&&mascot.x+mascot.width<=card.x+card.width);
    assert.ok(mascot.x>=name.x+name.width-1);
    assert.ok(mascot.y+mascot.height<=metrics.y+1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.TICO_MASCOT_PREVIEWS)await page.screenshot({path:path.join(process.env.TICO_MASCOT_PREVIEWS,'profile-position-'+width+'.png')});
    assert.deepEqual(errors,[]);
   }finally{await page.close();}
  });
 }finally{await browser.close();}
});
test('mascotes das demais apresentações ficam alinhados ao conteúdo',async t=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 const pages=[['planos.html','.tico-context-hero','.tico-context-copy h1','.com-free-pill'],['novidades.html','.tico-context-hero','.tico-context-copy h1','.tico-context-copy .com-actions'],['suporte.html','.tico-customer-mascot','.tico-customer-mascot h1','.tico-customer-mascot-actions>.com-btn'],['assinaturas.html','.tico-customer-mascot','.tico-customer-mascot h1','.tico-customer-mascot-actions>.com-btn'],['Jogos/cassino.html','.community-lobby>.lobby-heading','#community-games-title',null]];
 try{
  for(const [file,parent,titleSel,actionSel] of pages)for(const width of [1920,1440,768,390,320])await t.test(file+' '+width,async()=>{
   const page=await browser.newPage({viewport:{width,height:940},reducedMotion:'reduce'});
   try{
    const {stage,errors}=await fixture(page,file,true);
    const mascot=await stage.boundingBox(),container=await page.locator(parent).boundingBox(),title=await page.locator(titleSel).boundingBox();
    assert.ok(mascot&&container&&title);
    assert.ok(mascot.x>=container.x-1&&mascot.x+mascot.width<=container.x+container.width+1);
    assert.ok(mascot.y>=container.y-1&&mascot.y+mascot.height<=container.y+container.height+1);
    const overlaps=(a,b)=>a.x<b.x+b.width-1&&a.x+a.width>b.x+1&&a.y<b.y+b.height-1&&a.y+a.height>b.y+1;
    assert.ok(!overlaps(mascot,title),'personagem sobre o título');
    if(actionSel){const action=await page.locator(actionSel).boundingBox();assert.ok(action&&!overlaps(mascot,action),'personagem sobre a ação');}
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.TICO_MASCOT_PREVIEWS)await page.screenshot({path:path.join(process.env.TICO_MASCOT_PREVIEWS,'audit-'+file.replaceAll('/','-')+'-'+width+'.png')});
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


// Reproduz a pose de asas abertas e as demais reações reais de mascotes
// pequenos. Comparamos pixels do renderer, não apenas o posicionamento CSS.
test('acessórios compactos permanecem abaixo do rosto em todas as poses',async t=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:940},reducedMotion:'reduce'});
 await page.addInitScript(()=>{
   let create;
   Object.defineProperty(window,'createTicoModel',{configurable:true,get:()=>create,set:fn=>{
     window.rawTicoCreate=fn;
     create=(...args)=>{
       const draw=fn(...args);
       const wrapped=(yaw,pitch,lift,rig)=>{window.lastMascotRig=structuredClone(rig);return draw(yaw,pitch,lift,rig);};
       wrapped.ready=draw.ready;
       return wrapped;
     };
   }});
 });
 const {stage,errors}=await fixture(page,'planos.html',true);
 const result=await page.evaluate(async()=>{
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=640;
   const draw=window.rawTicoCreate(canvas,false,location.origin+'/assets/tico-props.svg');
   const gl=canvas.getContext('webgl'),size=canvas.width,ready=await draw.ready,states=[];
   function pixels(yaw,pitch,rig){
     draw(yaw,pitch,0,rig);
     const data=new Uint8Array(size*size*4);
     gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
     return data;
   }
   const names=['community','shield','trophy','medal','clipboard','repair','card','announce','search','trainer','clap'];
   for(const name of names){
     window.TicoMascot.react(name,true);
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const rig=structuredClone(window.lastMascotRig);
     const views=[];
     for(const [yaw,pitch] of [[0,-.065],[.75,-.12],[-.75,-.12],[1.35,.05],[-1.35,.05]]){
       const before=pixels(yaw,pitch,{...rig,props:[]}),after=pixels(yaw,pitch,rig);
       let count=0,top=0;
       for(let i=0;i<before.length;i+=4){
         let difference=0;
         for(let c=0;c<4;c++)difference+=Math.abs(before[i+c]-after[i+c]);
         if(difference>42){count++;top=Math.max(top,Math.floor((i/4)/size));}
       }
       views.push({yaw,pitch,count,top});
     }
     states.push({name,props:rig.props,views});
   }
   return {ready,states,error:gl.getError()};
 });
 assert.ok(result.ready&&result.error===0);
 for(const state of result.states){
   assert.equal(state.props.length,1,state.name);
   assert.ok(state.views[0].count>100,state.name+': '+JSON.stringify(state.views));
   assert.ok(state.views.every(v=>v.top<320),state.name+': objeto ocupa o rosto '+JSON.stringify(state.views));
 }
 assert.equal(await stage.locator('.tico-prop').isVisible(),false);
 assert.deepEqual(errors,[]);
});
