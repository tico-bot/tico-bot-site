'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const read = relative => fs.readFileSync(path.join(WEBSITE, relative), 'utf8');

test('Painel ADM apresenta a central de averiguação com denúncias e perfis PPP', () => {
  const html = read('admin.html');
  for (const marker of [
    'data-aba="ppp"',
    'id="aba-ppp"',
    'CENTRAL DE MODERAÇÃO',
    'Averiguação PPP',
    'Denúncias',
    'Perfis PPP',
    'id="ppp-admin-stat-total"',
    'id="ppp-admin-stat-active"',
    'id="ppp-admin-stat-blocked"',
    'id="ppp-admin-stat-pending"',
    'id="ppp-admin-report-filter"',
    'id="ppp-admin-profile-filter"',
    'id="ppp-admin-search"',
    'id="ppp-admin-list"',
    'id="ppp-admin-detail"',
    'conta do WhatsApp não recebe banimento',
  ]) assert.ok(html.includes(marker), 'marcador ausente: ' + marker);
  assert.doesNotMatch(html, /ppp-admin-report-form|ppp-admin-report-code|Enviar denúncia e bloquear/);
  assert.match(html, /admin-ppp\.css/);
});

test('módulo carrega a fila, perfis, histórico e ações de decisão', () => {
  const module = read('assets/js/admin/page/06a-ppp-moderation-part.js');
  for (const marker of [
    '/admin/ppp/summary',
    '/admin/ppp/reports',
    '/admin/ppp/profiles',
    'data-ppp-action="analisada"',
    'data-ppp-action="descartada"',
    'data-ppp-action="block"',
    '/photo',
    'ppp-admin-photo-frame',
    'URL.createObjectURL(blob)',
    'URL.revokeObjectURL',
    'adminHeaders()',
    'abrirModal',
  ]) assert.ok(module.includes(marker), 'marcador ausente: ' + marker);
  assert.doesNotMatch(module, /Enviar denúncia e bloquear|denuncianteJid|userJid/);
});

test('a navegação carrega a central PPP quando a aba é aberta', () => {
  const nav = read('assets/js/admin/page/01-panel-part.js');
  const build = fs.readFileSync(path.join(ROOT, 'tools/build-site.cjs'), 'utf8');
  const module = read('assets/js/admin/page/06a-ppp-moderation-part.js');
  assert.match(nav, /window\.carregarModeracaoPPP\?\.\(\)/);
  assert.match(nav, /'ppp'/);
  assert.match(build, /06a-ppp-moderation-part\.js/);
  assert.match(module, /window\.carregarModeracaoPPP = carregarModeracaoPPP/);
});

test('os módulos da central PPP permanecem organizados abaixo de 400 linhas', () => {
  for (const relative of [
    'assets/js/admin/page/06a-ppp-moderation-part.js',
    'assets/css/pages/admin-ppp.css',
  ]) {
    const lines = read(relative).split(/\r?\n/).length;
    assert.ok(lines < 400, relative + ' contém ' + lines + ' linhas');
  }
});
