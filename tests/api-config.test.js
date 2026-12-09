'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const source = fs.readFileSync(path.join(website, 'assets/js/core/api-config.js'), 'utf8');
const PROD = 'https://tico-bot-6jpn.onrender.com/api';

function runConfig(options = {}) {
  const pathname = options.pathname || '/perfil.html';
  const search = options.search || '';
  const hostname = options.hostname || 'tico-bot.github.io';
  const saved = options.saved || null;
  const store = new Map(saved ? [['tico_api_base', saved]] : []);
  const sessionStorage = {
    getItem(key) { return store.get(key) ?? null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); },
  };
  const window = { location: { pathname, search, hostname } };
  vm.runInNewContext(source, { window, sessionStorage, URL, URLSearchParams });
  return { window, store };
}

test('link mágico de perfil guarda a API HTTPS temporária do bot local', () => {
  const result = runConfig({
    pathname: '/tico-bot-site/perfil.html',
    search: '?token=abc123&api=https%3A%2F%2Fquiet-river.trycloudflare.com%2Fapi',
  });
  assert.equal(result.window.TICO_API_BASE, 'https://quiet-river.trycloudflare.com/api');
  assert.equal(result.store.has('tico_api_base'), false);
  assert.equal(result.window.confirmarApiLocalTico(), true);
  assert.equal(result.store.get('tico_api_base'), result.window.TICO_API_BASE);
});

test('a API temporária guardada não é reutilizada fora do perfil', () => {
  const result = runConfig({
    pathname: '/tico-bot-site/index.html',
    saved: 'https://quiet-river.trycloudflare.com/api',
  });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.store.has('tico_api_base'), false);
});

test('a API temporária guardada continua disponível apenas dentro de perfil.html', () => {
  const result = runConfig({
    pathname: '/tico-bot-site/perfil.html',
    saved: 'https://quiet-river.trycloudflare.com/api',
  });
  assert.equal(result.window.TICO_API_BASE, 'https://quiet-river.trycloudflare.com/api');
});

test('não aceita API recebida fora do link mágico nem hosts arbitrários', () => {
  const result = runConfig({
    pathname: '/login.html',
    search: '?api=https%3A%2F%2Fevil.example%2Fapi',
  });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.store.has('tico_api_base'), false);
});

test('rejeita host malicioso mesmo dentro de um link mágico', () => {
  const result = runConfig({
    pathname: '/perfil.html',
    search: '?token=abc123&api=https%3A%2F%2Fevil.example%2Fapi',
  });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.store.has('tico_api_base'), false);
});

test('em desenvolvimento servido localmente, usa a API localhost', () => {
  const result = runConfig({ pathname: '/perfil.html', hostname: 'localhost' });
  assert.equal(result.window.TICO_API_BASE, 'http://localhost:3101/api');
});

test('todas as páginas que consomem a API carregam configuração e scripts externos', () => {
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
    const sourcePath = pagePath.endsWith('/admin.js') ? path.join(root, 'dist', pagePath) : path.resolve(path.dirname(path.join(website, page)), pagePath);
    const pageSource = fs.readFileSync(sourcePath, 'utf8');
    assert.ok(html.includes('src="' + configPath + '"'), page + ' deve carregar api-config');
    const normalizedPagePath = pagePath.replace(/^\.\//, '');
    assert.ok(html.includes('src="' + pagePath + '"') || html.includes('src="./' + normalizedPagePath + '"'), page + ' deve carregar o script próprio');
    assert.match(pageSource, /const API = window\.TICO_API_BASE/);
  }
});
