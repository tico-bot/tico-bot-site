'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('o pré-carregador central está nas principais páginas autenticadas após as dependências', () => {
  const pages = ['index.html', 'buscar.html', 'perfil.html', 'ticobox.html', 'usuario.html', 'ppp.html'];
  for (const page of pages) {
    const html = read('apps/website/' + page);
    const cache = html.indexOf('assets/js/core/session-cache.js');
    const media = html.indexOf('assets/js/core/story-image-cache.js');
    const photoCache = html.indexOf('assets/js/core/ppp-photo-cache.js');
    const loader = html.indexOf('assets/js/core/background-preloader.js');
    assert.ok(cache >= 0, page + ' carrega o cache de sessão');
    assert.ok(media > cache, page + ' carrega o cache de mídia após o cache de sessão');
    assert.ok(photoCache > media, page + ' carrega o cache de foto PPP após o cache de mídia');
    assert.ok(loader > photoCache, page + ' carrega o pré-carregador após suas dependências');
  }
});

test('o pré-carregador prepara feeds sociais, notificações, fotos e avatares', () => {
  const source = read('apps/website/assets/js/core/background-preloader.js');
  for (const endpoint of [
    '/ticobox/stories/feed',
    '/user/notes/feed',
    '/user/notes/replies',
    '/user/notifications',
    '/user/follow-requests',
    '/user/social/me',
    '/user/profile-views',
    '/ppp',
    '/ticobox/me',
    '/ticobox/inbox?view=active',
  ]) assert.ok(source.includes(endpoint), 'endpoint preparado: ' + endpoint);
  assert.match(source, /TicoStoryImageCache\.load/);
  assert.match(source, /TicoProfileAvatar\.url/);
  assert.match(source, /TicoSessionCache/);
  assert.match(source, /loadProfileStats/);
  assert.match(source, /base: socialApiBase\(\)/);
  assert.match(source, /base: mediaApiBase\(\)/);
  assert.match(source, /cacheWrite\('profile-social-stats'/);
  assert.match(source, /loadPPPStats/);
  assert.match(source, /getPPPStats/);
  assert.match(source, /cacheWrite\('ppp-summary', stats, socialApiBase\(\)\)/);
  assert.match(source, /cachePPPStats\(home\)/);
  assert.match(source, /ageIsSelfDeclared/);
  assert.match(source, /contactRequiresMutualAdultMatch/);
  assert.match(source, /profileScope/);
  assert.match(source, /requestIdleCallback/);
  assert.match(source, /saveData/);
  assert.match(source, /effectiveType/);
  assert.match(source, /90 \* 1000/);
});

test('Tico Inteligente pré-carrega a foto PPP em segundo plano e reutiliza o blob em memória', async () => {
  const preloader = read('apps/website/assets/js/core/background-preloader.js');
  const moduleSource = read('apps/website/assets/js/core/ppp-photo-cache.js');
  const page = read('apps/website/assets/js/pages/ppp.js');
  assert.match(preloader, /pppPhotoCache\?\.preload\(pppResult\.status === 'fulfilled' \? pppResult\.value\.home/);
  assert.match(preloader, /loadPPPPhoto: code => pppPhotoCache\?\.load\(code\)/);
  assert.match(page, /TicoBackgroundPreloader\?\.loadPPPPhoto/);
  assert.match(moduleSource, /credentials: 'omit'/);
  assert.match(moduleSource, /blobs\.set\(key, blob\)/);
  assert.doesNotMatch(moduleSource, /localStorage|sessionStorage\.setItem/);
  const calls = [];
  const blob = { size: 12, type: 'image/webp' };
  const window = { TICO_API_MODE: 'local', sessionStorage: { removeItem() {} }, dispatchEvent() {} };
  const sandbox = { window, CustomEvent: class CustomEvent {}, fetch: async (url, options) => { calls.push({ url, options }); return { ok: true, blob: async () => blob }; } };
  require('node:vm').runInNewContext(moduleSource, sandbox);
  const cache = window.TicoPPPPhotoCache.create({ getApiBase: () => 'https://tico.example/api', getToken: () => 'session-token', getTokenKey: token => token, isAllowed: () => true });
  const prefetched = await cache.preload({ profiles: [{ code: '3FFA01BD', photoType: 'custom' }] });
  const reused = await cache.load('3FFA01BD');
  assert.strictEqual(prefetched, blob);
  assert.strictEqual(reused, blob);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://tico.example/api/ppp/profiles/3FFA01BD/photo');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer session-token');
  assert.equal(calls[0].options.targetAddressSpace, 'loopback');
});

test('as telas compartilham as requisições em segundo plano em vez de duplicá-las', () => {
  const modules = [
    'apps/website/assets/js/pages/ticobox-stories.js',
    'apps/website/assets/js/pages/ticobox-stories-manager.js',
    'apps/website/assets/js/pages/profile-notes.js',
    'apps/website/assets/js/core/notifications.js',
  ];
  for (const module of modules) {
    assert.match(read(module), /TicoBackgroundPreloader\?\.getJSON/);
  }
});

test('a área pessoal reutiliza os contadores preparados pelo Tico Inteligente', () => {
  const html = read('apps/website/perfil.html');
  const ownProfile = read('apps/website/assets/js/pages/profile-social.js');
  assert.match(html, /background-preloader\.js\?v=20261213-ppp-photo-prefetch/);
  assert.match(ownProfile, /TicoBackgroundPreloader\?\.loadProfileStats/);
  assert.match(ownProfile, /renderProfileViewsSummary\(stats\.views\)/);
  assert.match(ownProfile, /loadProfileStats\(\{ force: true \}\)/);
});

test('comentários dos Stories são pré-carregados pelo Tico Inteligente', () => {
  const html = read('apps/website/buscar.html');
  const cacheModule = read('apps/website/assets/js/core/story-comments-cache.js');
  const preloader = read('apps/website/assets/js/core/background-preloader.js');
  const panel = read('apps/website/assets/js/pages/ticobox-story-comments-panel.js');
  const comments = read('apps/website/assets/js/pages/ticobox-story-comments.js');
  assert.ok(html.indexOf('story-comments-cache.js') < html.indexOf('background-preloader.js'));
  assert.ok(html.indexOf('ticobox-story-comments-panel.js') < html.indexOf('ticobox-story-comments.js'));
  assert.match(preloader, /storyCommentsCache\?\.preload\(stories,/);
  assert.match(preloader, /loadStoryComments/);
  assert.match(preloader, /cacheStoryComments/);
  assert.match(cacheModule, /\/comments/);
  assert.match(cacheModule, /PREFETCH_LIMIT = 6/);
  assert.match(cacheModule, /BATCH_SIZE = 2/);
  assert.match(cacheModule, /CACHE_MAX_AGE_MS = 45 \* 1000/);
  assert.match(preloader, /window\.TICO_SITE_API_BASE \|\| apiBase\(\)/);
  assert.match(panel, /pointermove/);
  assert.match(panel, /pointerup/);
  assert.match(comments, /loadComments/);
  assert.match(comments, /cacheComments/);
});

test('Tico Inteligente pré-carrega telas públicas durante login e cadastro sem chamar APIs privadas', () => {
  for (const page of ['login.html', 'cadastro.html']) {
    const html = read('apps/website/' + page);
    const config = html.indexOf('assets/js/core/api-config.js');
    const cache = html.indexOf('assets/js/core/session-cache.js');
    const preloader = html.indexOf('assets/js/core/background-preloader.js');
    assert.ok(config >= 0, page + ' carrega a configuração da API');
    assert.ok(cache > config, page + ' carrega o cache antes do Tico Inteligente');
    assert.ok(preloader > cache, page + ' carrega o Tico Inteligente');
  }
  const source = read('apps/website/assets/js/core/auth-preloader.js');
  const privatePreloader = read('apps/website/assets/js/core/background-preloader.js');
  assert.match(source, /PAGES = \['perfil\.html', 'buscar\.html', 'ppp\.html', 'ticobox\.html'\]/);
  assert.match(source, /TicoAuthPreloader/);
  assert.match(source, /credentials: 'omit'/);
  assert.match(source, /cache: 'force-cache'/);
  assert.match(privatePreloader, /if \(running \|\| !readToken\(\)/);
});

test('os módulos do pré-carregamento continuam pequenos e independentes', () => {
  for (const relative of [
    'apps/website/assets/js/core/background-preloader.js',
    'apps/website/assets/js/core/auth-preloader.js',
    'apps/website/assets/js/core/ppp-photo-cache.js',
    'apps/website/assets/js/core/story-comments-cache.js',
    'apps/website/assets/js/pages/ticobox-story-comments-panel.js',
    'apps/website/assets/js/core/story-image-cache.js',
    'apps/website/assets/js/pages/ticobox-stories.js',
  ]) {
    const lines = read(relative).split(/\r?\n/).length;
    assert.ok(lines < 400, relative + ' contém ' + lines + ' linhas.');
  }
});
