'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const site=path.join(__dirname,'../../dist'),token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('Meu progresso, títulos e temporadas integrados em desktop/celular',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});t.after(()=>context.close());
   const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.addInitScript(token=>sessionStorage.setItem('piro_jwt',token),token);
   const title={id:'tagarela',name:'Tagarela',emoji:'💬'};
   let checked=false,equipped=null,joined=false,groupSeason=null,groupJoined=false;
   const data=()=>({achievements:[{...title,title:'Tagarela',category:'atividade',description:'Registre 500 interações.',target:500,progress:500,unlocked:true,earnedAt:null},{id:'criador',name:'Explorador',title:'Explorador',emoji:'🐉',category:'criaturas',description:'Capture uma criatura.',target:1,progress:0,unlocked:false}],unlocked:1,total:2,streak:{current:checked?2:1,best:2,totalClaims:checked?2:1,checkedToday:checked},title:equipped});
   const id='aaaaaaaaaaaaaaaaaaaaaaaa',season={id,code:'abc12345',name:'Comunidade ativa',groupName:'Grupo Teste',status:'active',startAt:new Date().toISOString(),endAt:new Date(Date.now()+7*86400000).toISOString(),canJoin:true};
   const board=(s,j)=>({season:s,rank:[{rank:1,name:'Pessoa Teste',points:5,days:2}],highlights:[{rank:1,name:'Pessoa Teste',points:5,days:2}],mine:{joined:j,points:j?5:0,days:j?2:0,rank:j?1:null},history:[],hasActiveSeason:!!s,plan:'full',canConfigure:true});
   await page.route('**/*',async route=>{
     const u=new URL(route.request().url()),method=route.request().method(),p=u.pathname;
     if(p.includes('/api/')){
       const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,PUT,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
       if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});const send=json=>route.fulfill({json,headers:cors});
       if(p.endsWith('/progress'))return send(data());
       if(p.endsWith('/progress/check-in')){checked=true;writes.push({p});return send({...data(),claimed:true});}
       if(p.endsWith('/progress/title')){const body=route.request().postDataJSON();writes.push({p,body});equipped=body.id?title:null;return send({title:equipped});}
       if(p.endsWith('/progress/seasons'))return send({mine:joined?[{...season,points:5,days:2,weekly:5}]:[],available:true,items:[{...season,joined}]});
       if(p.endsWith('/progress/seasons/'+id))return send(board(season,joined));
       if(p.endsWith('/progress/seasons/'+id+'/join')){writes.push({p,method});joined=method==='POST';return send({joined});}
       if(p.endsWith('/group-panel/groups'))return send({groups:[{id:'123@g.us',name:'Grupo Teste',role:'admin',members:12,canConfigure:true}]});
       if(p.endsWith('/overview'))return send({members:12,admins:2,role:'admin',plan:'full'});
       if(p.endsWith('/season')){
         if(method==='POST'){const body=route.request().postDataJSON();writes.push({p,body});groupSeason={...season,name:body.name,code:'def12345'};return send({season:groupSeason});}
         return send(board(groupSeason,groupJoined));
       }
       if(p.endsWith('/season/def12345/join')){groupJoined=method==='POST';writes.push({p,method});return send({joined:groupJoined});}
       if(p.endsWith('/season/def12345')&&method==='DELETE'){groupSeason={...groupSeason,status:'cancelled'};return send({season:groupSeason});}
       if(p.endsWith('/user/me'))return send({idWhatsApp:'5511000000001@s.whatsapp.net',username:'teste',displayName:'Pessoa Teste',nome:'Pessoa Teste',cosmeticTitle:equipped});
       if(p.includes('/notifications'))return send({notifications:[],unreadCount:0});
       return send({items:[],requests:[]});
     }
     if(u.hostname!=='localhost')return route.abort();try{await route.fulfill({path:path.join(site,decodeURIComponent(p))});}catch{await route.fulfill({status:404});}
   });
   await page.goto('http://localhost/progresso.html');
   await page.getByRole('heading',{name:'Tagarela',exact:true}).waitFor();
   await page.getByRole('button',{name:'Registrar presença'}).click();await page.getByRole('button',{name:'Presença registrada'}).waitFor();assert.ok(writes.some(w=>w.p.endsWith('/check-in')));
   await page.getByRole('button',{name:'Equipar título'}).click();await page.getByRole('button',{name:'Equipado',exact:true}).waitFor();assert.equal(await page.locator('#progress-title').textContent(),'💬 Tagarela');
   await page.locator('#progress-filter').selectOption('locked');await page.getByRole('heading',{name:'Explorador',exact:true}).waitFor();assert.equal(await page.getByRole('heading',{name:'Tagarela',exact:true}).count(),0);
   await page.locator('#progress-filter').selectOption('');
   await page.getByRole('button',{name:'Participar',exact:true}).click();await page.getByRole('button',{name:'Retirar participação'}).waitFor();
   await page.locator('#progress-mine').getByRole('button',{name:'Consultar classificação'}).click();await page.locator('#progress-season-detail').getByText('Pessoa Teste',{exact:true}).first().waitFor();
   await page.getByRole('button',{name:'Fechar classificação'}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow pessoal');
   await page.screenshot({path:path.join(os.tmpdir(),'tico-progress-'+width+'.png'),fullPage:true});
   await page.getByRole('button',{name:'Retirar título'}).click();await page.getByText('Nenhum título equipado',{exact:true}).waitFor();
   await page.goto('http://localhost/grupos.html');await page.getByRole('button',{name:'Temporadas',exact:true}).click();await page.getByRole('button',{name:'Nova temporada'}).click();
   await page.getByLabel('Nome da temporada',{exact:true}).fill('Campeonato de atividade');
   await page.getByText('Confirmo a competição voluntária neste grupo, sem recompensas em Prata ou XP.',{exact:true}).click();
   await page.getByRole('button',{name:'Iniciar temporada'}).click();await page.getByRole('heading',{name:'Campeonato de atividade',exact:true}).waitFor();
   await page.getByRole('button',{name:'Participar',exact:true}).click();await page.getByRole('button',{name:'Retirar participação'}).waitFor();
   assert.ok(writes.some(w=>w.p.endsWith('/season')&&w.body.consent===true));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow grupo');
   await page.screenshot({path:path.join(os.tmpdir(),'tico-season-'+width+'.png'),fullPage:true});
   await page.getByRole('button',{name:'Cancelar temporada'}).click();await page.getByText('Cancelada',{exact:true}).first().waitFor();assert.deepEqual(errors,[]);
 });
});
