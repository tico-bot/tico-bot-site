'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const source = fs.readFileSync(path.join(website, 'assets/js/core/api-config.js'), 'utf8');
const PROD = 'https://tico-bot-ks6e.onrender.com/api';
const SITE_PROD = 'https://tico-media-api.onrender.com/api';
const MEDIA_PROD = 'https://tico-media-api.onrender.com/api';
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
    TICO_SITE_API_PRODUCTION: options.siteApiProduction,
    navigator: options.navigator,
    sessionStorage,
    localStorage,
    fetch: options.fetch || (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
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
  const painel = {
    hidden: true,
    children: [],
    appendChild(node) {
      this.children.push(node);
      added.push(node);
    },
  };
  return {
    added,
    elements,
    painel,
    readyState: 'complete',
    body: { appendChild(node) { added.push(node); } },
    getElementById(id) { return id === 'painel' ? painel : null; },
    createElement() { return container; },
  };
}

test('o controlo de ambiente aparece apenas dentro do Painel Admin autenticado', () => {
  const publicPaths = [
    '/index.html', '/perfil.html', '/ppp.html', '/login.html',
    '/buscar.html', '/Jogos/cassino.html', '/Jogos/slots.html', '/Jogos/corrida.html',
  ];

  for (const pathname of publicPaths) {
    const document = criarDocumentoDeTeste();
    const result = runConfig({ pathname, document, hostname: 'localhost', mode: 'local' });
    assert.equal(document.added.length, 0, pathname + ' não deve exibir o controlo de ambiente');
    assert.equal(result.window.TICO_API_MODE, 'local', 'a configuração da API continua funcional sem o seletor');
  }

  const document = criarDocumentoDeTeste();
  const result = runConfig({ pathname: '/admin.html', document, hostname: 'localhost', mode: 'local' });
  assert.equal(document.added.length, 1, 'o Painel Admin deve conter o controlo da API');
  assert.equal(document.painel.children[0].id, 'tico-api-connection', 'o seletor fica dentro da área autenticada');
  assert.equal(document.painel.hidden, true, 'o seletor permanece oculto enquanto a tela de login está activa');
  assert.equal(document.elements['.tico-api-connection__mode'].textContent, 'API: Local');
  assert.equal(document.elements['.tico-api-connection__button'].textContent, 'Voltar ao Render');
  assert.equal(result.window.TICO_API_MODE, 'local', 'o modo continua disponível ao restante site');
});

test('separa a API geral do bot e unifica TicoBox e mídia no Tico Media API', () => {
  const result = runConfig({ pathname: '/tico-bot-site/index.html' });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(result.window.TICO_MEDIA_API_BASE, MEDIA_PROD);
  assert.equal(result.window.TICO_API_MODE, 'render');
});

test('um único host configurado serve o TicoBox e os recursos de mídia', () => {
  const media = 'https://media-tico.example/api';
  const site = 'https://site-tico.example/api';
  const result = runConfig({ mediaApiProduction: media, siteApiProduction: site });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_SITE_API_BASE, media);
  assert.equal(result.window.TICO_MEDIA_API_BASE, media);
  assert.equal(result.window.TICO_SITE_API_PRODUCTION, media);
});

test('usa a API do próprio Tico Bot na porta 3000 quando o ambiente é local', () => {
  const result = runConfig({ pathname: '/perfil.html', hostname: 'localhost' });
  assert.equal(result.window.TICO_API_BASE, LOCAL);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(result.window.TICO_API_MODE, 'local');
  assert.equal(result.window.TICO_MEDIA_API_BASE, MEDIA_PROD);
});

test('a prévia local mantém a API de mídia publicada quando a API do bot usa Render', () => {
  const result = runConfig({ pathname: '/index.html', hostname: '127.0.0.1', mode: 'render' });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(result.window.TICO_API_MODE, 'render');
  assert.equal(result.window.TICO_MEDIA_API_BASE, MEDIA_PROD);
});

test('permite guardar a preferência pela instância local no domínio público', () => {
  const result = runConfig({ pathname: '/tico-bot-site/index.html', mode: 'local' });
  assert.equal(result.window.TICO_API_BASE, LOCAL);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(result.window.TICO_API_MODE, 'local');
});

test('permite voltar à API do Render e persistir a escolha', async () => {
  const result = runConfig({ mode: 'local' });
  const changed = await result.window.alterarModoApiTico('render');
  assert.equal(changed.ok, true);
  assert.equal(changed.api, PROD);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(result.localValues.get('tico_api_mode'), 'render');
});

test('prévia local mantém a API social publicada quando a API do bot volta ao Render', async () => {
  const result = runConfig({ pathname: '/admin.html', hostname: 'localhost', mode: 'local' });
  const changed = await result.window.alterarModoApiTico('render');
  assert.equal(changed.ok, true);
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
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
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(requested.url, 'http://127.0.0.1:3000/');
  assert.equal(requested.options.targetAddressSpace, 'loopback');
  assert.equal(result.localValues.get('tico_api_mode'), 'local');
});

test('declara loopback automaticamente em todas as chamadas à API local', async () => {
  let requested;
  const result = runConfig({
    mode: 'local',
    fetch: async (url, options) => {
      requested = { url, options };
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
  });

  await result.window.fetch('http://127.0.0.1:3000/api/admin/login', { method: 'POST' });
  assert.equal(requested.options.targetAddressSpace, 'loopback');

  await result.window.fetch('https://example.com/resource', { method: 'GET' });
  assert.equal(requested.options.targetAddressSpace, undefined, 'não altera chamadas fora da API local');
});

test('não activa a API local quando a API do site não responde', async () => {
  const result = runConfig({
    fetch: async () => ({ ok: false, status: 503, text: async () => 'unavailable' }),
  });

  const changed = await result.window.alterarModoApiTico('local');
  assert.equal(changed.ok, false);
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.localValues.has('tico_api_mode'), false);
});

test('respeita o bloqueio da permissão de loopback do navegador', async () => {
  let requested = false;
  const result = runConfig({
    navigator: { permissions: { query: async () => ({ state: 'denied' }) } },
    fetch: async () => { requested = true; throw new Error('não deveria iniciar a conexão'); },
  });

  const changed = await result.window.alterarModoApiTico('local');
  assert.equal(changed.ok, false);
  assert.match(changed.error, /Rede de loopback/);
  assert.equal(requested, false);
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
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
  assert.equal(result.sessionValues.has('tico_api_base'), false);
});

test('rejeita hosts arbitrários mesmo em links mágicos', () => {
  const result = runConfig({
    pathname: '/perfil.html',
    search: '?token=abc123&api=https%3A%2F%2Fevil.example%2Fapi',
  });
  assert.equal(result.window.TICO_API_BASE, PROD);
  assert.equal(result.window.TICO_SITE_API_BASE, SITE_PROD);
});

test('todas as páginas TicoBox usam a origem unificada do Tico Media API', () => {
  const pages = [
    'assets/js/pages/ticobox.js',
    'assets/js/pages/ticobox-stories.js',
    'assets/js/pages/ticobox-stories-manager.js',
    'assets/js/pages/ticobox-public.js',
  ];
  for (const page of pages) {
    const script = fs.readFileSync(path.join(website, page), 'utf8');
    if (page.endsWith('ticobox-stories-manager.js')) continue;
    assert.ok(script.includes('window.TICO_SITE_API_BASE'), page + ' precisa usar a API social');
    assert.ok(!script.includes('https://tico-bot-ks6e.onrender.com/api'), page + ' não deve enviar Stories à API do bot');
  }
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
    assert.ok(html.includes('src="' + configPath + '?v=' + '20261229-public-messages' + '"'), page + ' deve carregar a configuração atualizada');
    const normalizedPagePath = pagePath.replace(/^\.\//, '');
    const scriptPathPattern = new RegExp(
      'src="(?:\\./)?' + normalizedPagePath.replace(/\\./g, '\\\\.') + '(?:\\?[^"]*)?"',
    );
    assert.match(html, scriptPathPattern, page + ' deve carregar o script próprio');
    if (page === 'perfil.html' || page === 'admin.html') {
      assert.match(pageSource, /window\.TICO_API_BASE/);
      assert.doesNotMatch(pageSource, /127\.0\.0\.1:3000\/api/, page + ' não deve contornar a API central');
    } else if (page === 'index.html') {
      assert.match(pageSource, /const API = window\.TICO_MEDIA_API_BASE \|\| window\.TICO_API_BASE/);
    } else {
      assert.match(pageSource, /const API = window\.TICO_API_BASE/);
    }
  }
});

test('modo local não envia permissão de loopback ao Render, preservando método e credenciais', async () => {
  const calls = [];
  const { window } = runConfig({ mode:'local', fetch:async (resource, options)=>{ calls.push({resource, options}); return {status:401,ok:false}; } });
  const original = { method:'GET', credentials:'omit', headers:{Authorization:'Bearer test'}, targetAddressSpace:'loopback' };
  for (const base of [MEDIA_PROD, PROD, 'https://quiet-river.trycloudflare.com/api']) {
    await window.fetch(base+'/user/me', original);
    const request = calls.at(-1);
    assert.equal(request.options.targetAddressSpace, undefined);
    assert.equal(request.options.headers.Authorization, 'Bearer test');
    assert.equal(request.options.credentials, 'omit');
    assert.equal(request.options.method, 'GET');
  }
  assert.equal(original.targetAddressSpace,'loopback','não modifica as opções originais');
  await window.fetch(new URL(LOCAL+'/user/me'),{method:'GET'});
  assert.equal(calls.at(-1).options.targetAddressSpace,'loopback');
  await window.fetch({url:MEDIA_PROD+'/ticobox/me'}, original);
  assert.equal(calls.at(-1).options.targetAddressSpace,undefined);
});
test('falha real de rede recebe mensagem adequada sem transformar aborto ou resposta HTTP',async()=>{
  const { window }=runConfig({mode:'local',fetch:async (url)=>{
    if(url.includes('abort'))throw Object.assign(new Error('cancelado'),{name:'AbortError'});
    if(url.includes('http-error'))return {status:503,ok:false};
    throw new TypeError('Failed to fetch');
  }});
  await assert.rejects(window.fetch(MEDIA_PROD+'/ticobox/me'), {name:'TypeError',message:'Não foi possível estabelecer uma conexão. Tente novamente em instantes.'});
  for (const base of [PROD, LOCAL, 'https://quiet-river.trycloudflare.com/api']) {
    await assert.rejects(window.fetch(base+'/user/me'), error => {
      assert.equal(error.message, 'Não foi possível estabelecer uma conexão. Tente novamente em instantes.');
      assert.equal(error.cause.message, 'Failed to fetch');
      return true;
    });
  }
  await assert.rejects(window.fetch(MEDIA_PROD+'/abort'),{name:'AbortError'});
  assert.equal((await window.fetch(MEDIA_PROD+'/http-error')).status,503);
});
test('nenhum consumidor envia opção de rede local em função do modo global',()=>{
  const dir=path.join(website,'assets','js');
  function files(folder){return fs.readdirSync(folder,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(folder,e.name)):[path.join(folder,e.name)]);}
  for(const file of files(dir).filter(p=>p.endsWith('.js')&&!p.endsWith('api-config.js')))assert.doesNotMatch(fs.readFileSync(file,'utf8'),/targetAddressSpace/,file);
});

test('mensagens públicas suprimem diagnósticos sem ocultar orientações úteis',()=>{
  const {window}=runConfig();
  const publicMessage=window.TicoPublicErrorMessage;
  const fallback='Tente novamente em instantes.';
  for(const message of ['Error: internal server error at https://internal.invalid/private','Falha em /api/studio/render','at render (studio.js:9:15)','MongoDB replica set indisponível','FFmpeg command failed','Erro em https://tico-bot.onrender.com/api','API selecionada na porta 3000','connect ECONNREFUSED 127.0.0.1:3000','Unexpected TypeError','Falha no Cloudflare','API_KEY ausente']) assert.equal(publicMessage(message,fallback),fallback);
  for(const message of ['Sua sessão expirou.','Saldo insuficiente.','Envie uma imagem de até 10 MB.','Você não possui permissão.']) assert.equal(publicMessage(message,fallback),message);
});
