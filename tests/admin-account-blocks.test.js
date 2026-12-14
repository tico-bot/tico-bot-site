'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const html = fs.readFileSync(path.join(website, 'admin.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'dist/assets/js/pages/admin.js'), 'utf8');
const css = fs.readFileSync(path.join(website, 'assets/css/pages/admin-extensions.css'), 'utf8');

test('Contas apresenta estados e ações separadas para site e bot', () => {
  assert.match(html, /<th>Conta no site<\/th>/);
  assert.match(html, /<th>Uso do bot<\/th>/);
  assert.match(script, /data-account-control="contaBloqueada"/);
  assert.match(script, /data-account-control="botBloqueado"/);
  assert.match(script, /contaBloqueada \? 'Bloqueada' : 'Ativa'/);
  assert.match(script, /botBloqueado \? 'Bloqueado' : 'Liberado'/);
});

test('cada ação exige confirmação e envia o segundo fator da seção Contas', () => {
  assert.match(script, /abrirModal\(titulo, nome \+ '\. ' \+ descricao/);
  assert.match(script, /x-contas-token': contasToken\(\)/);
  assert.match(script, /\/admin\/conta\/\$\{encodeURIComponent\(idWhatsApp\)\}\/bloqueios/);
  assert.match(script, /method: 'PATCH'/);
});

test('contas administrativas são protegidas e os estados acompanham o estilo do painel', () => {
  assert.match(script, /const disabled = isAdmin \?/);
  assert.match(css, /\.conta-status-pill\.is-blocked/);
  assert.match(css, /\.conta-control-btn\.is-release/);
});
