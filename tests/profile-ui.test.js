'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');

test('perfil apresenta uma estrutura profissional com edição de nome, bio e privacidade', () => {
  const html = fs.readFileSync(path.join(website, 'perfil.html'), 'utf8');
  const css = fs.readFileSync(path.join(website, 'assets/css/pages/profile-pro.css'), 'utf8');
  const js = fs.readFileSync(path.join(website, 'assets/js/pages/profile.js'), 'utf8');

  for (const id of [
    'avatar-iniciais', 'perfil-nome', 'profile-created-at', 'display-name-input',
    'save-display-name', 'bio-input', 'save-bio', 'mostrar-telefone-publico',
    'save-privacy-phone', 'chart-xp', 'chart-atividade', 'grupos-grid',
    'rel-conteudo', 'pet-card',
  ]) assert.ok(html.includes('id="' + id + '"'), 'campo ausente: ' + id);

  assert.ok(html.includes('profile-pro.css'));
  assert.match(html, /id="btn-sair-conta"[\s\S]*?tico\.svg#log-out[\s\S]*?Sair/u);
  assert.match(css, /grid-template-columns:\s*minmax\(0,1\.15fr\)\s+minmax\(0,\.85fr\)/u);
  assert.match(css, /@media\s*\(max-width:\s*680px\)/u);
  assert.ok(js.includes('/user/bio'), 'a apresentação deve ser persistida pela API');
  assert.ok(js.includes('criadoEm'), 'a página deve exibir a data de entrada fornecida pela API');
});

test('perfil permite ocultar e reexibir nível, XP, prata e posição no ranking', () => {
  const html = fs.readFileSync(path.join(website, 'perfil.html'), 'utf8');
  const css = fs.readFileSync(path.join(website, 'assets/css/pages/profile-social-own.css'), 'utf8');
  const js = fs.readFileSync(path.join(website, 'assets/js/pages/profile.js'), 'utf8');

  assert.match(html, /id="toggle-profile-quick-stats"[\s\S]*?aria-controls="profile-quick-stats"/u);
  assert.match(html, /id="profile-quick-stats" class="profile-quick-stats"/u);
  for (const id of ['stat-level', 'stat-xp', 'stat-gold', 'stat-rank']) {
    assert.ok(html.includes('id="' + id + '"'), 'estatística ausente: ' + id);
  }

  assert.match(css, /\.profile-quick-stats\[hidden\]\s*\{\s*display:\s*none\s*!important;/u);
  assert.match(js, /localStorage\.getItem\(storageKey\)/u);
  assert.match(js, /localStorage\.setItem\(storageKey, String\(ocultar\)\)/u);
  assert.match(js, /button\.setAttribute\?\.\('aria-expanded', String\(!ocultar\)\)/u);
  assert.match(js, /configurarVisibilidadeEstatisticas\(\);\s*init\(\);/u);
});
