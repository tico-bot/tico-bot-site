'use strict';
// Teste de integração local: nenhuma requisição protegida chega a serviços reais.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const dist = path.resolve(__dirname, '../../dist');
const pages = fs.readdirSync(dist,{recursive:true}).filter(f=>f.endsWith('.html')).map(f=>f.split(path.sep).join('/')).sort();
const candidates = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const chromePath = candidates.find(f=>fs.existsSync(f));
assert.ok(chromePath,'Defina CHROME_PATH para executar a verificação de navegador.');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(),'tico-platform-smoke-'));
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const server = http.createServer((req,res)=>{
  try {
    const url = new URL(req.url,'http://127.0.0.1');
    const target=path.resolve(dist,'.'+decodeURIComponent(url.pathname));
    if(!target.startsWith(dist+path.sep)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':'no-store'});
    fs.createReadStream(target).pipe(res);
  }catch{res.writeHead(404);res.end();}
});
let chrome,ws;
const publishedLegalManifest=require('../../apps/api/src/config/tico-legal').manifest();
const fixture = (publishedLegalManifest) => {
  const query = new URLSearchParams(location.search), mode = query.get('smoke');
  const privacyFixture = query.has('privacyFixture');
  const acceptanceFixture = query.get('acceptanceFixture');
  const contractFixture = query.has('contractFixture');
  if (mode) window.name='tico-smoke:'+mode;
  const loginFlow=window.name==='tico-smoke:adminLogin';
  const authenticated=!['tico-smoke:guest','tico-smoke:adminOnly','tico-smoke:adminLogin'].includes(window.name);
  const adminAuthenticated=['tico-smoke:member','tico-smoke:adminOnly'].includes(window.name);
  const token='e30.'+btoa(JSON.stringify({sub:'5511999999999@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600}))+'.fixture';
  if(!loginFlow){
    if(authenticated)sessionStorage.setItem('piro_jwt',token);else sessionStorage.removeItem('piro_jwt');
    if(adminAuthenticated)sessionStorage.setItem('piro_admin_token','fixture-admin');else sessionStorage.removeItem('piro_admin_token');
  }
  const mockProfile={telefone:'5511999999999',mostrarTelefonePublico:true,id:'000000000000000000000001',idWhatsApp:'5511999999999@s.whatsapp.net',name:'Pessoa teste',nome:'Pessoa teste',displayName:'Pessoa teste',username:'teste',avatar:null,level:1,xp:25,gold:100,stats:{},social:{},bio:''};
  const groups=[{jid:'120363000000000001@g.us',idGrupo:'120363000000000001@g.us',id:'120363000000000001@g.us',name:'Grupo fictício',nome:'Grupo fictício',role:'admin',members:12,membros:12,xpTotal:100,gold:1000,canConfigure:true,config:{xpAtivo:true}}];
  const original=window.fetch.bind(window);window.__smokeWrites=[];window.__smokeRequests=[];
  window.fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(url.origin===location.origin&&!url.pathname.includes('/api/'))return original(input,init);
    const method=(init?.method||input?.method||'GET').toUpperCase();
    window.__smokeRequests.push({path:url.pathname,method});
    if(loginFlow && method==='POST' && ['/admin/login','/auth/login'].some(s=>url.pathname.endsWith(s))){
      const loginResult=url.pathname.endsWith('/admin/login')?{token:'fixture-admin',expiresIn:3600}:{jwt:token,adminToken:'fixture-admin'};
      return new Response(JSON.stringify(loginResult),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(privacyFixture && method==='POST' && url.pathname.endsWith('/support')){
      const payload=JSON.parse(init.body);window.__privacyPayload=payload;
      return new Response(JSON.stringify({ticket:{ticketId:'VIP-00000001'},repeated:false}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(acceptanceFixture && method==='POST' && url.pathname.endsWith('/auth/cadastrar')){
      window.__legalSignupPayload=JSON.parse(init.body);
      return new Response('{"ok":true}',{status:200,headers:{'Content-Type':'application/json'}});
    }
    const readPost=method==='POST'&&['/admin/billing/overview','/admin/billing/payments','/admin/billing/subscriptions'].some(s=>url.pathname.endsWith(s));
    if(method==='POST'&&/^\/api\/user\/profile\/[^/]+\/view$/.test(url.pathname))return new Response('{"ok":true}',{status:200,headers:{'Content-Type':'application/json'}});
    if(method!=='GET'&&!readPost){window.__smokeWrites.push(url.pathname);return new Response('{"error":"Operação bloqueada no teste"}',{status:403,headers:{'Content-Type':'application/json'}});}
    let data={}, status=200;const p=url.pathname;
    if(!p.includes('/api/'))return new Response('{}',{status:503});
    if(p.endsWith('/admin/verify')){const granted=adminAuthenticated||(loginFlow&&!!sessionStorage.getItem('piro_admin_token'));status=granted?200:403;data={ok:granted,expiresAt:Date.now()+3600000};}
    else if(p.endsWith('/user/me')){status=authenticated||(loginFlow&&!!sessionStorage.getItem('piro_jwt'))?200:401;data=mockProfile;}
    else if(contractFixture && p.endsWith('/checkout/orders/TK-ABCDEFGH/contract'))data={scope:'order-contract',order:{requestId:'TK-ABCDEFGH',planLabel:'Tico teste',kind:'new',months:1,amountCents:499,statusLabel:'Aguardando pagamento',createdAt:'2026-12-28T00:00:00Z'},receipt:{version:'test-1',documentSetHash:'a'.repeat(64),acceptedAt:'2026-12-28T00:00:00Z',acceptedDocuments:['terms'],acknowledgedDocuments:['privacy']},documents:[{id:'terms',href:'termos.html'},{id:'privacy',href:'privacidade.html'}]};
    else if(contractFixture && p.endsWith('/checkout/orders/TK-ABCDEFGH'))data={order:{requestId:'TK-ABCDEFGH',plan:'basic',planLabel:'Tico teste',kind:'new',months:1,amountCents:499,status:'awaiting_payment',statusLabel:'Aguardando pagamento',pixKey:'fixture-only',canReportPaid:true,canCancel:true}};
    else if(acceptanceFixture && p.endsWith('/legal/documents'))data=publishedLegalManifest;
    else if(p.endsWith('/user/grupos')||p.endsWith('/api/grupos'))data={grupos:groups};
    else if(p.endsWith('/admin/usuarios'))data={usuarios:[]};
    else if(privacyFixture && p.endsWith('/user/privacy/summary'))data={scope:'account-summary',identity:{username:'teste'}};
    else if(privacyFixture && p.endsWith('/support/groups'))data=[];
    else if(privacyFixture && p.endsWith('/support/VIP-00000001'))data={ticketId:'VIP-00000001',subject:'Eliminação ou anonimização',message:'Solicitação registrada.',category:'privacidade',priority:'normal',status:'open',createdAt:new Date().toISOString(),history:[]};
    else if(privacyFixture && p.endsWith('/support'))data={total:0,limit:12,rows:[],counts:[]};
    else if(p.includes('/group-panel/groups')) {
      if(p.endsWith('/groups'))data={groups};
      else if(p.endsWith('/overview'))data={members:12,role:'admin',plan:'full',stats:{}};
      else if(p.endsWith('/config'))data={plan:'full',filters:[],config:{prefixo:'/',antiPalavrasProibidas:[]}};
      else if(p.endsWith('/automation'))data={config:{},triggers:[],scheduled:{available:true,items:[]}};
      else if(p.endsWith('/members'))data={members:[],total:0};
      else if(p.endsWith('/audit'))data={incidentes:[],paginas:1};
      else data={week:{},rows:[]};
    }
    else if(p.includes('/games/wallet/'))data={gold:1000,partida:null};
    else if(p.includes('/ticobox/public/'))data={profile:mockProfile,settings:{questionsEnabled:true},enabled:true};
    else if(p.includes('/user/ranking'))data=query.has('phoneFixture')?{ranking:[{nome:'Pessoa teste',telefone:'5511999999999',telefoneOculto:false,xp:100,level:1,mensagens:20},{nome:'Conta protegida',telefone:'5511888888888',telefoneOculto:true,xp:50,level:1,mensagens:10}],total:2,totalUsuarios:2}:{ranking:[],total:0,totalUsuarios:0};
    else if(p.includes('/notifications')||p.includes('/notificacoes'))data={notifications:[],notificacoes:[],unread:0};
    else if(p.includes('/user/profile')||p.includes('/social/profile'))data={profile:mockProfile};
    else if(p.includes('/user/search'))data={users:[],results:[]};
    else {status=503;data={error:'Serviço de teste indisponível.'};}
    return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
  };
};
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  chrome=spawn(chromePath,['--headless=new','--disable-gpu','--disable-background-networking','--disable-extensions','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  let port;
  for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0];break}catch{}await sleep(100);}
  assert.ok(port,'Chromium iniciou');
  const target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map(), exceptions=[];
  ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(msg.error):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown'){exceptions.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);}};
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
  await call('Network.setBlockedURLs',{urls:['https://*','http://localhost:3000/*','http://localhost:3101/*','http://127.0.0.1:3000/*','http://127.0.0.1:3101/*']});
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+fixture.toString()+')('+JSON.stringify(publishedLegalManifest)+')'});
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result?.value;
  const failures=[];let count=0;
  const legalPages=['juridico.html','termos.html','privacidade.html','politica-assinaturas.html','diretrizes.html','cookies.html','seguranca.html'];
  const publicPages=new Set([...legalPages,...pages.filter(p=>p.startsWith('legal/versions/')),'403.html','404.html','500.html','503.html','tico.html','funcionalidades.html','comandos.html','planos.html','novidades.html','experimentar.html','status.html','perguntas.html','login.html','cadastro.html','recuperar.html','admin.html','usuario.html']);
  const protectedPages=new Set(['index.html','perfil.html','buscar.html','ppp.html','grupos.html','ticobox.html','criaturas.html','studio.html','galeria.html','agenda.html','progresso.html','Jogos/cassino.html','Jogos/corrida.html','Jogos/minas.html','Jogos/slots.html','Jogos/cara-ou-coroa.html','assinaturas.html','contratar.html','suporte.html','cassino.html','corrida.html']);
  const fieldPages=new Set(['admin.html','buscar.html','perfil.html','ticobox.html','index.html','comandos.html','Jogos/cara-ou-coroa.html','Jogos/minas.html']);
  for(const width of [1440,390,320]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    for(const page of pages){
      if(process.env.TICO_SMOKE_WORLD_ONLY&&!['criaturas.html','studio.html','perfil.html'].includes(page))continue;
      if(process.env.TICO_SMOKE_NEWS_ONLY && page!=='novidades.html')continue;
      if(process.env.TICO_SMOKE_FIELDS_ONLY&&!fieldPages.has(page))continue;
      if(process.env.TICO_SMOKE_ADMIN_ONLY && page!=='admin.html')continue;
      if(process.env.TICO_SMOKE_ACCOUNT_HEADER && page!=='index.html')continue;
      if(process.env.TICO_SMOKE_ERRORS_ONLY && !['403.html','404.html','500.html','503.html'].includes(page))continue;
      if(process.env.TICO_SMOKE_PHONE_ONLY && !['index.html','perfil.html'].includes(page))continue;
      if(process.env.TICO_SMOKE_ACCEPTANCE_ONLY && page!=='cadastro.html')continue;
      if(process.env.TICO_SMOKE_CONTRACT_ONLY && page!=='contratar.html')continue;
      if(process.env.TICO_SMOKE_LEGAL_ONLY && !legalPages.includes(page))continue;
      if(process.env.TICO_SMOKE_PRIVACY_ONLY && !['perfil.html','suporte.html','ppp.html'].includes(page))continue;
      const modes=process.env.TICO_SMOKE_FIELDS_ONLY?['member']:process.env.TICO_SMOKE_CONTRACT_ONLY?['member']:process.env.TICO_SMOKE_ACCEPTANCE_ONLY?['guest']:process.env.TICO_SMOKE_LEGAL_ONLY?['member','guest']:(process.env.TICO_SMOKE_PHONE_ONLY||process.env.TICO_SMOKE_PRIVACY_ONLY)?['member']:process.env.TICO_SMOKE_ACCOUNT_HEADER?['member','adminOnly']:process.env.TICO_SMOKE_ADMIN_ONLY?['adminOnly']:width===390?['member','memberOnly','guest']:['member'];
      if(!process.env.TICO_SMOKE_ADMIN_ONLY&&!process.env.TICO_SMOKE_FIELDS_ONLY && page==='admin.html')modes.push('adminOnly');
      for(const mode of modes){
        exceptions.length=0;
        const qs=new URLSearchParams({smoke:mode});
        if(process.env.TICO_SMOKE_ACCEPTANCE_ONLY)qs.set('acceptanceFixture','active');
        if(process.env.TICO_SMOKE_CONTRACT_ONLY){qs.set('contractFixture','1');qs.set('pedido','TK-ABCDEFGH');}
        if(process.env.TICO_SMOKE_PHONE_ONLY)qs.set('phoneFixture','1');
        if(process.env.TICO_SMOKE_PRIVACY_ONLY){qs.set('privacyFixture','1');if(page==='suporte.html')qs.set('privacidade','deletion');}
        if(['perguntas.html','usuario.html'].includes(page))qs.set('u','teste');
        await call('Page.navigate',{url:origin+'/'+page+'?'+qs});
        let info;
        const expectedRedirect=mode==='guest'&&protectedPages.has(page)?'/login.html':mode!=='guest'&&['login.html','cadastro.html'].includes(page)?'/perfil.html':null;
        for(let tries=0;tries<35;tries++){await sleep(130);info=await evaluate(`(()=>({ready:document.readyState,href:location.pathname,scroll:document.documentElement.scrollWidth,width:innerWidth,heading:document.querySelector('h1,h2')?.textContent?.trim(),authPending:document.documentElement.classList.contains('auth-pending'),writes:window.__smokeWrites||[],nav:!!document.querySelector('.tico-floating-nav:not([hidden])'),admin:!!document.querySelector('#painel:not(.hidden)'),visible:!!document.body&&getComputedStyle(document.body).visibility!=='hidden',overflow:[...document.querySelectorAll('main *,body > section *')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().right>innerWidth+2).slice(0,6).map(e=>[e.className,e.getBoundingClientRect().right])}))()`).catch(error=>{
          // A troca de documento durante o redirecionamento invalida só esta leitura.
          if(tries<34&&error.code===-32000&&/Inspected target navigated or closed|Cannot find context/.test(error.message))return null;
          throw error;
        });if(info?.ready==='complete'&&!info.authPending&&(!expectedRedirect||info.href===expectedRedirect)){await sleep(100);break;}}
        count++;
        const reasons=[];
        if(!info?.visible||info.authPending)reasons.push('conteúdo não liberado');
        if(info?.scroll>width)reasons.push('rolagem horizontal '+info.scroll);
        if(exceptions.length)reasons.push(...exceptions.slice(0,2));
        if(info?.writes?.length)reasons.push('requisição de alteração bloqueada: '+info.writes.join(','));
        if(mode==='guest'&&protectedPages.has(page)&&!info?.href.endsWith('/login.html'))reasons.push('rota protegida não redirecionou');
        if(mode==='guest'&&publicPages.has(page)&&info?.href!=='/'+page)reasons.push('rota pública redirecionou');
        if(page==='novidades.html'){
          const result=await evaluate(`(()=>{const filter=document.querySelector('[data-news-filter="Correções"]'),all=document.querySelector('[data-news-filter="all"]');const total=document.querySelectorAll('[data-news-category]').length;filter.focus();filter.click();const current=[...document.querySelectorAll('[data-news-category]:not([hidden])')];const valid=current.length>0&&current.every(c=>c.dataset.newsCategory==='Correções')&&filter.getAttribute('aria-pressed')==='true'&&document.activeElement===filter;all.click();return {valid,total,restored:document.querySelectorAll('[data-news-category]:not([hidden])').length,live:document.querySelector('.tico-news-count').textContent};})()`);
          if(!result?.valid||!result.total||result.restored!==result.total||!result.live.startsWith(String(result.total)))reasons.push('filtro de novidades: '+JSON.stringify(result));
        }

        if(page==='admin.html'&&!['member','adminOnly'].includes(mode)&&info?.admin)reasons.push('painel administrativo aberto sem sessão');
        if(mode==='adminOnly'&&page==='admin.html'){
          const expected=['ranking','perfil','buscar','ppp','jogos','Mais'];
          let bar;
          for(let attempt=0;attempt<20;attempt++){
            bar=await evaluate(`(()=>{const n=document.querySelector('.tico-floating-nav');return {visible:!!n&&!n.hidden,items:[...n.querySelectorAll(':scope > .tico-floating-nav__item:not([hidden])')].map(e=>e.dataset.navRoute||e.textContent.trim()),within:[...n.querySelectorAll(':scope > .tico-floating-nav__item:not([hidden])')].every(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth;}),accountLinks:[...n.querySelectorAll('[data-nav-section=account] a:not([hidden])')].length,memberToken:!!sessionStorage.getItem('piro_jwt'),adminVisible:!n.querySelector('[data-nav-route=admin]')?.hidden,panel:!document.getElementById('painel')?.classList.contains('hidden')}})()`);
            if(bar?.visible)break;await sleep(100);
          }
          if(!bar?.visible||JSON.stringify(bar.items)!==JSON.stringify(expected)||!bar.within||!bar.panel||!bar.adminVisible||bar.accountLinks||bar.memberToken)reasons.push('barra admin incompleta: '+JSON.stringify(bar));
        }
        if(page==='index.html'&&['member','memberOnly','adminOnly'].includes(mode)){
          let header;
          for(let attempt=0;attempt<25;attempt++){
            header=await evaluate(`(()=>{const a=document.querySelector('#tico-notification-account'),n=document.querySelector('#toggle-notifications'),g=document.querySelector('#cassino-card');return {account:!!a&&a.getBoundingClientRect().width>0,notifications:!!n&&n.getBoundingClientRect().width>0,games:!!g&&!g.hidden,name:a?.querySelector('strong')?.textContent,href:a?.getAttribute('href'),memberToken:!!sessionStorage.getItem('piro_jwt')}})()`);
            if(header?.account&&header?.notifications&&header?.games)break;await sleep(100);
          }
          if(!header?.account||!header.notifications||!header.games|| (mode==='adminOnly'?header.memberToken||!header.href?.includes('login.html'):!header.memberToken||header.name!=='Pessoa teste'))reasons.push('cabeçalho incompleto: '+JSON.stringify(header));
        }
        if(mode!=='guest'){
          const expected=page==='cassino.html'?'/Jogos/cassino.html':page==='corrida.html'?'/Jogos/corrida.html':['login.html','cadastro.html'].includes(page)?'/perfil.html':'/'+page;
          if(info?.href!==expected)reasons.push('rota autenticada inesperada: '+info?.href);
        }
        if(process.env.TICO_SMOKE_FIELDS_ONLY){
          const expectedShells={'admin.html':5,'buscar.html':3,'perfil.html':1,'ticobox.html':1,'Jogos/cara-ou-coroa.html':1,'Jogos/minas.html':1,'index.html':0,'comandos.html':0};
          if(page==='admin.html'){
            await evaluate("(()=>{const b=document.getElementById('btn-abrir-sidebar');if(b&&getComputedStyle(b).display!=='none'&&b.getAttribute('aria-expanded')!=='true')b.click();return true;})()");
            await sleep(120);
            const filtered=await evaluate("(()=>{const x=document.getElementById('admin-menu-search');x.focus();x.value='grupos';x.dispatchEvent(new Event('input',{bubbles:true}));const shown=[...document.querySelectorAll('.sidebar-nav .nav-item:not([hidden])')].map(e=>e.dataset.aba);const active=document.activeElement===x;return {shown,active};})()");
            if(!filtered.active||filtered.shown.join(',')!=='grupos')reasons.push('busca do menu nao filtrou: '+JSON.stringify(filtered));
            if(process.env.TICO_SMOKE_FIELDS_SCREENSHOT&&width===1440){const shot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(process.env.TICO_SMOKE_FIELDS_SCREENSHOT,Buffer.from(shot.data,'base64'));}
            await evaluate("(()=>{const x=document.getElementById('admin-menu-search');x.value='';x.dispatchEvent(new Event('input',{bubbles:true}));x.blur();return true;})()");
          }
          const state=await evaluate("("+async function(){
            const errors=[];let shells=0,focusChecks=0;
            for(const shell of document.querySelectorAll('.tico-input-shell')){
              shells++;
              const control=shell.querySelector('input:not([type=hidden]), textarea');
              if(!control){errors.push('shell sem controle: '+shell.className);continue;}
              const checkInner=()=>{
                const style=getComputedStyle(control);
                if(style.backgroundColor!=='rgba(0, 0, 0, 0)'||['borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth'].some(k=>style[k]!=='0px')||style.boxShadow!=='none'||style.outlineStyle!=='none')errors.push('superficie dupla: '+control.id+' '+JSON.stringify([style.backgroundColor,style.borderTopWidth,style.boxShadow,style.outlineStyle]));
              };
              checkInner();
              // Dados fictícios podem deixar abas/diálogos fechados. Revele os
              // ancestrais locais para inspecionar o controle real, sem disparar APIs.
              const restore=[];
              for(let node=shell;node&&node!==document.body;node=node.parentElement){
                const style=getComputedStyle(node);
                if(node.hidden||style.display==='none'||style.visibility==='hidden'){
                  restore.push([node,node.getAttribute('style'),node.hidden]);
                  node.hidden=false;
                  if(style.display==='none')node.style.setProperty('display','block','important');
                  if(style.visibility==='hidden')node.style.setProperty('visibility','visible','important');
                }
              }
              const disabled=control.disabled;
              if(disabled)control.disabled=false;
              control.focus({preventScroll:true});
              if(document.activeElement===control){
                focusChecks++;await new Promise(resolve=>setTimeout(resolve,250));checkInner();
                const outer=getComputedStyle(shell);
                if(outer.outlineStyle!=='solid'||parseFloat(outer.outlineWidth)<2||parseFloat(outer.outlineWidth)>4||outer.boxShadow!=='none')errors.push('foco externo ausente ou duplicado: '+control.id+' '+JSON.stringify([outer.outlineStyle,outer.outlineWidth,outer.boxShadow]));
              }else errors.push('controle nao recebeu foco: '+control.id);
              control.blur();
              control.disabled=disabled;
              for(const [node,style,hidden] of restore.reverse()){if(style===null)node.removeAttribute('style');else node.setAttribute('style',style);node.hidden=hidden;}
            }
            const solo=document.querySelector('#search-global,#command-search,#usuarios-busca-input');
            if(solo){const style=getComputedStyle(solo);if(style.borderTopWidth==='0px'||style.backgroundColor==='rgba(0, 0, 0, 0)')errors.push('campo simples perdeu superficie: '+solo.id);}
            return {shells,focusChecks,errors};
          }.toString()+")()");
          if(state.shells!==expectedShells[page]||state.focusChecks!==state.shells||state.errors.length)reasons.push('campos compostos: '+JSON.stringify(state));
        }
        if(process.env.TICO_SMOKE_CONTRACT_ONLY && page==='contratar.html'){
          let ready;for(let attempt=0;attempt<25;attempt++){ready=await evaluate("!document.getElementById('checkout-order').hidden");if(ready)break;await sleep(100);}
          if(!ready)reasons.push('pedido simulado nao carregado');
          else{
            await evaluate("HTMLAnchorElement.prototype.click=function(){window.__contractDownload=this.download;};document.getElementById('download-order-contract').click();true");
            let state;for(let i=0;i<20;i++){state=await evaluate("({download:window.__contractDownload,links:[...document.querySelectorAll('#order-contract-links a')].map(a=>a.getAttribute('href')),status:document.getElementById('order-contract-status').textContent})");if(state.download)break;await sleep(100);}
            if(state?.download!=='tico-pedido-TK-ABCDEFGH.txt'||state.links?.length!==2||!state.links.every(l=>l.startsWith('legal/versions/test-1/')))reasons.push('documentos do pedido: '+JSON.stringify(state));
          }
        }
        if(process.env.TICO_SMOKE_ACCEPTANCE_ONLY && page==='cadastro.html'){
          const setup=await evaluate("(()=>{const values={idWhatsApp:'5511000000000',displayName:'Pessoa teste',codigo:'123456',email:'test@example.invalid',username:'teste_legal',password:'test-password-123',passwordConfirm:'test-password-123'};for(const [id,value] of Object.entries(values))document.getElementById(id).value=value;const b=document.getElementById('registration-legal-consent');if(!b)return false;const inputs=[...b.querySelectorAll('input[type=checkbox]')];if(inputs.length!==2||inputs.some(i=>i.checked))return false;if(b.dataset.legalState!=='active'||!b.dataset.legalHash)return false;return true;})()");
          if(!setup)reasons.push('caixas de aceite ausentes ou previamente marcadas');
          else{
            await evaluate("document.getElementById('btnCadastrar').click();true");await sleep(150);
            if(await evaluate("!!window.__legalSignupPayload"))reasons.push('cadastro enviado sem aceite');
            await evaluate("document.querySelector('[data-legal-check=terms]').click();document.getElementById('btnCadastrar').click();true");await sleep(150);
            if(await evaluate("!!window.__legalSignupPayload"))reasons.push('cadastro enviado sem ciencia das politicas');
            await evaluate("document.querySelector('[data-legal-check=notice]').click();document.getElementById('btnCadastrar').click();true");
            let payload;for(let i=0;i<10;i++){payload=await evaluate('window.__legalSignupPayload');if(payload)break;await sleep(100);}
            if(!payload)reasons.push('cadastro nao enviado apos aceite: '+await evaluate("document.getElementById('cadastroMsg').textContent"));
            else if(payload.legalAcceptance?.version!==publishedLegalManifest.version||payload.legalAcceptance.documentSetHash!==publishedLegalManifest.documentSetHash||payload.legalAcceptance.termsAccepted!==true||payload.legalAcceptance.privacyAcknowledged!==true)reasons.push('payload ativo incorreto');
          }
        }
        if(process.env.TICO_SMOKE_PHONE_ONLY && page==='perfil.html'){
          let phone;for(let attempt=0;attempt<20;attempt++){phone=await evaluate("document.getElementById('account-phone-value')?.textContent");if(phone==='+55 (11) 99999-9999')break;await sleep(100);}
          if(phone!=='+55 (11) 99999-9999')reasons.push('telefone do perfil: '+phone);
        }
        if(process.env.TICO_SMOKE_PHONE_ONLY && page==='index.html'){
          for(let attempt=0;attempt<20;attempt++){if(await evaluate("!!document.querySelector('[data-user-position=\"1\"]')"))break;await sleep(100);}
          const shown=await evaluate("document.querySelector('[data-user-position=\"1\"]')?.click();document.getElementById('modal-telefone')?.textContent");
          const hidden=await evaluate("document.getElementById('modal-close-btn')?.click();document.querySelector('[data-user-position=\"2\"]')?.click();document.getElementById('modal-telefone')?.textContent");
          if(shown!=='+55 (11) 99999-9999'||!String(hidden).includes('ocultado'))reasons.push('telefone do ranking: '+JSON.stringify({shown,hidden}));
        }
        if(process.env.TICO_SMOKE_PRIVACY_ONLY && page==='suporte.html'){
          let form;for(let attempt=0;attempt<20;attempt++){form=await evaluate("(()=>{const f=document.querySelector('.support-editor form');return f&&{category:f.elements.category.value,privacy:f.elements.privacyRequest.value,groupDisabled:f.elements.relatedGroup.disabled,subjectDisabled:f.elements.subject.disabled}})()");if(form)break;await sleep(100);}
          if(!form||form.category!=='privacidade'||form.privacy!=='deletion'||!form.groupDisabled||!form.subjectDisabled)reasons.push('formulário LGPD: '+JSON.stringify(form));
          else{await evaluate("document.querySelector('.support-editor form button[type=submit]').click();true");let payload;for(let attempt=0;attempt<20;attempt++){payload=await evaluate('window.__privacyPayload');if(payload)break;await sleep(100);}if(!payload||payload.category!=='privacidade'||payload.privacyRequest!=='deletion'||'relatedGroup' in payload||'subject' in payload)reasons.push('payload LGPD: '+JSON.stringify(payload));}
        }
        if(process.env.TICO_SMOKE_PRIVACY_ONLY && page==='perfil.html'){
          const configured=await evaluate("!!document.querySelector('a[href=\"suporte.html?privacidade=deletion\"]')&&!!document.querySelector('#privacy-download-summary')");if(!configured)reasons.push('atalhos LGPD ausentes');
          await evaluate("HTMLAnchorElement.prototype.click=function(){window.__privacyDownloaded=this.download;};document.getElementById('privacy-download-summary').click();true");
          let saved;for(let attempt=0;attempt<20;attempt++){saved=await evaluate('window.__privacyDownloaded');if(saved)break;await sleep(100);}if(saved!=='tico-resumo-da-conta.json')reasons.push('resumo não baixado');
        }
        if(legalPages.includes(page)){
          let state;for(let attempt=0;attempt<20;attempt++){
            state=await evaluate("(()=>({draft:document.querySelector('meta[name=tico-legal-status]')?.content==='active'&&!document.querySelector('.legal-draft'),entry:document.querySelector('[data-session-entry]')?.textContent?.trim(),nav:!document.querySelector('.tico-floating-nav')?.hidden,section:!!document.querySelector('.legal-article'),cards:document.querySelectorAll('.legal-document-card').length,missing:[...document.querySelectorAll('.legal-sidebar a[href^=\"#\"]')].filter(a=>!document.querySelector(a.getAttribute('href'))).length}))()");
            if(mode==='guest'||state?.nav)break;await sleep(100);
          }
          if(!state?.draft||state.missing||(page==='juridico.html'?state.cards!==6:!state.section)||(mode==='guest'?state.nav:!state.nav))reasons.push('central juridica: '+JSON.stringify(state));
          if(page!=='juridico.html'){const anchor=await evaluate("(()=>{const a=document.querySelector('.legal-sidebar a[href^=\"#\"]');a.click();return location.hash===a.getAttribute('href')})()");if(!anchor)reasons.push('indice da minuta nao navegou');}
        }
        if(page==='perguntas.html'&&info?.nav)reasons.push('navegação autenticada na página anônima');
        if(reasons.length){failures.push({page,width,mode,reasons,info});console.log('FAIL',JSON.stringify(failures.at(-1)));}else console.log('OK',width,mode,page,'=>',info.href);
      }
    }
  }
  if(process.env.TICO_SMOKE_ACCOUNT_HEADER){
    await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await evaluate("sessionStorage.removeItem('piro_jwt');sessionStorage.removeItem('piro_admin_token');true");
    await call('Page.navigate',{url:origin+'/admin.html?smoke=adminLogin'});
    for(let i=0;i<25;i++){if(await evaluate("!!document.getElementById('btn-login')&&document.readyState==='complete'"))break;await sleep(100);}
    await evaluate("document.getElementById('admin-email').value='test@example.invalid';document.getElementById('admin-key').value='fixture-password';document.getElementById('btn-login').click();true");
    let state;
    for(let i=0;i<35;i++){state=await evaluate("({member:!!sessionStorage.getItem('piro_jwt'),admin:!!sessionStorage.getItem('piro_admin_token'),panel:!document.getElementById('painel')?.classList.contains('hidden'),requests:window.__smokeRequests||[]})");if(state?.member&&state.admin&&state.panel)break;await sleep(100);}
    count++;
    if(!state?.member||!state.admin||!state.panel||state.requests.filter(r=>r.path.endsWith('/auth/login')).length!==1){failures.push({mode:'adminLogin',state});console.log('FAIL',JSON.stringify(failures.at(-1)));}else console.log('OK adminLogin: sessão comum e administrativa independentes');
  }
  console.log('RESULT',JSON.stringify({count,failures:failures.length}));
  if(failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{try{ws?.close()}catch{};chrome?.kill();server.close();setTimeout(()=>{try{fs.rmSync(profile,{recursive:true,force:true})}catch{}},500);});
