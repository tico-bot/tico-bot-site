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
    assert.ok(html.includes('/assets/icons/tico.svg#'), page + ': sprite na fonte');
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

test('os caminhos do sprite respeitam o subcaminho do GitHub Pages em todas as páginas', () => {
  const pages = [
    'index.html', 'perfil.html', 'usuario.html', 'buscar.html', 'ppp.html', 'admin.html',
    'login.html', 'cadastro.html', 'recuperar.html', 'cassino.html', 'corrida.html',
    'Jogos/cassino.html', 'Jogos/slots.html', 'Jogos/corrida.html',
    'Jogos/minas.html', 'Jogos/cara-ou-coroa.html',
  ];

  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, 'dist', page), 'utf8');
    const prefix = page.startsWith('Jogos/') ? '../assets' : 'assets';
    const spriteReference = prefix + '/icons/tico.svg#';
    const sourceHtml = fs.readFileSync(path.join(website, page), 'utf8');
    if (sourceHtml.includes('/assets/icons/tico.svg#')) {
      assert.ok(html.includes(spriteReference), page + ': referência ao sprite deve ser relativa ao projeto');
      const pageUrl = new URL(page, 'https://tico-bot.github.io/tico-bot-site/');
      const spriteUrl = new URL(spriteReference, pageUrl);
      assert.equal(spriteUrl.pathname, '/tico-bot-site/assets/icons/tico.svg', page + ': URL resolvida no GitHub Pages');
    }
    assert.equal(html.includes('href="/assets/icons/tico.svg#'), false, page + ': não pode apontar à raiz do domínio');
  }

  const helper = fs.readFileSync(path.join(website, 'assets/js/core/icons.js'), 'utf8');
  const pppRenderer = fs.readFileSync(path.join(website, 'assets/js/ppp/ppp-render.js'), 'utf8');
  const adminPart = fs.readFileSync(path.join(website, 'assets/js/admin/page/06-panel-part.js'), 'utf8');
  const profile = fs.readFileSync(path.join(website, 'assets/js/pages/profile.js'), 'utf8');
  assert.ok(helper.includes("new URL('../../icons/tico.svg#'"), 'o helper deriva o sprite da URL do próprio script');
  assert.ok(helper.includes('window.TICO_SPRITE_URL'), 'o helper expõe o caminho para ícones dinâmicos');
  assert.equal(pppRenderer.includes('/assets/icons/tico.svg#'), false, 'o renderer PPP usa o caminho central');
  assert.equal(adminPart.includes('/assets/icons/tico.svg#'), false, 'o painel Admin usa o caminho central');
  assert.match(profile, /window\.TICO_SPRITE_URL\s*\+\s*\(ocultar\s*\?/,
    'o botão de estatísticas do perfil usa o caminho central, sem apontar à raiz do domínio');
  assert.equal(profile.includes('/assets/icons/tico.svg#'), false, 'o perfil não gera URLs absolutas para o sprite');
  assert.match(
    fs.readFileSync(path.join(website, 'perfil.html'), 'utf8'),
    /profile\.js\?v=20261213-profile-sprite-path/,
    'a alteração do módulo de perfil invalida o cache do navegador',
  );
});
