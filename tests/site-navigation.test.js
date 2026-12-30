'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const website=path.join(root,'apps/website');
const read=file=>fs.readFileSync(path.join(website,file),'utf8');
const nav=require('../dist/assets/js/core/checkout-navigation.js');

test('the registry points only to existing pages and works in project subpaths and games',()=>{
  for(const route of Object.values(nav.ROUTES)) {
    assert.ok(fs.existsSync(path.join(website,route.href)),route.href);
    assert.equal(nav.routeForPath('/tico-bot-site/'+route.href).key,route.key);
  }
  assert.equal(nav.relativeHref('/tico-bot-site/Jogos/minas.html','grupos'),'../grupos.html');
  assert.equal(nav.relativeHref('/tico-bot-site/perfil.html','jogos'),'Jogos/cassino.html');
  assert.equal(nav.relativeHref('/perfil.html','__proto__'),null);
  assert.equal(nav.routeForPath('/tico-bot-site/').key,'ranking');
  assert.equal(nav.menuRoutes.some(r=>r.key==='grupos'),true);
  for(const key of ['ticobox','studio','galeria','agenda','progresso','assinaturas','suporte','admin','apresentacao','comandos','planos','novidades','experimentar','status','juridico'])assert.ok(nav.menuRoutes.some(r=>r.key===key),key);
});
test('login returns only to allowlisted member pages; untrusted URL parameters never propagate',()=>{
  for(const route of Object.values(nav.ROUTES).filter(r=>['member','account'].includes(r.access)&&r.key!=='contratar')) {
    const url=nav.loginForPage('/tico-bot-site/'+route.href,'?token=SECRET&invite=SECRET&redirect=https://evil.example');
    assert.ok(!url.includes('SECRET'));assert.ok(!url.includes('evil.example'));
    assert.equal(nav.continuation(new URL(url,'https://example.test/').search),route.href);
  }
  assert.equal(nav.loginForPage('/tico-bot-site/Jogos/minas.html','?token=secret'),'../login.html?continuar=minas');
  assert.equal(nav.continuation('?continuar=admin'),'perfil.html');
  assert.equal(nav.continuation('?continuar=../admin.html'),'perfil.html');
  assert.equal(nav.continuation('?continuar=//evil.example'),'perfil.html');
  assert.equal(nav.loginForPage('/admin.html','?key=secret'),'login.html');
  assert.equal(nav.loginForPage('/contratar.html','?plano=community&periodo=3&token=secret'),'login.html?continuar=contratar&plano=community&periodo=3');
  assert.equal(nav.authLink('cadastro.html','?continuar=contratar&pedido=TK-12345678&token=secret'),'cadastro.html?continuar=contratar&pedido=TK-12345678');
  assert.equal(nav.authLink('recuperar.html','?continuar=grupos&telefone=secret'),'recuperar.html?continuar=grupos');
  assert.equal(nav.authLink('login.html','?continuar=admin'),'login.html');
});
test('menu access separates ordinary accounts, profile sessions and admin sessions',()=>{
  for(const route of nav.menuRoutes){
    const type=route.access;
    assert.equal(nav.navVisibility(route,{member:true,admin:false},true),type!=='admin');
    assert.equal(nav.navVisibility(route,{member:false,admin:true},false),type==='admin'||type==='public');
    assert.equal(nav.navVisibility(route,{member:true,admin:false},false),type==='member'||type==='public');
  }
  // A barra principal permanece navegável mesmo quando só há sessão admin.
  for(const route of nav.primaryRoutes){
    assert.equal(nav.navVisibility(route,{member:false,admin:true},false),true,route.key);
    assert.equal(nav.navVisibility(route,{member:false,admin:false},false),false,route.key);
  }
  assert.equal(nav.navVisibility(nav.ROUTES.admin,{member:true,admin:false},true),false);
  assert.equal(nav.navVisibility(nav.ROUTES.grupos,{member:true,admin:false},false),false);
});
test('all member navigation pages load the same registry before guard and nav, anonymous questions remain isolated',()=>{
  const files=[...fs.readdirSync(website).filter(f=>f.endsWith('.html')),...fs.readdirSync(path.join(website,'Jogos')).filter(f=>f.endsWith('.html')).map(f=>'Jogos/'+f)];
  assert.equal(files.length,fs.existsSync(path.join(website,'criaturas.html'))?45:44);
  for(const file of files){
    const html=read(file);
    if(html.includes('floating-nav.js')){
      assert.ok(html.indexOf('checkout-navigation.js')>=0,file);
      assert.ok(html.indexOf('checkout-navigation.js')<html.indexOf('floating-nav.js'),file);
    }
    if(html.includes('auth-guard.js'))assert.ok(html.indexOf('checkout-navigation.js')<html.indexOf('auth-guard.js')&&html.includes('checkout-navigation.js'),file);
  }
  const questions=read('perguntas.html');
  assert.doesNotMatch(questions,/auth-guard\.js|floating-nav\.js|checkout-navigation\.js/);
  assert.match(questions,/meta name="referrer" content="no-referrer"/);
  for(const file of ['contratar.html','assinaturas.html','suporte.html']){
    const html=read(file);assert.match(html,/<nav class="tico-floating-nav" hidden/);assert.match(html,/floating-nav\.js/);
  }
  const js=read('assets/js/core/floating-nav.js');
  assert.match(js,/navigation\.navVisibility/);
  assert.match(js,/aria-expanded/);
  assert.match(js,/event\.key==='Escape'/);
  assert.doesNotMatch(js,/innerHTML\s*=/);
});
test('compiled commercial and customer headers use consistent routes from the shared registry',()=>{
  const readDist=f=>fs.readFileSync(path.join(root,'dist',f),'utf8');
  for(const file of ['tico.html','funcionalidades.html','comandos.html','planos.html','login.html','cadastro.html']){
    const html=readDist(file),section=html.match(/<nav class="com-nav-links"[^>]*>[\s\S]*?<\/nav>/)[0];
    for(const key of ['apresentacao','funcionalidades','comandos','planos'])assert.ok(section.includes('href="'+nav.ROUTES[key].href+'"'),file);
  }
  for(const file of ['contratar.html','assinaturas.html','suporte.html']){
    const section=readDist(file).match(/<nav class="com-nav-links"[^>]*>[\s\S]*?<\/nav>/)[0];
    for(const key of ['planos','assinaturas','grupos','suporte'])assert.ok(section.includes('href="'+nav.ROUTES[key].href+'"'),file);
  }
});

test('public commercial pages recognize authenticated sessions without making visitors log in',()=>{
  for(const file of ['tico.html','funcionalidades.html','comandos.html','planos.html']){
    const html=read(file);
    assert.match(html,/data-session-entry/);
    assert.match(html,/<nav class="tico-floating-nav" hidden/);
    assert.doesNotMatch(html,/class="com-rank-link"/);
    assert.doesNotMatch(html,/auth-guard\.js|auth-pending\.js/);
    assert.ok(html.indexOf('checkout-navigation.js')<html.indexOf('floating-nav.js'));
    assert.ok(html.indexOf('api-config.js')<html.indexOf('floating-nav.js'));
  }
  const js=read('assets/js/core/floating-nav.js');
  assert.match(js,/syncCommercialEntry\(state\)/);
  assert.match(js,/member\?'Minha conta'/);
  assert.match(js,/Verificar conta/);
  assert.match(js,/window\.TICO_USER_PROFILE_PROMISE=userPromise/);
  assert.match(js,/if \(!token\) return \{ valid: false, verified: true/);
  assert.match(read('assets/js/core/notifications.js'),/\.com-nav:has\(\[data-session-entry\]\)/);
});
test('Ranking is retained in the member floating bar and omitted from the top commercial header',()=>{
  assert.ok(nav.primaryRoutes.some(route=>route.key==='ranking'&&route.href==='index.html'));
  for(const file of ['tico.html','funcionalidades.html','comandos.html','planos.html','login.html','cadastro.html','recuperar.html','contratar.html','assinaturas.html','suporte.html']){
    const html=fs.readFileSync(path.join(root,'dist',file),'utf8');
    const header=html.match(/<nav class="com-nav-links"[^>]*>[\s\S]*?<\/nav>/)[0];
    assert.doesNotMatch(header,/href="index\.html"|com-rank-link/,file);
  }
});

test('todas as referências de ícones do HTML apontam para símbolos existentes',()=>{
  const sprite=read('assets/icons/tico.svg');
  const symbols=new Set([...sprite.matchAll(/<symbol id="([^"]+)"/g)].map(match=>match[1]));
  for(const file of fs.readdirSync(website,{recursive:true}).filter(name=>name.endsWith('.html'))){
    for(const [,icon] of read(file).matchAll(/tico[.]svg#([a-z0-9-]+)/g)){
      assert.ok(symbols.has(icon),file+' #'+icon);
    }
  }
});
