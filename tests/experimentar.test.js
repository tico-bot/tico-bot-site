'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDemo}=require('../apps/website/assets/js/pages/experimentar-cenarios');
const {normalizeCommandCatalog}=require('../apps/website/assets/js/pages/command-catalog');
const catalog=normalizeCommandCatalog(require('../apps/website/assets/data/command-catalog.json'));
const nav=require('../apps/website/assets/js/core/checkout-navigation');
test('demonstração pública no menu Mais e build',()=>{
  assert.equal(nav.routeForPath('/experimentar.html').access,'public');
  assert.ok(nav.menuRoutes.some(x=>x.key==='experimentar'));
  assert.match(require('node:fs').readFileSync('tools/build-site.cjs','utf8'),/ROUTES\.experimentar\.href/);
});
test('catálogo controla sugestões, aliases, comandos fora da demonstração e exemplos',()=>{
  const d=createDemo(catalog);
  assert.equal(d.examples.length,10);
  for(const {item,value} of d.examples)assert.ok(item.examples.includes(value)&&!d.reply(value).catalog,value);
  assert.equal(d.reply('/F').media,'sticker');
  assert.equal(d.complete('/SA1')[0].value,'/sa15');
  assert.equal(d.complete('/').length,5);
  assert.ok(d.reply('/ping').text.includes(catalog.commands.find(x=>x.command==='ping').description));
  assert.match(d.reply('/naoexiste').text,/Não reconheci/);
  assert.equal(createDemo({commands:[]}).examples.length,0);
});
test('quiz, menções, proteção e reinício ficam isolados',()=>{
  const d=createDemo(catalog);
  assert.equal(d.event('Simular link'),null);
  d.reply('/antilink on');assert.equal(d.event('Simular link').author,'Caio');
  d.reply('/afk lendo');assert.match(d.event('Simular menção').text,/lendo/);
  d.reply('/afk voltar');assert.equal(d.event('Simular menção'),null);
  assert.equal(d.reply('/quiz').choices.length,4);assert.match(d.reply('Marte').title,/ACERTOU/);
  d.reply('/quiz');assert.match(d.reply('A').text,/Marte/);
  assert.equal(createDemo(catalog).event('Simular link'),null);
});
