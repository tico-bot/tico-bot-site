'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..','apps','website');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('TicoBox e perguntas anônimas compartilham tema e mantêm sessões separadas',()=>{
  const inbox=read('ticobox.html'),publicPage=read('perguntas.html');
  for(const html of [inbox,publicPage])assert.match(html,/ticobox-platform\.css\?v=20261228-lote5/);
  assert.match(inbox,/tico-inteligente\.js/);
  assert.doesNotMatch(publicPage,/tico-inteligente\.js|session-cache\.js|floating-nav\.js|auth-guard\.js/);
  assert.match(publicPage,/name="referrer" content="no-referrer"/);
  assert.match(inbox,/id="ticobox-inbox-search"/);assert.match(inbox,/role="tablist"/);
  assert.match(publicPage,/id="ticobox-public-retry"/);
});
test('cancelar exclusão não desabilita ações e atualização conserva rascunhos',()=>{
  const js=read('assets/js/pages/ticobox.js');
  const start=js.indexOf('async function handleQuestionAction');
  assert.ok(js.indexOf("action === 'delete' && !window.confirm",start)<js.indexOf('state.busyQuestions.add(id)',start));
  assert.match(js,/state\.drafts\.get\(question\.id\)/);
  assert.match(js,/state\.inboxRequests\.get\(view\) !== request/);
  assert.match(js,/\['active','archived'\]\.forEach/);
  assert.match(js,/questionsEnabled: data\.questionsEnabled/);
});
test('envio anônimo não usa token ou cookies e impede reenvio após sucesso',()=>{
  const js=read('assets/js/pages/ticobox-public.js');
  assert.doesNotMatch(js,/sessionStorage|localStorage|Authorization|Bearer/);
  assert.match(js,/credentials: 'omit'/);assert.match(js,/referrerPolicy: 'no-referrer'/);
  assert.match(js,/if \(sending \|\| sent \|\| form\.hidden\) return/);
  assert.match(js,/questionLimit = Number\.isSafeInteger/);
});
test('gerenciador de Stories reutiliza cache de imagem e não mantém Stories expirados',()=>{
  const js=read('assets/js/pages/ticobox-stories-manager.js');
  assert.match(js,/TicoInteligente\.loadStoryImage\(imagePath\)/);
  assert.doesNotMatch(js,/async function fetchStoryImage/);
  assert.match(js,/new Date\(story\.expiresAt\)\.getTime\(\) > now/);
  assert.match(js,/const form = event\.currentTarget/);assert.match(js,/form\.reset\(\)/);
  assert.match(js,/state\.storiesRequest !== request/);
});
