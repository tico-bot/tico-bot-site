'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'admin.css'), 'utf8');

test('cada cartão de grupo apresenta as duas opções de interface', () => {
  assert.match(html, /class="modo-interface-select"/);
  assert.match(html, /value="tradicional"[\s\S]*?Tradicional/);
  assert.match(html, /value="interativo"[\s\S]*?Interativo/);
  assert.match(html, /g\.config\?\.modoInterface === 'interativo'/);
});

test('o painel explica a diferença entre os modos e os recursos compatíveis', () => {
  assert.match(html, /Tradicional<\/strong> mantém as mensagens em texto/);
  assert.match(html, /Interativo<\/strong>[\s\S]*?botões e listas/);
  for (const recurso of ['/play', 'PPP', 'Quiz', 'lojas', 'pedidos de', 'Tico Pets']) {
    assert.ok(html.includes(recurso), `descrição do recurso ausente: ${recurso}`);
  }
  assert.match(html, /\/modointerativo/);
  assert.match(html, /\/modotradicional/);
  assert.match(html, /\/modomenu/);
});

test('a selecção é persistida através da API de configuração do grupo', () => {
  assert.match(html, /querySelectorAll\('\.modo-interface-select'\)/);
  assert.match(html, /addEventListener\('change', \(\) => salvarModoInterface\(select\)\)/);
  assert.match(html, /JSON\.stringify\(\{ modoInterface: modo \}\)/);
  assert.match(html, /select\.value = modoAnterior/);
  assert.match(html, /grupo\.config = \{ \.\.\.grupo\.config, modoInterface: modo \}/);
});

test('o selector permanece acessível e adaptável a ecrãs pequenos', () => {
  assert.match(html, /aria-label="Modo de interface do grupo/);
  assert.match(css, /\.modo-interface-config\s*\{[\s\S]*?grid-column:\s*1 \/ -1/);
  assert.match(css, /\.modo-interface-select\s*\{[\s\S]*?width:\s*100%/);
  assert.match(css, /\.modo-interface-select:focus-visible/);
});

test('o JavaScript inline do painel administrativo continua sintacticamente válido', () => {
  const scripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1].trim())
    .filter(Boolean);
  assert.ok(scripts.length > 0, 'o painel deve conter código inline');
  for (const [index, source] of scripts.entries()) {
    assert.doesNotThrow(() => new vm.Script(source, { filename: `admin-inline-${index}.js` }));
  }
});
