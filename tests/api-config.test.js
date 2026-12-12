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
    TICO_MEDIA_API_PRODUCTION: options.mediaApiProduction,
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
    document: options.document,
  });
  return { window, sessionValues, localValues };
}

function criarDocumentoDeTeste() {
  const added = [];
  const elements = {
    '.tico-api-connection__mode': { textContent: '' },
    '.tico-api-connection__button': {
      textContent: '',
      disabled: false,
      attributes: {},
      listeners: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, callback) { this.listeners[name] = callback; },
    },
    '.tico-api-connection__status': { textContent: '', hidden: true },
  };
  const container = {
    dataset: {},
    querySelector(selector) { return elements[selector]; },
  };
  return {
    added,
    elements,
    readyState: 'complete',
    body: { appendChild(node) { added.push(node); } },
    getElementById() { return null; },
    createElement() { return container; },
  };
}

test('o controlo de ambiente aparece exclusivamente no Painel ADM', () => {
  const publicPaths = [
    '/index.html', '/perfil.html', '/ppp.html', '/login.html',
    '/Jogos/cassino.html', '/Jogos/slots.html', '/Jogos/corrida.html',
  ];

  for (const pathname of publicPaths) {
    const document = criarDocumentoDeTeste();
    runConfig({ pathname, document, hostname: 'localhost', mode: 'local' });
    assert.equal(document.added.length, 0, pathname + ' não deve exibir o controlo da API');
  }

  const document = criarDocumentoDeTeste();
  const result = runConfig({ pathname: '/admin.html', document, hostname: 'localhost', mode: 'local' });
  assert.equal(document.added.length, 1, 'o Painel ADM deve exibir o controlo da API');
  assert.equal(document.added[0].id, 'tico-api-connection');
  assert.equal(document.elements['.tico-api-connection__mode'].textContent, 'API: Local');
  assert.equal(document.elements['.tico-api-connection__button'].textContent, 'Voltar ao Render');
  assert.equal(result.window.TICO_API_MODE, 'local', 'o modo continua disponível ao restante site');
});

test('usa a API atual do Render para recursos gerais e fotos no site público', () => {
  const result = runConfig({ pathname: '/tico-bot-site/index.html' });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_MEDIA_API_BASE, PROD);
  assert.equal(result.window.TICO_API_MODE, 'render');
});

test('permite configurar um host exclusivo de mídia sem exigir outro serviço', () => {
  const media = 'https://media-tico.example/api';
  const result = runConfig({ mediaApiProduction: media });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_MEDIA_API_BASE, media);
});

test('usa a API principal do Tico na porta 3000 quando o ambiente é local', () => {
  const result = runConfig({ pathname: '/perfil.html', hostname: 'localhost' });
  assert.equal(result.window.TICO_API_BASE, LOCAL);
  assert.equal(result.window.TICO_API_MODE, 'local');
  assert.equal(result.window.TICO_MEDIA_API_BASE, 'http://127.0.0.1:3101/api');
});

test('a prévia local mantém a API de fotos na porta 3101 mesmo com a API principal em modo Render', () => {
  const result = runConfig({ pathname: '/index.html', hostname: '127.0.0.1', mode: 'render' });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_API_MODE, 'render');
  assert.equal(result.window.TICO_MEDIA_API_BASE, 'http://127.0.0.1:3101/api');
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
    ['Jogos/slots.html', '../assets/js/core/api-config.js', '../assets/js/games/casino.js'],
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
    if (page === 'perfil.html' || page === 'admin.html') {
      assert.match(pageSource, /const API = window\.TICO_API_MODE === 'local'/);
      assert.match(pageSource, /http:\/\/127\.0\.0\.1:3000\/api/);
      assert.match(pageSource, /window\.TICO_API_BASE/);
    } else {
      assert.match(pageSource, /const API = window\.TICO_API_BASE/);
    }
  }
});
