'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const html = fs.readFileSync(path.join(website, 'admin.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'dist/assets/js/pages/admin.js'), 'utf8');
const source = html + '\\n' + script;
const css = fs.readFileSync(path.join(website, 'assets/css/pages/admin.css'), 'utf8')
  + fs.readFileSync(path.join(website, 'assets/css/pages/admin-extensions.css'), 'utf8');

test('cada cartão de grupo apresenta as duas opções de interface', () => {
  assert.match(script, /class="modo-interface-select"/);
  assert.match(script, /value="tradicional"[\s\S]*?Tradicional/);
  assert.match(script, /value="interativo"[\s\S]*?Interativo/);
  assert.match(script, /g\.config\?\.modoInterface === 'interativo'/);
});

test('o painel explica a diferença entre os modos e os recursos compatíveis', () => {
  assert.match(html, /Tradicional<\/strong> mantém as mensagens em texto/);
  assert.match(html, /Interativo<\/strong>[\s\S]*?botões e listas/);
  for (const recurso of ['/play', 'PPP', 'Quiz', 'lojas', 'pedidos de', 'Tico Pets']) {
    assert.ok(html.includes(recurso), 'descrição do recurso ausente: ' + recurso);
  }
  assert.match(html, /\/modointerativo/);
  assert.match(html, /\/modotradicional/);
  assert.match(html, /\/modomenu/);
});

test('a seleção é persistida através da API de configuração do grupo', () => {
  assert.match(script, /querySelectorAll\('\.modo-interface-select'\)/);
  assert.match(script, /addEventListener\('change', \(\) => salvarModoInterface\(select\)\)/);
  assert.match(script, /JSON\.stringify\(\{ modoInterface: modo \}\)/);
  assert.match(script, /select\.value = modoAnterior/);
  assert.match(script, /grupo\.config = \{ \.\.\.grupo\.config, modoInterface: modo \}/);
});

test('o selector permanece acessível e adaptável a ecrãs pequenos', () => {
  assert.match(script, /aria-label="Modo de interface do grupo/);
  assert.match(css, /\.modo-interface-config\s*\{[\s\S]*?grid-column:\s*1 \/ -1/);
  assert.match(css, /\.modo-interface-select\s*\{[\s\S]*?width:\s*100%/);
  assert.match(css, /\.modo-interface-select:focus-visible/);
});

test('o JavaScript administrativo externo continua sintaticamente válido', () => {
  assert.doesNotThrow(() => new vm.Script(script, { filename: 'admin.js' }));
  assert.match(html, /assets\/js\/pages\/admin\.js/);
});

test('o Painel ADM usa o backend principal do Tico em modo local', () => {
  assert.match(script, /window\.TICO_API_MODE === 'local'[\s\S]*?http:\/\/127\.0\.0\.1:3000\/api/);
  assert.match(script, /\/admin\/ppp\/reports/);
});
