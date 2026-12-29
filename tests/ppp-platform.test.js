'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..','apps','website');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('PPP mantém seus cinco painéis e usa a identidade e módulos centrais',()=>{
 const html=read('ppp.html'),css=read('assets/css/pages/ppp-platform.css');
 assert.match(html,/ppp-platform\.css\?v=20261228-lote6/);
 assert.match(html,/id="ppp-reload"/);assert.match(html,/ppp-form-heading/);
 for(const view of ['overview','profile','discovery','matches','safety'])assert.match(html,new RegExp('data-view-panel="'+view+'"'));
 assert.match(html,/tico-inteligente\.js/);assert.match(html,/api-config\.js\?v=20261229-public-messages/);
 assert.match(css,/prefers-reduced-motion/);assert.match(css,/var\(--tico-accent\)/);
});
test('recarregamento não reutiliza respostas antigas depois de uma alteração de perfil',()=>{
 const controller=read('assets/js/pages/ppp.js'),state=read('assets/js/ppp/ppp-state.js');
 assert.match(state,/bootstrap: \(\{ force = false \} = \{\}\) => !force/);
 assert.match(controller,/state\.api\.bootstrap\(\{ force \}\)/);
 assert.match(controller,/sequence !== state\.reloadSequence \|\| token !== window\.TicoPPPState\.getSessionToken\(\)/);
 assert.match(controller,/loadPhotoImages\(state\.profiles, \{ force \}\)/);
});
test('sinalização de segurança reconhece consentimento confirmado e não presume verificação de idade',()=>{
 const nodes=Object.fromEntries(['ppp-safety-banner','ppp-safety-description','ppp-safety-state','ppp-safety-title'].map(id=>[id,{textContent:'',dataset:{}}]));
 const window={};vm.runInNewContext(read('assets/js/ppp/ppp-render.js'),{window,document:{getElementById:id=>nodes[id]}});
 const safety={ageIsSelfDeclared:true,ageBands:['13-17','18+'],adultFieldsRestricted:true,contactRequiresMutualConsent:true,universalProfile:true,profileScope:'global'};
 window.TicoPPPRender.renderSafetyState(safety);
 assert.equal(nodes['ppp-safety-banner'].dataset.state,'ready');
 assert.match(nodes['ppp-safety-description'].textContent,/não verificada/);
 window.TicoPPPRender.renderSafetyState(null);
 assert.equal(nodes['ppp-safety-banner'].dataset.state,'warning');
});
test('tela dedicada mantém fundo inerte e exclui controles ocultos do foco',()=>{
 const ui=read('assets/js/ppp/ppp-ui.js');
 assert.match(ui,/\.ppp-topbar'\)\?\.setAttribute\('inert'/);
 assert.match(ui,/\.ppp-topbar'\)\?\.removeAttribute\('inert'/);
 assert.match(ui,/!node\.closest\('\[hidden\]'\)/);
});
