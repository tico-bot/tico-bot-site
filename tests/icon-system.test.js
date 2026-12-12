'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const sprite = fs.readFileSync(path.join(website, 'assets/icons/tico.svg'), 'utf8');
const ids = [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map(match => match[1]);

test('o sprite local contém os ícones profissionais utilizados pela interface', () => {
  for (const name of [
    'chart-no-axes-combined', 'user-round', 'flag', 'shield-check', 'bot',
    'eye', 'eye-off', 'menu', 'x', 'users-round', 'message-square',
    'shield-alert', 'wallet', 'clipboard-list', 'key-round', 'trophy',
    'refresh-cw', 'pencil', 'coins', 'power', 'check-circle', 'trash-2',
    'arrow-left-right', 'zap', 'check', 'play', 'repeat', 'chevron-down',
    'chart-column', 'link-2', 'hand', 'sliders-horizontal', 'calculator',
    'medal', 'heart', 'paw-print', 'brain', 'alert-triangle', 'loader-circle',
    'gamepad-2', 'handshake', 'minefield', 'coin', 'info', 'log-out',
  ]) assert.ok(ids.includes(name), 'ícone ausente: ' + name);
});

test('todas as páginas funcionais carregam CSS, helper e sprite de ícones', () => {
  for (const page of [
    'index.html', 'perfil.html', 'admin.html', 'login.html',
    'cadastro.html', 'recuperar.html', 'Jogos/cassino.html', 'Jogos/corrida.html',
  ]) {
    const html = fs.readFileSync(path.join(website, page), 'utf8');
    const nested = page.startsWith('Jogos/');
    assert.ok(html.includes((nested ? '../' : '') + 'assets/css/shared/icons.css'), page + ': CSS');
    assert.ok(html.includes((nested ? '../' : '') + 'assets/js/core/icons.js'), page + ': helper');
    assert.ok(html.includes('/assets/icons/tico.svg#'), page + ': sprite');
  }
});

test('menus e botões de autenticação não usam emojis como ícones', () => {
  const checks = [
    ['admin.html', /class="nav-icon">[^<]*[\u{1F300}-\u{1FAFF}]/u],
    ['login.html', /class="toggle-pw"[^>]*>[^<]*[\u{1F300}-\u{1FAFF}]/u],
    ['cadastro.html', /class="toggle-pw2?"[^>]*>[^<]*[\u{1F300}-\u{1FAFF}]/u],
    ['recuperar.html', /class="toggle-pw"[^>]*>[^<]*[\u{1F300}-\u{1FAFF}]/u],
  ];
  for (const [page, pattern] of checks) {
    assert.doesNotMatch(fs.readFileSync(path.join(website, page), 'utf8'), pattern, page);
  }
});

test('o sprite local faz parte do artefacto público', () => {
  assert.ok(fs.existsSync(path.join(root, 'dist/assets/icons/tico.svg')));
});
