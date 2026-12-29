'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const site=path.join(__dirname,'../../dist'),token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('Agenda pessoal e Agenda do grupo em desktop e celular',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});t.after(()=>context.close());
   const page=await context.newPage();page.setDefaultTimeout(10000);const writes=[],errors=[];let personal=[],events=[],polls=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());await page.addInitScript(token=>sessionStorage.setItem('piro_jwt',token),token);
   await page.route('**/*',async route=>{
     const u=new URL(route.request().url()),method=route.request().method(),p=u.pathname;
     if(p.includes('/api/')){
       const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
       if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});const send=json=>route.fulfill({json,headers:cors});
       if(p.endsWith('/agenda/reminders')){
         if(method==='POST'){const data=route.request().postDataJSON();writes.push({p,data});personal=[{id:'aaaaaaaaaaaaaaaaaaaaaaaa',code:'aaaaaaaa',text:data.text,when:new Date(Date.now()+3600000).toISOString(),status:'pending',recurrence:data.frequency,remaining:data.count}];return send({item:personal[0]});}
         return send({items:personal,limit:10,timeZone:'America/Sao_Paulo'});
       }
       if(p.includes('/agenda/reminders/')&&method==='DELETE'){writes.push({p,method});personal=[];return send({ok:true});}
       if(p.endsWith('/group-panel/groups'))return send({groups:[{id:'123@g.us',name:'Comunidade Teste',role:'admin',members:12,canConfigure:true}]});
       if(p.endsWith('/overview'))return send({members:12,admins:2,role:'admin',plan:'full'});
       if(p.endsWith('/agenda'))return send({events,polls,plan:'full',canConfigure:true,timeZone:'America/Sao_Paulo'});
       if(p.endsWith('/agenda/events')&&method==='POST'){const data=route.request().postDataJSON();writes.push({p,data});events=[{id:'id1',code:'abc12345',title:data.title,description:data.description,capacity:data.capacity,yes:0,no:0,waiting:0,recurrence:data.frequency,remaining:data.count,notifyMinutes:data.notifyMinutes,startsAt:new Date(Date.now()+3600000).toISOString(),status:'active',occurrence:1,revision:0,mine:null}];return send({item:events[0]});}
       if(p.endsWith('/rsvp')){const data=route.request().postDataJSON();writes.push({p,data});events[0].mine='yes';events[0].yes=1;events[0].notify=data.notify;return send({item:events[0]});}
       if(p.endsWith('/agenda/polls')&&method==='POST'){const data=route.request().postDataJSON();writes.push({p,data});polls=[{code:'def12345',question:data.question,options:data.options,counts:[0,0],participants:0,status:'open',closeAt:new Date(Date.now()+86400000).toISOString()}];return send({item:polls[0]});}
       if(p.endsWith('/close')){writes.push({p,method});polls[0].status='closed';return send({ok:true});}
       if(p.endsWith('/user/me'))return send({idWhatsApp:'5511000000001@s.whatsapp.net',username:'teste',displayName:'Pessoa Teste',nome:'Pessoa Teste'});
       if(p.includes('/notifications'))return send({notifications:[],unreadCount:0});
       return send({items:[],requests:[]});
     }
     if(u.hostname!=='localhost')return route.abort();try{await route.fulfill({path:path.join(site,decodeURIComponent(p))});}catch{await route.fulfill({status:404});}
   });
   await page.goto('http://localhost/agenda.html');
   await page.getByText('Nenhum lembrete nesta seleção.',{exact:true}).waitFor();
   await page.locator('#agenda-text').fill('Estudar inglês');
   await page.locator('#agenda-repeat').selectOption('weekly');
   await page.locator('#agenda-count').fill('3');
   await page.locator('#agenda-consent').check();
   await page.getByRole('button',{name:'Agendar lembrete'}).click();
   await page.getByRole('heading',{name:'Estudar inglês'}).waitFor();
   assert.ok(writes.some(x=>x.p.endsWith('/reminders')&&x.data.consent===true&&x.data.frequency==='weekly'&&x.data.count===3));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow pessoal');
   await page.screenshot({path:path.join(os.tmpdir(),'tico-agenda-personal-'+width+'.png'),fullPage:true});
   await page.getByRole('button',{name:'Cancelar lembrete'}).click();await page.getByText('Nenhum lembrete nesta seleção.',{exact:true}).waitFor();
   await page.goto('http://localhost/grupos.html');
   await page.getByRole('button',{name:'Agenda',exact:true}).click();
   await page.getByRole('button',{name:'Novo evento'}).click();
   await page.getByLabel('Título',{exact:true}).fill('Encontro de jogos');
   await page.getByLabel('Capacidade',{exact:true}).fill('10');
   await page.getByRole('button',{name:'Criar evento',exact:true}).click();
   await page.getByRole('heading',{name:'Encontro de jogos'}).waitFor();
   await page.getByText('Receber lembrete privado 30 min antes.',{exact:true}).click();
   await page.getByRole('button',{name:'Confirmar presença'}).click();
   await page.getByText('1/10 confirmados',{exact:true}).waitFor();
   assert.ok(writes.some(x=>x.p.endsWith('/rsvp')&&x.data.notify===true&&x.data.occurrence===1));
   await page.getByRole('button',{name:'Nova enquete'}).click();
   await page.getByLabel('Pergunta',{exact:true}).fill('Melhor horário?');
   await page.getByLabel('Opções (até 12)',{exact:true}).fill('Manhã\nNoite');
   await page.getByText('Confirmo a publicação da enquete no grupo selecionado.',{exact:true}).click();
   await page.getByRole('button',{name:'Publicar enquete'}).click();await page.getByRole('heading',{name:'Melhor horário?'}).waitFor();
   assert.ok(writes.some(x=>x.p.endsWith('/agenda/polls')&&x.data.options.length===2&&x.data.consent));
   await page.getByRole('button',{name:'Encerrar contagem'}).click();await page.getByText('Contagem encerrada',{exact:true}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow grupo');
   await page.screenshot({path:path.join(os.tmpdir(),'tico-agenda-group-'+width+'.png'),fullPage:true});
   assert.deepEqual(errors,[]);
 });
});
