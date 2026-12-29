'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..','apps','website');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('perfis compartilham design e preservam módulos centrais, atalhos e edição',()=>{
  const own=read('perfil.html'),pub=read('usuario.html'),css=read('assets/css/pages/profile-platform.css');
  for(const html of [own,pub]){
    assert.match(html,html===own?/profile-platform\.css\?v=20261229-profile-cache/:/profile-platform\.css\?v=20261228-lote4/);
    for(const module of ['session-cache','profile-avatar','tico-inteligente','floating-nav'])assert.ok(html.includes(module+'.js'));
  }
  for(const href of ['#progress-title','#secao-grupos','grupos.html','assinaturas.html'])assert.ok(own.includes('href="'+href+'"'));
  assert.match(own,/id="profile-retry"/);assert.match(pub,/id="social-retry"/);
  assert.match(css,/prefers-reduced-motion/);assert.match(css,/var\(--tico-accent\)/);
});
test('perfil público não reapresenta conteúdo ampliado em cache antes da autorização',()=>{
  const js=read('assets/js/pages/social-profile.js');
  assert.match(js,/!preview\.profilePrivate && !preview\.locked/);
  assert.match(js,/renderProfile\(\{ \.\.\.preview, bio: '', stats: null \}\)/);
  assert.match(js,/requestToken !== token\(\)/);
  assert.match(js,/if \(force\) \{[\s\S]*?remove\('social-profile'/);
  assert.match(js,/const hasStats = !restricted/);
  assert.match(js,/ArrowLeft.*ArrowRight/);
});
test('Stories e Notas não são consultados quando visitante, bloqueado ou perfil restrito',async()=>{
  let session='current',requests=0;
  const node={classList:{remove(){}},removeAttribute(){},setAttribute(){},hidden:false,textContent:''};
  const ctx={window:{TicoInteligente:{getJSON(){requests++;return Promise.resolve({})}}},document:{getElementById(){return node}},sessionStorage:{getItem(){return session}}};
  vm.runInNewContext(read('assets/js/pages/social-profile-updates.js'),ctx);
  const loader=ctx.window.TicoSocialProfileUpdates;
  await loader.load({locked:true});await loader.load({blockStatus:'blocked_by_you'});session=null;await loader.load({locked:false});
  assert.equal(requests,0);assert.equal(node.hidden,true);
});
test('área pessoal limpa bio anterior e anuncia progresso e falhas de sincronização',()=>{
  const js=read('assets/js/pages/profile.js');
  assert.match(js,/\$\('perfil-bio'\)\.textContent = u\.bio \|\| ''/);
  assert.match(js,/aria-valuenow', String\(pct\)/);
  assert.match(js,/sessionStorage\.getItem\('piro_jwt'\) !== jwtSalvo/);
  assert.match(js,/profile-refresh-status/);
});

test('falha de perfil não exibe detalhes técnicos recebidos do servidor',()=>{
  const js=read('assets/js/pages/profile.js'), html=read('perfil.html');
  assert.ok(js.includes("$('erro-msg').textContent = 'Não foi possível carregar seu perfil.';"));
  assert.ok(!js.includes("$('erro-msg').textContent = err.message"));
  assert.ok(html.includes('Tente novamente em instantes.'));
  assert.match(html,/id="profile-retry"/);
});
