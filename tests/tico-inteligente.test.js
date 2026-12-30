'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const core = 'apps/website/assets/js/core/';

test('as páginas usam o Tico Inteligente como única entrada para caches de dados e mídia', () => {
  const pages = ['index.html', 'buscar.html', 'perfil.html', 'ticobox.html', 'usuario.html', 'ppp.html'];
  for (const page of pages) {
    const html = read('apps/website/' + page);
    const session = html.indexOf('assets/js/core/session-cache.js');
    const intelligent = html.indexOf('assets/js/core/tico-inteligente.js');
    assert.ok(session >= 0, page + ' carrega o cache genérico de sessão');
    assert.ok(intelligent > session, page + ' carrega Tico Inteligente após o cache de sessão');
    for (const legacy of ['story-image-cache.js', 'story-comments-cache.js', 'ppp-photo-cache.js', 'background-preloader.js']) {
      assert.equal(html.includes(legacy), false, page + ' não deve carregar o módulo interno ' + legacy);
    }
  }
});

test('Tico Inteligente centraliza JSON, perfil autenticado, estatísticas e preloads', () => {
  const source = read(core + 'tico-inteligente.js');
  for (const endpoint of [
    '/ticobox/stories/feed', '/user/notes/feed', '/user/notes/replies',
    '/user/notifications', '/user/follow-requests', '/user/social/me',
    '/user/profile-views', '/ppp', '/ticobox/me', '/ticobox/inbox?view=active',
  ]) assert.ok(source.includes(endpoint), 'endpoint preparado: ' + endpoint);

  assert.match(source, /window\.TicoInteligente = Object\.freeze/);
  assert.match(source, /getJSON,/);
  assert.match(source, /getUserProfile,/);
  assert.match(source, /getAccountIdentity,/);
  assert.match(source, /function accountIdentity\(/);
  assert.match(source, /function getAccountIdentity\(/);
  assert.match(source, /avatarUrlVersion/);
  assert.match(source, /void preloadAvatar\(\{[\s\S]*?\}, 'high'\)/);
  assert.match(source, /TICO_USER_PROFILE_PROMISE/);
  assert.match(source, /cacheWrite\('profile-me'/);
  assert.match(source, /TicoProfileAvatar\.url/);
  assert.match(source, /loadProfileStats/);
  assert.match(source, /function safeProfileCount\(/);
  assert.match(source, /function createProfileCounters\(/);
  assert.match(source, /following: safeProfileCount\(social\?\.followingCount\)/);
  assert.match(source, /followers: safeProfileCount\(social\?\.followersCount\)/);
  assert.match(source, /views: safeProfileCount\(views\?\.total\)/);
  assert.match(source, /requests: safeProfileCount\(social\?\.pendingCount\)/);
  assert.match(source, /getProfileCounters,/);
  assert.match(source, /loadProfileCounters,/);
  assert.match(source, /function getProfileCounters\(/);
  assert.match(source, /async function loadProfileCounters\(/);
  assert.match(source, /loadPPPStats/);
  assert.match(source, /getPPPStats/);
  assert.match(source, /cacheWrite\('ppp-summary', stats, pppCacheScope\(\)\)/);
  assert.match(source, /function normalizePPPProfile\(/);
  assert.match(source, /function createPPPPersonalArea\(/);
  assert.match(source, /Cadastro único por número de WhatsApp/);
  assert.match(source, /Um perfil em toda a Rede PPP/);
  assert.match(source, /Conexões recíprocas/);
  assert.match(source, /Separação no servidor/);
  assert.match(source, /loadPPPPersonalArea,/);
  assert.match(source, /getPPPPersonalArea,/);
  assert.match(source, /cachePPPMatches,/);
  assert.match(source, /ageIsSelfDeclared/);
  assert.match(source, /contactRequiresMutualAdultMatch/);
  assert.match(source, /profileScope/);
  assert.match(source, /requestIdleCallback/);
  assert.match(source, /saveData/);
  assert.match(source, /effectiveType/);
  assert.match(source, /90 \* 1000/);
  assert.match(source, /if \(running \|\| !readToken\(\)/);
  assert.match(source, /credentials: 'omit'/);
});

test('Tico Inteligente incorpora os caches de foto PPP, Stories e comentários', () => {
  const source = read(core + 'tico-inteligente.js');
  const pppPage = read('apps/website/assets/js/pages/ppp.js');
  const storyPage = read('apps/website/assets/js/pages/ticobox-stories.js');

  assert.match(source, /function createStoryImageCache\(/);
  assert.match(source, /function createPPPPhotoCache\(/);
  assert.match(source, /function createStoryCommentsCache\(/);
  assert.match(source, /CACHE_TTL_MS = 10 \* 60 \* 1000/);
  assert.match(source, /CACHE_MAX_AGE_MS = 45 \* 1000/);
  assert.match(source, /PREFETCH_LIMIT = 6/);
  assert.match(source, /BATCH_SIZE = 2/);
  assert.match(source, /loadPPPPhoto: \(code, options\) => pppPhotoCache\?\.load\(code, options\)/);
  assert.match(source, /loadStoryImage: \(\.\.\.args\) => storyImageCache\?\.load\(\.\.\.args\)/);
  assert.match(source, /releaseStoryImage: \(\.\.\.args\) => storyImageCache\?\.release\(\.\.\.args\)/);
  assert.match(source, /removeStoryImage: \(\.\.\.args\) => storyImageCache\?\.remove\(\.\.\.args\)/);
  assert.match(source, /storyCommentsCache\?\.preload\(stories,/);
  assert.match(source, /loadStoryComments: \(\.\.\.args\) => storyCommentsCache\?\.load\(\.\.\.args\)/);
  assert.match(source, /cacheStoryComments: \(\.\.\.args\) => storyCommentsCache\?\.save\(\.\.\.args\)/);
  assert.match(pppPage, /TicoInteligente\?\.loadPPPPhoto/);
  assert.match(storyPage, /TicoInteligente\.loadStoryImage/);
  assert.match(storyPage, /TicoInteligente\?\.releaseStoryImage/);
  assert.match(storyPage, /TicoInteligente\?\.removeStoryImage/);
  assert.doesNotMatch(pppPage + storyPage, /TicoBackgroundPreloader|TicoStoryImageCache/);
});

test('as áreas sociais reutilizam a mesma camada central em vez de duplicar chamadas', () => {
  const modules = [
    'apps/website/assets/js/pages/ticobox-stories.js',
    'apps/website/assets/js/pages/ticobox-stories-manager.js',
    'apps/website/assets/js/pages/profile-notes.js',
    'apps/website/assets/js/pages/profile-social.js',
    'apps/website/assets/js/pages/social-profile-updates.js',
    'apps/website/assets/js/pages/ticobox.js',
    'apps/website/assets/js/core/notifications.js',
    'apps/website/assets/js/ppp/ppp-state.js',
  ];
  for (const module of modules) {
    const source = read(module);
    assert.match(source, /TicoInteligente/, module + ' deve usar o módulo central');
    assert.doesNotMatch(source, /TicoBackgroundPreloader/, module + ' não deve usar a interface antiga');
  }
  assert.match(read('apps/website/assets/js/core/notifications.js'), /TicoInteligente\?\.getAccountIdentity/);
  assert.match(read('apps/website/assets/js/core/notifications.js'), /profile\.avatarUrl/);
  assert.match(read('apps/website/assets/js/core/notifications.js'), /accountUsername\.textContent = username \? '@' \+ username : 'Conta Tico Bot'/);
});

test('a área pessoal reutiliza os contadores preparados pelo Tico Inteligente', () => {
  const html = read('apps/website/perfil.html');
  const ownProfile = read('apps/website/assets/js/pages/profile-social.js');
  assert.match(html, /tico-inteligente\.js\?v=20261229-public-messages/);
  assert.match(ownProfile, /TicoInteligente\?\.loadProfileStats/);
  assert.match(ownProfile, /renderProfileCounters\(stats\.counters/);
  assert.match(ownProfile, /loadProfileCounters\(\{ force: true \}\)/);
});

test('comentários de Stories são preparados e servidos pela camada central', () => {
  const html = read('apps/website/buscar.html');
  const source = read(core + 'tico-inteligente.js');
  const panel = read('apps/website/assets/js/pages/ticobox-story-comments-panel.js');
  const comments = read('apps/website/assets/js/pages/ticobox-story-comments.js');
  const storyPage = read('apps/website/assets/js/pages/ticobox-stories.js');

  assert.match(html, /tico-inteligente\.js\?v=20261229-public-messages/);
  assert.doesNotMatch(html, /story-comments-cache\.js|background-preloader\.js/);
  assert.match(source, /storyCommentsCache\?\.preload\(stories,/);
  assert.match(source, /loadStoryComments/);
  assert.match(source, /cacheStoryComments/);
  assert.match(source, /preloadStoryCommentAvatars/);
  assert.match(source, /function profileCandidates\(/);
  assert.match(source, /function renderProfileAvatar\(/);
  assert.match(source, /preloadAuthors: preloadStoryCommentAvatars/);
  assert.match(source, /preloadProfileAvatars,/);
  assert.match(source, /renderProfileAvatar,/);
  assert.match(comments, /preloadStoryCommentAvatars/);
  assert.match(comments, /preloadProfileAvatars/);
  assert.match(comments, /TicoInteligente\?\.renderProfileAvatar/);
  assert.match(storyPage, /TicoInteligente\?\.renderProfileAvatar/);
  assert.match(source, /\/comments/);
  assert.match(panel, /pointermove/);
  assert.match(panel, /pointerup/);
  assert.match(comments, /loadComments/);
  assert.match(comments, /cacheComments/);
});

test('Tico Inteligente e o pré-carregador de páginas públicas permanecem separados', () => {
  for (const page of ['login.html', 'cadastro.html']) {
    const html = read('apps/website/' + page);
    const config = html.indexOf('assets/js/core/api-config.js');
    const cache = html.indexOf('assets/js/core/session-cache.js');
    const intelligent = html.indexOf('assets/js/core/tico-inteligente.js');
    const publicPreloader = html.indexOf('assets/js/core/auth-preloader.js');
    assert.ok(config >= 0, page + ' carrega a configuração da API');
    assert.ok(cache > config, page + ' carrega o cache antes do Tico Inteligente');
    assert.ok(intelligent > cache, page + ' carrega Tico Inteligente');
    assert.ok(publicPreloader > intelligent, page + ' carrega o pré-carregador de páginas por último');
  }
  const source = read(core + 'auth-preloader.js');
  const intelligent = read(core + 'tico-inteligente.js');
  assert.match(source, /PAGES = \['perfil\.html', 'buscar\.html', 'ppp\.html', 'ticobox\.html'\]/);
  assert.match(source, /TicoAuthPreloader/);
  assert.match(source, /credentials: 'omit'/);
  assert.match(source, /cache: 'force-cache'/);
  assert.match(intelligent, /if \(running \|\| !readToken\(\)/);
});

test('Tico Inteligente tem uma fachada central e os utilitários genéricos continuam independentes', () => {
  const source = read(core + 'tico-inteligente.js');
  assert.ok(source.split(/\r?\n/).length < 1000, 'o serviço central permanece abaixo de mil linhas');
  assert.ok(fs.existsSync(path.join(root, 'apps/website/assets/js/core/session-cache.js')));
  assert.ok(fs.existsSync(path.join(root, 'apps/website/assets/js/core/profile-avatar.js')));
  for (const legacy of ['background-preloader.js', 'ppp-photo-cache.js', 'story-comments-cache.js', 'story-image-cache.js']) {
    assert.equal(fs.existsSync(path.join(root, 'apps/website/assets/js/core/' + legacy)), false);
  }
});

test('novas páginas usam os módulos existentes com pré-carregamento leve, apenas para sessão confirmada',()=>{
  const pages=['tico.html','funcionalidades.html','comandos.html','planos.html','novidades.html','experimentar.html','status.html','contratar.html','assinaturas.html','suporte.html','grupos.html','recuperar.html'];
  for(const page of pages){
    const html=read('apps/website/'+page);
    assert.match(html,/data-tico-preload="account"/,page);
    assert.ok(html.indexOf('session-cache.js')<html.indexOf('tico-inteligente.js'),page);
    assert.ok(html.indexOf('profile-avatar.js')<html.indexOf('tico-inteligente.js'),page);
    assert.ok(html.indexOf('tico-inteligente.js')<html.indexOf('floating-nav.js'),page);
  }
  assert.doesNotMatch(read('apps/website/perguntas.html'),/tico-inteligente\.js/);
  const source=read(core+'tico-inteligente.js');
  assert.match(source,/accountOnly/);
  assert.match(source,/getAccountIdentity\(\),loadNotifications\(\)/);
  assert.match(source,/!window\.TICO_AUTH_STATE\?\.member/);
  assert.match(source,/readToken\(\) !== token/);
  assert.match(read('apps/website/assets/js/pages/profile-search.js'),/TicoInteligente\?\.preloadProfileAvatars/);
});
