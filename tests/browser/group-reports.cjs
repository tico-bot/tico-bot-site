'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=path.join(__dirname,'../../apps/website'),token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('relatórios, filtro de período, CSV e modelos em desktop/mobile',async t=>{
 const browser=await chromium.launch({channel:'chrome'});t.after(()=>browser.close());
 for(const width of [1440,390,320])await t.test(String(width),async t=>{
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',acceptDownloads:true});t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[],writes=[],periods=[];
  page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(token=>sessionStorage.setItem('piro_jwt',token),token);
  let applied=false,admin=true;
  const fixture=days=>({days,from:'2026-12-23',through:'2026-12-29',observed:12,counted:10,attempts:5,outcomes:{dispatched:3,blocked:1,error:0,unhandled:1},categories:{messages:5,commands:4,interactions:1,images:0},commandCategories:[{category:'games',label:'Jogos e desafios',attempts:2},{category:'tools',label:'Utilidades e perfil',attempts:2},{category:'other',label:'Não identificado',attempts:1}],commands:[{command:'/quiz',category:'games',attempts:2,dispatched:2,blocked:0,error:0,unhandled:0},{command:'/perfil',category:'tools',attempts:2,dispatched:1,blocked:1,error:0,unhandled:0},{command:'Não reconhecido',category:'other',attempts:1,dispatched:0,blocked:0,error:0,unhandled:1}],daily:[{day:'2026-12-22',counted:0,attempts:0,available:false},{day:'2026-12-23',counted:10,attempts:5,available:true}],hourly:Array.from({length:24},(_,hour)=>({hour,counted:hour===15?10:0,attempts:hour===15?5:0})),activeMembers:2,members:[{rank:1,name:'Pessoa Teste',total:7,categories:{messages:5,commands:2}},{rank:2,name:'Outra pessoa',total:3,categories:{commands:2,interactions:1}}],accumulated:{total:1000,members:2},catalogCounts:{totalNames:668},firstRecordedAt:new Date().toISOString(),retentionDays:32,partial:false,canConfigure:admin});
  const templates=()=>({canApply:admin,diagnostics:[{title:'Plano do grupo',status:'unknown',detail:'Consulte novamente.'},{title:'Slow Mode',status:'ok',detail:'Inativo'}],templates:[{requiresRemovalConsent:true,audience:'Grupos de uso geral',id:'equilibrado',title:'Proteção equilibrada',description:'Proteção contra rajadas.',fingerprint:'test-fingerprint',changes:applied?[]:[{field:'antiFloodLimite',label:'Limite de mensagens',from:5,to:12}]}]});
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),p=u.pathname;
   if(p.includes('/api/')){
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,PUT,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
    const send=json=>route.fulfill({json,headers:cors});
    if(p.endsWith('/group-panel/groups'))return send({groups:[{id:'123@g.us',name:'Grupo Teste',role:admin?'admin':'moderator',members:12,canConfigure:admin}]});
    if(p.endsWith('/overview'))return send({members:12,admins:2,role:admin?'admin':'moderator',plan:'full'});
    if(p.endsWith('/reports')){const days=Number(u.searchParams.get('days'));periods.push(days);return send(fixture(days));}
    if(p.endsWith('/reports/export'))return send({filename:'tico-relatorio-'+u.searchParams.get('days')+'-dias.csv',csv:'Dia;Interações\n2026-12-23;10'});
    if(p.endsWith('/reports/templates')){if(method==='POST'){writes.push(route.request().postDataJSON());applied=true;return send({ok:true});}return send(templates());}
    if(p.endsWith('/user/me'))return send({idWhatsApp:'5511000000001@s.whatsapp.net',username:'teste',displayName:'Pessoa Teste',nome:'Pessoa Teste'});
    if(p.includes('/notifications'))return send({notifications:[],unreadCount:0});
    return send({items:[],requests:[]});
   }
   if(u.hostname!=='localhost')return route.abort();try{await route.fulfill({path:path.join(site,decodeURIComponent(p))});}catch{return route.fulfill({status:404});}
  });
  await page.goto('http://localhost/grupos.html');await page.getByRole('button',{name:'Relatórios',exact:true}).click();
  await page.getByRole('heading',{name:'Comandos mais utilizados'}).waitFor();
  assert.equal(await page.getByText('1.000',{exact:true}).count(),1);
  assert.ok(await page.getByText('Sem registro',{exact:true}).count()>=1);
  await page.getByLabel('Período do relatório').selectOption('14');await page.getByRole('heading',{name:'Comandos mais utilizados'}).waitFor();assert.equal(periods.at(-1),14);
  const search=page.getByRole('searchbox',{name:'Pesquisar comando'});await search.fill('perfil');
  assert.equal(await page.locator('.report-command-row').count(),1);assert.match(await page.locator('.report-command-row').innerText(),/perfil/);
  await search.clear();await page.getByLabel('Categoria de comandos',{exact:true}).selectOption('games');assert.equal(await page.locator('.report-command-row').count(),1);assert.match(await page.locator('.report-command-row').innerText(),/quiz/);
  const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar CSV'}).click();const download=await downloadPromise;assert.equal(download.suggestedFilename(),'tico-relatorio-14-dias.csv');assert.match(fs.readFileSync(await download.path(),'utf8'),/Interações/);
  const apply=page.getByRole('button',{name:'Aplicar modelo',exact:true});assert.equal(await apply.isDisabled(),true);
  await page.getByText('Revisei as alterações e autorizo aplicar este modelo ao grupo.',{exact:true}).click();assert.equal(await apply.isDisabled(),true);
  await page.getByText('Não foi possível verificar',{exact:true}).waitFor();
  await page.getByLabel(/Autorizo o Anti-Flood/).check();
  assert.equal(await apply.isDisabled(),false);await apply.click();
  await page.getByText('Modelo aplicado ao grupo.',{exact:true}).waitFor();assert.deepEqual(writes,[{id:'equilibrado',fingerprint:'test-fingerprint',confirm:true,acceptRemoval:true}]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).map(x=>[x.className,x.getBoundingClientRect().right]))));
  admin=false;await page.reload();await page.getByRole('button',{name:'Relatórios',exact:true}).click();await page.getByText('Somente administradores de grupos com acesso completo podem aplicar um modelo.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Aplicar modelo'}).count(),0);assert.deepEqual(errors,[]);
 });
});
