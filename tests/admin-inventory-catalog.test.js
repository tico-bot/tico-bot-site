'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const catalogSource = fs.readFileSync(path.join(website, 'assets/js/admin/inventory-catalog.js'), 'utf8');
const adminHtml = fs.readFileSync(path.join(website, 'admin.html'), 'utf8');
const adminScript = fs.readFileSync(path.join(root, 'dist/assets/js/pages/admin.js'), 'utf8');

function carregarCatalogo() {
  const window = {};
  vm.runInNewContext(catalogSource, { window });
  return window.TICO_ADMIN_ITEM_CATALOG;
}

test('o catálogo administrativo contém todas as áreas e itens do jogo', () => {
  const areas = carregarCatalogo();
  assert.equal(areas.length, 17);
  assert.equal(areas.reduce((total, area) => total + area.itens.length, 0), 287);
  assert.ok(areas.every(area => area.id && area.label && area.itens.length > 0));
  assert.ok(areas.every(area => area.itens.every(item => item.key && item.nome)));
});

test('a área de pesca apresenta os 176 achados disponíveis no jogo', () => {
  const area = carregarCatalogo().find(item => item.id === 'pesca-achados');
  assert.ok(area);
  assert.match(area.label, /176/);
  assert.equal(area.itens.length, 176);
  assert.equal(new Set(area.itens.map(item => item.key)).size, 176);
});

test('as áreas de loja, pesca, roubo, segurança e casal estão separadas', () => {
  const ids = new Set(carregarCatalogo().map(area => area.id));
  for (const id of [
    'loja-comida', 'loja-petcomida', 'loja-petbrinquedo', 'loja-petcuidado',
    'loja-petacessorio', 'loja-especial', 'loja-pet', 'loja-casal',
    'loja-estilo', 'loja-tec', 'pesca-varas', 'pesca-iscas', 'pesca-achados',
    'roubo-ferramentas', 'roubo-banco', 'seguranca', 'casal-equipaveis',
  ]) assert.ok(ids.has(id), 'área ausente: ' + id);
});

test('a interface selecciona primeiro a área e depois um item do catálogo', () => {
  assert.match(adminHtml, /src="assets\/js\/admin\/inventory-catalog\.js"/);
  assert.match(adminHtml, /id="usr-inv-item-area"/);
  assert.match(adminHtml, /id="usr-inv-item-nome" disabled/);
  assert.match(adminHtml, /id="usr-inv-item-personalizado"/);
  assert.match(adminScript, /inicializarCatalogoInventario\(\)/);
  assert.match(adminScript, /new Option\(item\.nome, item\.key\)/);
  assert.match(adminScript, /area: areaId/);
  assert.match(adminScript, /item: itemKeySelecionado/);
  assert.match(adminScript, /quantidade: qtd/);
  assert.match(adminScript, /new Option\('🌐 Inventário global \(todos os grupos\)', 'global'\)/);
  assert.match(adminScript, /Este item pertence ao inventário de um grupo/);
});

test('o campo de catálogo deixou de ser um campo de texto livre', () => {
  assert.match(adminHtml, /<select id="usr-inv-item-nome" disabled>/);
  assert.doesNotMatch(adminHtml, /<input type="text" id="usr-inv-item-nome"/);
});
