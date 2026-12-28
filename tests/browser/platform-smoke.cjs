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
const fixture = () => {
  const query = new URLSearchParams(location.search), mode = query.get('smoke');
  if (mode) window.name='tico-smoke:'+mode;
  const loginFlow=window.name==='tico-smoke:adminLogin';
  const authenticated=!['tico-smoke:guest','tico-smoke:adminOnly','tico-smoke:adminLogin'].includes(window.name);
  const adminAuthenticated=['tico-smoke:member','tico-smoke:adminOnly'].includes(window.name);
  const token='e30.'+btoa(JSON.stringify({sub:'5511999999999@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600}))+'.fixture';
  if(!loginFlow){
    if(authenticated)sessionStorage.setItem('piro_jwt',token);else sessionStorage.removeItem('piro_jwt');
    if(adminAuthenticated)sessionStorage.setItem('piro_admin_token','fixture-admin');else sessionStorage.removeItem('piro_admin_token');
  }
  const mockProfile={id:'000000000000000000000001',idWhatsApp:'5511999999999@s.whatsapp.net',name:'Pessoa teste',nome:'Pessoa teste',displayName:'Pessoa teste',username:'teste',avatar:null,level:1,xp:25,gold:100,stats:{},social:{},bio:''};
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
    const readPost=method==='POST'&&['/admin/billing/overview','/admin/billing/payments','/admin/billing/subscriptions'].some(s=>url.pathname.endsWith(s));
    if(method==='POST'&&/^\/api\/user\/profile\/[^/]+\/view$/.test(url.pathname))return new Response('{"ok":true}',{status:200,headers:{'Content-Type':'application/json'}});
    if(method!=='GET'&&!readPost){window.__smokeWrites.push(url.pathname);return new Response('{"error":"Operação bloqueada no teste"}',{status:403,headers:{'Content-Type':'application/json'}});}
    let data={}, status=200;const p=url.pathname;
    if(!p.includes('/api/'))return new Response('{}',{status:503});
    if(p.endsWith('/admin/verify')){const granted=adminAuthenticated||(loginFlow&&!!sessionStorage.getItem('piro_admin_token'));status=granted?200:403;data={ok:granted,expiresAt:Date.now()+3600000};}
    else if(p.endsWith('/user/me')){status=authenticated||(loginFlow&&!!sessionStorage.getItem('piro_jwt'))?200:401;data=mockProfile;}
    else if(p.endsWith('/user/grupos')||p.endsWith('/api/grupos'))data={grupos:groups};
    else if(p.endsWith('/admin/usuarios'))data={usuarios:[]};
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
    else if(p.includes('/user/ranking'))data={ranking:[],total:0,totalUsuarios:0};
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
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+fixture.toString()+')()'});
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result?.value;
  const failures=[];let count=0;
  const publicPages=new Set(['403.html','404.html','500.html','503.html','tico.html','funcionalidades.html','comandos.html','planos.html','perguntas.html','login.html','cadastro.html','recuperar.html','admin.html','usuario.html']);
  const protectedPages=new Set(['index.html','perfil.html','buscar.html','ppp.html','grupos.html','ticobox.html','Jogos/cassino.html','Jogos/corrida.html','Jogos/minas.html','Jogos/slots.html','Jogos/cara-ou-coroa.html','assinaturas.html','contratar.html','suporte.html','cassino.html','corrida.html']);
  for(const width of [1440,390,320]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    for(const page of pages){
      if(process.env.TICO_SMOKE_ADMIN_ONLY && page!=='admin.html')continue;
      if(process.env.TICO_SMOKE_ACCOUNT_HEADER && page!=='index.html')continue;
      if(process.env.TICO_SMOKE_ERRORS_ONLY && !['403.html','404.html','500.html','503.html'].includes(page))continue;
      const modes=process.env.TICO_SMOKE_ACCOUNT_HEADER?['member','adminOnly']:process.env.TICO_SMOKE_ADMIN_ONLY?['adminOnly']:width===390?['member','memberOnly','guest']:['member'];
      if(!process.env.TICO_SMOKE_ADMIN_ONLY && page==='admin.html')modes.push('adminOnly');
      for(const mode of modes){
        exceptions.length=0;
        const qs=new URLSearchParams({smoke:mode});
        if(['perguntas.html','usuario.html'].includes(page))qs.set('u','teste');
        await call('Page.navigate',{url:origin+'/'+page+'?'+qs});
        let info;
        for(let tries=0;tries<14;tries++){await sleep(130);info=await evaluate(`(()=>({ready:document.readyState,href:location.pathname,scroll:document.documentElement.scrollWidth,width:innerWidth,heading:document.querySelector('h1,h2')?.textContent?.trim(),authPending:document.documentElement.classList.contains('auth-pending'),writes:window.__smokeWrites||[],nav:!!document.querySelector('.tico-floating-nav:not([hidden])'),admin:!!document.querySelector('#painel:not(.hidden)'),visible:!!document.body&&getComputedStyle(document.body).visibility!=='hidden',overflow:[...document.querySelectorAll('main *,body > section *')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().right>innerWidth+2).slice(0,6).map(e=>[e.className,e.getBoundingClientRect().right])}))()`);if(info?.ready==='complete'&&!info.authPending){await sleep(100);break;}}
        count++;
        const reasons=[];
        if(!info?.visible||info.authPending)reasons.push('conteúdo não liberado');
        if(info?.scroll>width)reasons.push('rolagem horizontal '+info.scroll);
        if(exceptions.length)reasons.push(...exceptions.slice(0,2));
        if(info?.writes?.length)reasons.push('requisição de alteração bloqueada: '+info.writes.join(','));
        if(mode==='guest'&&protectedPages.has(page)&&!info?.href.endsWith('/login.html'))reasons.push('rota protegida não redirecionou');
        if(mode==='guest'&&publicPages.has(page)&&info?.href!=='/'+page)reasons.push('rota pública redirecionou');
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
