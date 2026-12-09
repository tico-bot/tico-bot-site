'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const source = fs.readFileSync(path.join(website, 'assets/js/core/api-config.js'), 'utf8');
const PROD = 'https://tico-bot-mt64.onrender.com/api';
const LOCAL = 'http://127.0.0.1:3000/api';

function runConfig(options = {}) {
  const pathname = options.pathname || '/perfil.html';
  const search = options.search || '';
  const hostname = options.hostname || 'tico-bot.github.io';
  const sessionValues = new Map(options.saved ? [['tico_api_base', options.saved]] : []);
  const localValues = new Map(options.mode ? [['tico_api_mode', options.mode]] : []);
  const sessionStorage = {
    getItem(key) { return sessionValues.get(key) ?? null; },
    setItem(key, value) { sessionValues.set(key, String(value)); },
    removeItem(key) { sessionValues.delete(key); },
  };
  const localStorage = {
    getItem(key) { return localValues.get(key) ?? null; },
    setItem(key, value) { localValues.set(key, String(value)); },
    removeItem(key) { localValues.delete(key); },
  };
  const window = {
    location: {
      pathname,
      search,
      hostname,
      reload() { window.reloaded = true; },
    },
    sessionStorage,
    localStorage,
    fetch: options.fetch || (async () => ({
      ok: true,
      status: 200,
      text: async () => 'Bot Online!',
    })),
  };
  vm.runInNewContext(source, {
    window,
    URL,
    URLSearchParams,
    document: undefined,
  });
  return { window, sessionValues, localValues };
}

test('usa a API atual do Render por padrão no site público', () => {
  const result = runConfig({ pathname: '/tico-bot-site/index.html' });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_API_MODE, 'render');
});

test('usa a API local do bot na porta 3000 quando o site também está local', () => {
  const result = runConfig({ pathname: '/perfil.html', hostname: 'localhost' });
  assert.equal(result.window.TICO_API_BASE, LOCAL);
  assert.equal(result.window.TICO_API_MODE, 'local');
});

test('permite guardar a preferência pela instância local no domínio público', () => {
  const result = runConfig({ pathname: '/tico-bot-site/index.html', mode: 'local' });
  assert.equal(result.window.TICO_API_BASE, LOCAL);
  assert.equal(result.window.TICO_API_MODE, 'local');
});

test('permite voltar à API do Render e persistir a escolha', async () => {
  const result = runConfig({ mode: 'local' });
  const changed = await result.window.alterarModoApiTico('render');
  assert.equal(changed.ok, true);
  assert.equal(changed.api, PROD);
  assert.equal(result.localValues.get('tico_api_mode'), 'render');
});

test('só selecciona a API local depois de confirmar que o Tico responde', async () => {
  let requested;
  const result = runConfig({
    fetch: async (url, options) => {
      requested = { url, options };
      return { ok: true, status: 200, text: async () => 'Bot Online!' };
    },
  });

  const changed = await result.window.alterarModoApiTico('local');
  assert.equal(changed.ok, true);
  assert.equal(changed.api, LOCAL);
  assert.equal(requested.url, 'http://127.0.0.1:3000/');
  assert.equal(requested.options.targetAddressSpace, 'loopback');
  assert.equal(result.localValues.get('tico_api_mode'), 'local');
});

test('não activa a API local quando o bot não responde', async () => {
  const result = runConfig({
    fetch: async () => ({ ok: false, status: 503, text: async () => 'Service unavailable' }),
  });

  const changed = await result.window.alterarModoApiTico('local');
  assert.equal(changed.ok, false);
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.localValues.has('tico_api_mode'), false);
});

test('link mágico de perfil continua a ter prioridade sobre o modo geral', () => {
  const result = runConfig({
    pathname: '/tico-bot-site/perfil.html',
    search: '?token=abc123&api=https%3A%2F%2Fquiet-river.trycloudflare.com%2Fapi',
    mode: 'local',
  });
  assert.equal(result.window.TICO_API_BASE, 'https://quiet-river.trycloudflare.com/api');
  assert.equal(result.window.TICO_API_MODE, 'temporary');
  assert.equal(result.sessionValues.has('tico_api_base'), false);
  assert.equal(result.window.confirmarApiLocalTico(), true);
  assert.equal(result.sessionValues.get('tico_api_base'), result.window.TICO_API_BASE);
});

test('API temporária guardada continua restrita à página de perfil', () => {
  const result = runConfig({
    pathname: '/tico-bot-site/index.html',
    saved: 'https://quiet-river.trycloudflare.com/api',
  });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.sessionValues.has('tico_api_base'), false);
});

test('rejeita hosts arbitrários mesmo em links mágicos', () => {
  const result = runConfig({
    pathname: '/perfil.html',
    search: '?token=abc123&api=https%3A%2F%2Fevil.example%2Fapi',
  });
  assert.equal(result.window.TICO_API_BASE, PROD);
});

test('todas as páginas que consomem a API carregam a configuração central', () => {
  const pages = [
    ['index.html', 'assets/js/core/api-config.js', 'assets/js/pages/ranking.js'],
    ['perfil.html', 'assets/js/core/api-config.js', 'assets/js/pages/profile.js'],
    ['login.html', 'assets/js/core/api-config.js', 'assets/js/auth/login.js'],
    ['cadastro.html', 'assets/js/core/api-config.js', 'assets/js/auth/register.js'],
    ['recuperar.html', 'assets/js/core/api-config.js', 'assets/js/auth/recovery.js'],
    ['admin.html', 'assets/js/core/api-config.js', 'assets/js/pages/admin.js'],
    ['Jogos/cassino.html', '../assets/js/core/api-config.js', '../assets/js/games/casino.js'],
    ['Jogos/corrida.html', '../assets/js/core/api-config.js', '../assets/js/games/racing.js'],
  ];

  for (const [page, configPath, pagePath] of pages) {
    const html = fs.readFileSync(path.join(website, page), 'utf8');
    const sourcePath = pagePath.endsWith('/admin.js')
      ? path.join(root, 'dist', pagePath)
      : path.resolve(path.dirname(path.join(website, page)), pagePath);
    const pageSource = fs.readFileSync(sourcePath, 'utf8');
    assert.ok(html.includes('src="' + configPath + '"'), page + ' deve carregar api-config');
    const normalizedPagePath = pagePath.replace(/^\.\//, '');
    assert.ok(
      html.includes('src="' + pagePath + '"') || html.includes('src="./' + normalizedPagePath + '"'),
      page + ' deve carregar o script próprio',
    );
    assert.match(pageSource, /const API = window\.TICO_API_BASE/);
  }
});
