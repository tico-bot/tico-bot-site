'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const site=path.join(__dirname,'../../apps/website'),token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('mural de grupo, configuração, sugestões e revisão em três larguras',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(9000);
  const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.addInitScript(token=>sessionStorage.setItem('piro_jwt',token),token);
  const dates={createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+86400000).toISOString()};
  let config={highlights:true,threshold:3,suggestions:true},moderator=false;
  let high=[{...dates,code:'abcdef123456',kind:'highlight',status:'published',text:'Uma boa mensagem autorizada',owner:'Pessoa Teste',mine:false,visible:true,hidden:false,votes:4,reports:0}];
  let suggestions=[{...dates,code:'123456abcdef',kind:'suggestion',status:'open',text:'Uma noite de jogos',owner:'Pessoa Teste',mine:false,visible:true,hidden:false,votes:2,myVote:false,reports:0}];
  const response=()=>({config,ephemeral:false,canConfigure:!moderator,highlights:high,suggestions});
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),p=u.pathname;
   if(p.includes('/api/')){
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,PUT,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
    const send=json=>route.fulfill({json,headers:cors});
    if(p.endsWith('/group-panel/groups'))return send({groups:[{id:'123@g.us',name:'Grupo Teste',role:moderator?'moderator':'admin',members:12,canConfigure:!moderator}]});
    if(p.endsWith('/overview'))return send({members:12,admins:2,role:moderator?'moderator':'admin',plan:'full'});
    if(p.endsWith('/board'))return send(response());
    if(p.endsWith('/board/config')){const body=route.request().postDataJSON();writes.push({p,body});config={...config,...body};return send({config});}
    if(p.endsWith('/board/suggestions')){const body=route.request().postDataJSON();writes.push({p,body});suggestions.push({...dates,code:'333333333333',kind:'suggestion',status:'open',text:body.text,owner:'Eu',mine:true,visible:true,hidden:false,votes:0,reports:0});return send({ok:true});}
    if(p.endsWith('/action')){
     const body=route.request().postDataJSON(),code=p.split('/').at(-2),item=[...high,...suggestions].find(x=>x.code===code);writes.push({p,body});
     if(body.action==='vote'){item.myVote=body.active;item.votes+=body.active?1:-1;}
     if(body.action==='report'){item.visible=false;item.hidden=true;item.reports=1;item.reportReasons=[body.reason];}
     if(body.action==='restore'){item.visible=true;item.hidden=false;item.reports=0;item.reportReasons=[];}
     if(body.action==='withdraw'||body.action==='remove'){high=high.filter(x=>x!==item);suggestions=suggestions.filter(x=>x!==item);}
     if(body.action==='accept'){item.status='accepted';item.decision=body.reason;}
     return send({ok:true});
    }
    if(p.endsWith('/user/me'))return send({idWhatsApp:'5511000000001@s.whatsapp.net',username:'teste',displayName:'Pessoa Teste',nome:'Pessoa Teste'});
    if(p.includes('/notifications'))return send({notifications:[],unreadCount:0});
    return send({items:[],requests:[]});
   }
   if(u.hostname!=='localhost')return route.abort();try{await route.fulfill({path:path.join(site,decodeURIComponent(p))});}catch{return route.fulfill({status:404});}
  });
  await page.goto('http://localhost/grupos.html');await page.getByRole('button',{name:'Mural',exact:true}).click();
  await page.getByRole('heading',{name:'Configuração do mural'}).waitFor();
  await page.getByLabel('Reações necessárias para publicar').fill('5');await page.getByRole('button',{name:'Salvar configuração'}).click();await page.getByText('Configuração do mural atualizada.',{exact:true}).waitFor();
  assert.equal(writes[0].body.threshold,5);
  await page.getByRole('button',{name:'Nova sugestão'}).click();await page.getByLabel('Sua ideia').fill('Criar um clube de leitura');
  await page.getByText('Autorizo que esta sugestão seja exibida aos membros deste grupo.',{exact:true}).click();
  await page.getByRole('button',{name:'Publicar sugestão'}).click();await page.getByText('Criar um clube de leitura',{exact:true}).waitFor();assert.equal(writes.at(-1).body.consent,true);
  const search=page.getByRole('searchbox',{name:'Pesquisar destaques e sugestões'});await search.fill('noite de jogos');
  await page.getByRole('button',{name:'Apoiar ideia'}).click();await page.getByRole('button',{name:'Retirar voto'}).waitFor();assert.equal(writes.at(-1).body.active,true);
  await page.getByRole('button',{name:'Aceitar',exact:true}).click();await page.getByLabel('Motivo da decisão').fill('Vamos organizar no sábado');
  await page.getByRole('button',{name:'Confirmar decisão'}).click();await page.getByText('Aceita',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Denunciar',exact:true}).first().click();await page.getByLabel('Motivo da denúncia').selectOption('privacy');await page.getByRole('button',{name:'Enviar denúncia'}).click();
  await page.getByRole('button',{name:'Restaurar após revisão'}).waitFor();await page.getByRole('button',{name:'Restaurar após revisão'}).click();await page.getByText('Revisão concluída.',{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow');
  moderator=true;await page.reload();await page.getByRole('button',{name:'Mural',exact:true}).click();
  await page.getByText('Somente administradores podem alterar as configurações.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Salvar configuração'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Remover item'}).count(),0);
  assert.deepEqual(errors,[]);
 });
});
