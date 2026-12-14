'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps/website');
const API = path.join(ROOT, 'apps/api');
const readWebsite = file => fs.readFileSync(path.join(WEBSITE, file), 'utf8');
const readApi = file => fs.readFileSync(path.join(API, file), 'utf8');

test('TicoBox mantém páginas autenticada e pública separadas e sem scripts inline', () => {
  const dashboard = readWebsite('ticobox.html');
  const publicPage = readWebsite('perguntas.html');

  assert.match(dashboard, /auth-pending\.js/);
  assert.match(dashboard, /auth-guard\.js/);
  assert.match(dashboard, /ticobox\.js/);
  assert.match(dashboard, /ticobox-stories-manager\.js/);
  assert.match(dashboard, /id="ticobox-question-list"/);
  assert.match(dashboard, /id="ticobox-text-form"/);
  assert.match(dashboard, /id="ticobox-photo-form"/);
  assert.match(dashboard, /id="ticobox-own-stories-list"/);

  assert.doesNotMatch(publicPage, /auth-guard\.js|auth-pending\.js/);
  assert.match(publicPage, /id="ticobox-public-form"/);
  assert.match(publicPage, /id="ticobox-public-question"/);
  assert.match(publicPage, /name="website"/);
  assert.match(publicPage, /assets\/css\/shared\/profile-avatar\.css/);
  assert.match(publicPage, /profile-avatar\.js[^>]*defer/);
  const publicScript = readWebsite('assets/js/pages/ticobox-public.js');
  assert.match(publicScript, /data\.profile\.profileId/);
  assert.match(publicScript, /data\.profile\.avatarVersion/);
  assert.match(publicScript, /TicoProfileAvatar\?\.render/);

  for (const html of [dashboard, publicPage]) {
    assert.doesNotMatch(html, /<script\b(?![^>]*\bsrc\s*=)[^>]*>/i);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  }
});

test('TicoBox aceita somente texto, foto e cartão de pergunta nos Stories', () => {
  const model = readApi('src/models/TicoBoxStory.js');
  const routes = [
    'src/routes/api.ticobox-stories.js',
    'src/routes/api.ticobox-story-comments.js',
    'src/routes/api.ticobox-story-music.js',
    'src/routes/api.ticobox-story-insights.js',
    'src/routes/api.ticobox-public.js',
    'src/routes/api.ticobox.js',
  ].map(readApi).join('\n');
  const mainApi = readApi('src/routes/api.js');
  const dashboard = readWebsite('ticobox.html');
  const viewer = readWebsite('assets/js/pages/ticobox-stories.js');
  const comments = readWebsite('assets/js/pages/ticobox-story-comments.js');
  const commentsCss = readWebsite('assets/css/pages/ticobox-story-comments.css');

  assert.match(model, /enum: \['text', 'photo', 'question'\]/);
  assert.match(model, /comments: \{ type: \[commentSchema\], default: \[\] \}/);
  assert.match(routes, /router\.get\('\/stories\/:id\/comments'/);
  assert.match(routes, /router\.post\('\/stories\/:id\/comments'/);
  assert.match(comments, /searchProfiles/);
  assert.match(model, /likes: \{ type: \[String\], default: \[\] \}/);
  assert.match(model, /views: \{ type: \[String\], default: \[\] \}/);
  assert.match(routes, /router\.post\('\/stories\/:id\/like'/);
  assert.match(routes, /likedByMe/);
  assert.match(routes, /\/stories\/text/);
  assert.match(routes, /\/stories\/photo/);
  assert.match(routes, /\/stories\/question\/:id/);
  assert.match(dashboard, /Story de texto/);
  assert.match(dashboard, /Story com foto/);
  assert.match(viewer, /story\.type === 'question'/);
  assert.doesNotMatch(routes + dashboard + viewer, /video|voice|reel/i);
});

test('infraestrutura musical permanece no backend, mas sem integração no frontend', () => {
  const frontend = [
    readWebsite('ticobox.html'),
    readWebsite('buscar.html'),
    readWebsite('assets/js/pages/ticobox.js'),
    readWebsite('assets/js/pages/ticobox-stories-manager.js'),
    readWebsite('assets/js/pages/ticobox-stories.js'),
  ].join('\n');
  const route = readApi('src/routes/api.ticobox-stories.js');
  const musicRoutes = readApi('src/routes/api.ticobox-story-music.js');
  const model = readApi('src/models/TicoBoxStory.js');
  const musicContract = readApi('src/services/ticobox-story-music.js');
  const musicLibrary = readApi('src/services/ticobox-music-library.js');
  const viewer = readWebsite('assets/js/pages/ticobox-stories.js');

  assert.doesNotMatch(frontend, /TicoBoxMusicPicker|ticobox-music|musicTrackId|musicStartSeconds|music\/catalog|X-TicoBox-Music|TicoStoryPlayback|fetchMusicPreview/i);
  assert.ok(!fs.existsSync(path.join(WEBSITE, 'assets/js/pages/ticobox-music-picker.js')));
  assert.ok(!fs.existsSync(path.join(WEBSITE, 'assets/js/pages/ticobox-story-playback.js')));
  assert.ok(!fs.existsSync(path.join(WEBSITE, 'assets/css/pages/ticobox-music.css')));
  assert.match(viewer, /function startStoryTimer/);
  assert.match(viewer, /Math\.min\(10/);

  assert.ok(model.includes('musicTrackId: { type: String'));
  assert.ok(model.includes('musicStartSeconds: { type: Number'));
  assert.ok(musicRoutes.includes("router.get('/stories/music/catalog'"));
  assert.ok(musicRoutes.includes("router.get('/stories/music/:trackId/preview'"));
  assert.ok(route.includes('durationSeconds: STORY_MAX_SECONDS'));
  assert.ok(musicContract.includes('parseStoryMusicTrackId'));
  assert.ok(musicLibrary.includes('musicStartSeconds'));
  assert.ok(musicLibrary.includes('Cache'));
  assert.ok(musicLibrary.includes("'-t', String(STORY_MAX_SECONDS)"));
});

test('imagens TicoBox têm limite validado no navegador e novamente no servidor', () => {
  const store = readApi('src/services/ticobox-store.js');
  const manager = readWebsite('assets/js/pages/ticobox-stories-manager.js');
  const route = readApi('src/routes/api.ticobox-stories.js');

  assert.match(store, /MAX_IMAGE_BYTES = 5 \* 1024 \* 1024/);
  assert.match(store, /MAX_IMAGE_DIMENSION = 4096/);
  assert.match(store, /sharp\(buffer/);
  assert.match(store, /\.webp\(\{ quality: 82/);
  assert.match(manager, /file\.size > 5 \* 1024 \* 1024/);
  assert.match(route, /express\.raw\(\{ type: 'image\/\*', limit: '5mb' \}\)/);
  assert.match(store, /'image\/jpeg', 'image\/png', 'image\/webp'/);
});

test('os dados TicoBox usam conexão independente Social-Tico e bucket dedicado', () => {
  const store = readApi('src/services/ticobox-store.js');
  const avatarStore = readApi('src/services/profile-avatar-store.js');
  const routes = readApi('src/routes/api.js');
  const models = [
    'TicoBoxQuestion.js',
    'TicoBoxStory.js',
    'TicoBoxSettings.js',
    'TicoBoxReport.js',
  ].map(file => readApi('src/models/' + file)).join('\n');

  assert.match(avatarStore, /DATABASE_NAME = 'social_tico'/);
  assert.match(avatarStore, /process\.env\.MONGODB_SOCIAL_URI/);
  assert.match(avatarStore, /getNamedBucket/);
  assert.match(store, /DATABASE_NAME = 'social_tico'/);
  assert.match(store, /BUCKET_NAME = 'ticoStories'/);
  assert.match(store, /profileAvatarStore\.getConnection\(\)/);
  assert.match(models, /connection\.model\('TicoBox/);
  assert.ok(routes.includes("router.use('/ticobox', createTicoBoxRouter("));
  assert.doesNotMatch(store + avatarStore, /MONGO_URI/);
});

test('perguntas anônimas não persistem identificadores do remetente', () => {
  const publicRoute = readApi('src/routes/api.ticobox-public.js');
  const questionModel = readApi('src/models/TicoBoxQuestion.js');
  const testFile = readApi('src/routes/api.ticobox.test.js');

  assert.match(publicRoute, /Anonimato estrutural/);
  assert.match(publicRoute, /ownerId: user\.idWhatsApp,\s*text,\s*status: 'new'/);
  assert.doesNotMatch(questionModel, /senderId|senderIp|userAgent|referrer/);
  assert.match(testFile, /sem identidade do remetente/);
});

test('módulos de frontend e backend TicoBox permanecem organizados em arquivos pequenos', () => {
  const files = [
    'assets/js/pages/ticobox.js',
    'assets/js/pages/ticobox-stories-manager.js',
    'assets/js/pages/ticobox-public.js',
    'assets/js/pages/ticobox-stories.js',
    'assets/js/pages/ticobox-story-likes.js',
    'assets/js/pages/ticobox-story-comments.js',
    'assets/js/pages/ticobox-story-comments-panel.js',
    'assets/js/pages/ticobox-story-insights.js',
    'assets/js/pages/ticobox-story-gestures.js',
    'assets/js/pages/social-updates.js',
    'assets/css/pages/ticobox.css',
    'assets/css/pages/ticobox-public.css',
    'assets/css/pages/ticobox-stories.css',
    'assets/css/pages/ticobox-story-actions.css',
    'assets/css/pages/ticobox-story-comments.css',
    'assets/css/pages/ticobox-story-insights.css',
  ];
  for (const file of files) {
    const lines = readWebsite(file).split(/\r?\n/).length;
    assert.ok(lines <= 400, file + ' contém ' + lines + ' linhas.');
  }

  for (const file of [
    'src/routes/api.ticobox.js',
    'src/routes/api.ticobox-stories.js',
    'src/routes/api.ticobox-story-music.js',
    'src/routes/api.ticobox-story-insights.js',
    'src/routes/api.ticobox-public.js',
    'src/services/ticobox-story-music.js',
    'src/services/ticobox-music-library.js',
    'src/services/ticobox-store.js',
  ]) {
    const lines = readApi(file).split(/\r?\n/).length;
    assert.ok(lines <= 400, file + ' contém ' + lines + ' linhas.');
  }
});

test('TicoBox está integrado ao perfil, à navegação social e ao build estático', () => {
  const profile = readWebsite('perfil.html');
  const search = readWebsite('buscar.html');
  const build = fs.readFileSync(path.join(ROOT, 'tools/build-site.cjs'), 'utf8');
  const manager = readWebsite('assets/js/pages/ticobox.js');
  const stories = readWebsite('assets/js/pages/ticobox-stories.js');
  const storyLikes = readWebsite('assets/js/pages/ticobox-story-likes.js');
  const storiesCss = readWebsite('assets/css/pages/ticobox-stories.css');
  const storyActionsCss = readWebsite('assets/css/pages/ticobox-story-actions.css');
  const deleteDialog = readWebsite('assets/js/pages/ticobox-story-delete-dialog.js');
  const comments = readWebsite('assets/js/pages/ticobox-story-comments.js');
  const commentsPanel = readWebsite('assets/js/pages/ticobox-story-comments-panel.js');
  const commentsCache = readWebsite('assets/js/core/tico-inteligente.js');
  const commentsCss = readWebsite('assets/css/pages/ticobox-story-comments.css');
  const commentsApi = readApi('src/routes/api.ticobox-story-comments.js');

  assert.match(profile, /<div class="profile-avatar-wrap">\s*<div class="avatar profile-avatar" id="avatar-iniciais" aria-hidden="true">-<\/div>\s*<a class="profile-ticobox-trigger" href="ticobox\.html" aria-label="Abrir TicoBox"/);
  assert.match(profile, /profile-ticobox-trigger[^>]*>[\s\S]*?<span aria-hidden="true">\+<\/span>/);
  const profileCss = readWebsite('assets/css/pages/profile-social-own.css');
  const tiktokCss = readWebsite('assets/css/pages/profile-own-tiktok.css');
  const mobileCss = readWebsite('assets/css/pages/profile-own-mobile.css');
  assert.match(tiktokCss, /profile-social-main\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*210px minmax\(0, 1fr\)/);
  assert.match(tiktokCss, /profile-avatar-wrap\s*\{[\s\S]*?width:\s*210px;[\s\S]*?height:\s*210px/);
  assert.match(tiktokCss, /profile-social-hero \.profile-avatar\s*\{[\s\S]*?width:\s*100%;[\s\S]*?height:\s*100%/);
  assert.match(profileCss, /\.profile-avatar-wrap\s*\{\s*position:\s*relative/);
  assert.match(profileCss, /\.profile-ticobox-trigger\s*\{\s*position:\s*absolute;\s*top:\s*auto;\s*right:\s*15px;\s*bottom:\s*15px/);
  assert.match(tiktokCss, /profile-ticobox-trigger\s*\{\s*right:\s*6px;\s*bottom:\s*6px/);
  assert.match(tiktokCss, /profile-ticobox-trigger\s*\{\s*right:\s*0;\s*bottom:\s*0/);
  assert.match(tiktokCss, /profile-ticobox-trigger\s*\{\s*right:\s*-4px;\s*bottom:\s*-4px/);
  assert.match(tiktokCss, /grid-template-columns:\s*150px minmax\(0, 1fr\)/);
  assert.match(mobileCss, /profile-social-hero \.profile-avatar-wrap/);
  assert.match(mobileCss, /grid-template-columns:\s*76px minmax\(0, 1fr\)/);
  assert.match(search, /social-updates-people/);
  assert.match(search, /social-updates-chooser/);
  assert.match(search, /ticobox-story-overlay/);
  assert.match(search, /<section id="ticobox-story-viewer" class="ticobox-story-viewer"/);
  assert.match(search, /id="ticobox-story-viewer-avatar-link"/);
  assert.match(search, /id="ticobox-story-viewer-name-link"/);
  assert.match(stories, /function profileUrl\(profile\)/);
  assert.match(stories, /usuario\.html\?id=/);
  assert.match(stories, /usuario\.html\?u=/);
  assert.match(stories, /ticobox-story-viewer-avatar-link/);
  assert.match(stories, /ticobox-story-viewer-name-link/);
  assert.match(stories, /\$\('ticobox-story-viewer'\)\?\.focus\(\)/);
  for (const id of [
    'ticobox-story-menu-toggle', 'ticobox-story-menu', 'ticobox-story-close',
    'ticobox-story-report-form', 'ticobox-story-report-reason', 'ticobox-story-feedback',
    'ticobox-story-like-wrap', 'ticobox-story-like', 'ticobox-story-like-label', 'ticobox-story-like-count',
    'ticobox-story-comments-open', 'ticobox-story-comments-count', 'ticobox-story-comments-panel',
    'ticobox-story-comments-dismiss', 'ticobox-story-comments-list', 'ticobox-story-comments-form', 'ticobox-story-comments-input',
    'ticobox-story-comments-send', 'ticobox-story-comments-suggestions',
  ]) assert.ok(search.includes('id="' + id + '"'), 'ação ausente no visualizador: ' + id);
  assert.ok(search.includes('ticobox-story-actions.css?v=20261213-story-delete-dialog'));
  const storyMarkupStart = search.indexOf('<section id="ticobox-story-viewer"');
  const storyMarkupEnd = search.indexOf('<script src="assets/js/pages/ticobox-story-likes.js');
  const storyMarkup = search.slice(storyMarkupStart, storyMarkupEnd);
  const badEncodingMarkers = [0x00C3, 0x00C2, 0x00E2, 0xFFFD].map(code => String.fromCharCode(code));
  assert.ok(storyMarkup.includes('Adicionar coment'));
  assert.ok(storyMarkup.includes('Visualiza'));
  assert.ok(comments.includes('Carregando coment'));
  assert.ok(commentsApi.includes('Escreva um coment'));
  for (const marker of badEncodingMarkers) {
    assert.equal(storyMarkup.includes(marker), false, 'Story markup contains corrupted text.');
    assert.equal(comments.includes(marker), false, 'Story comments script contains corrupted text.');
    assert.equal(commentsApi.includes(marker), false, 'Story comments API contains corrupted text.');
  }
  assert.ok(search.includes('ticobox-story-comments.css?v=20261213-story-comments-window-drag'));
  assert.ok(search.includes('ticobox-story-comments-panel.js?v=20261213-story-comments-window-drag'));
  assert.ok(search.includes('ticobox-story-comments.js?v=20261213-story-comment-profile-links'));
  assert.ok(search.indexOf('tico-inteligente.js') < search.indexOf('ticobox-stories.js'));
  assert.ok(!search.includes('story-comments-cache.js'));
  assert.ok(!search.includes('background-preloader.js'));
  assert.ok(search.indexOf('ticobox-story-comments-panel.js') < search.indexOf('ticobox-story-comments.js'));
  assert.match(comments, /TicoStoryCommentsPanel\?\.bind/);
  assert.match(comments, /function profileUrl\(profile\)/);
  assert.match(comments, /usuario\.html\?id=/);
  assert.match(comments, /usuario\.html\?u=/);
  assert.match(comments, /ticobox-story-comment-avatar-link/);
  assert.match(comments, /ticobox-story-comment-profile-link/);
  assert.match(commentsApi, /profileId: author\?\.uid \|\| null/);
  assert.match(commentsCss, /\.ticobox-story-comment-avatar-link/);
  assert.match(commentsCss, /\.ticobox-story-comment-profile-link/);
  assert.match(commentsPanel, /pointermove/);
  assert.match(commentsPanel, /panel\.querySelector\('\.ticobox-story-comments-heading'\)/);
  assert.match(commentsPanel, /event\.target\.closest\?\.\('button, a, input, textarea, select, \[role="button"\]'\)/);
  assert.match(commentsPanel, /panel\.style\.transform = 'translate3d\(0,' \+ offset \+ 'px,0\)'/);
  assert.match(commentsCss, /\.ticobox-story-comments-heading\s*\{[^}]*cursor:\s*grab/s);
  assert.match(commentsPanel, /panel\.classList\.add\('is-expanded'\)/);
  assert.match(commentsPanel, /ArrowDown/);
  assert.match(commentsCache, /PREFETCH_LIMIT = 6/);
  assert.match(commentsCss, /rgba\(103, 105, 111, \.82\)/);
  assert.match(commentsCss, /\.ticobox-story-comments-form\s*\{[^}]*border:\s*0;\s*background:\s*transparent/s);
  assert.match(commentsCss, /\.ticobox-story-comments-field textarea,\s*\.ticobox-story-comments-field textarea:focus\s*\{[^}]*background:\s*transparent !important;[^}]*box-shadow:\s*none !important/s);
  assert.match(commentsCss, /\.ticobox-story-comments-replying\s*\{[^}]*border:\s*0;\s*background:\s*transparent/s);
  assert.match(commentsCss, /ticobox-story-comments-handle::after/);
  assert.match(commentsCss, /ticobox-story-comments-panel\.is-expanded/);
  assert.match(commentsCss, /ticobox-story-comments-panel\.is-closing/);
  assert.ok(search.includes('ticobox-story-insights.css?v=20261212-story-insights-palette'));
  assert.ok(search.includes('ticobox-stories.css?v=20261213-story-profile-links'));
  assert.ok(search.includes('ticobox-stories.js?v=20261213-story-profile-links'));
  assert.ok(search.includes('ticobox-story-likes.js?v=20261213-story-utf8-copy'));
  assert.ok(search.includes('ticobox-story-insights.js?v=20261213-story-utf8-copy'));
  assert.ok(search.includes('ticobox-story-gestures.js?v=20261212-story-gestures'));
  const gestures = readWebsite('assets/js/pages/ticobox-story-gestures.js');
  assert.match(stories, /TicoStoryGestures\?\.init/);
  assert.match(stories, /else return closeViewer\(\)/);
  assert.match(gestures, /tap\.ratio <= 0\.32/);
  assert.match(gestures, /tap\.ratio >= 0\.68/);
  assert.match(gestures, /state\.callbacks\.onLike/);
  assert.match(gestures, /dy <= -105/);
  assert.match(gestures, /translate3d\(0, -110vh, 0\)/);
  assert.ok(storyActionsCss.includes('.ticobox-story-menu-toggle,\n.ticobox-story-close {'));
  assert.ok(storyActionsCss.includes('.ticobox-story-like.is-liked'));
  assert.match(storyLikes, /state\.request\(story\.id\)/);
  assert.match(storyLikes, /wrap\.hidden = !story/);
  assert.match(storyLikes, /button\.disabled = state\.busy \|\| !story \|\| isOwn/);
  assert.match(storyLikes, /isOwn \? 'Seu Story'/);
  assert.match(stories, /TicoStoryLikes\?\.setActive\(story, owner\)/);
  assert.match(stories, /TicoStoryInsights\?\.setActive\(story, owner\)/);
  assert.match(stories, /\/view/);
  const storyInsights = readWebsite('assets/js/pages/ticobox-story-insights.js');
  assert.match(storyInsights, /data-story-insights-filter/);
  const storyInsightsCss = readWebsite('assets/css/pages/ticobox-story-insights.css');
  assert.match(storyInsightsCss, /background: var\(--tico-bg-elevated, #111111\) !important/);
  assert.match(storyInsightsCss, /background: var\(--tico-surface, #171717\) !important/);
  assert.doesNotMatch(storyInsightsCss, /#101318|#1a202a|#354052|#283142|#37445a/);
  assert.match(storyInsightsCss, /opacity: 1 !important/);
  assert.match(storyInsightsCss, /backdrop-filter: none !important/);
  assert.match(storyInsights, /state\.owner\?\.isMine === true/);
  for (const id of ['ticobox-story-insights-toggle', 'ticobox-story-insights-panel',
    'ticobox-story-insights-list', 'ticobox-story-insights-total-views',
    'ticobox-story-insights-total-likes']) {
    assert.ok(search.includes('id="' + id + '"'), 'controle de atividade ausente: ' + id);
  }
  assert.ok(storyActionsCss.includes('border-radius: 50%;'));
  assert.ok(storyActionsCss.includes('backdrop-filter: blur(20px) saturate(185%);'));
  assert.match(search, /data-story-action="share"/);
  assert.match(search, /data-story-action="delete"/);
  assert.match(search, /data-story-action="report"/);
  assert.match(search, /<dialog id="ticobox-story-delete-dialog"/);
  assert.match(search, /id="ticobox-story-delete-title"/);
  assert.match(search, /id="ticobox-story-delete-cancel"/);
  assert.match(stories, /await window\.TicoStoryDeleteDialog\?\.confirm\?\.\(\)/);
  assert.match(deleteDialog, /window\.TicoStoryDeleteDialog = \{ init, confirm \}/);
  assert.match(deleteDialog, /dialog\.showModal\(\)/);
  assert.ok(search.includes('ticobox-story-delete-dialog.js?v=20261213-story-delete-dialog'));
  assert.doesNotMatch(stories, /window\.confirm\(['"]Deseja excluir este Story/);
  assert.match(stories, /method: 'DELETE'/);
  assert.match(storyActionsCss, /\.ticobox-story-delete-dialog::backdrop/);
  assert.match(storyActionsCss, /\.ticobox-story-delete-primary/);
  assert.ok(search.includes('ticobox-story-actions.css?v=20261213-story-delete-dialog'));
  assert.ok(search.includes('ticobox-stories.js?v=20261213-story-profile-links'));
  assert.match(search, /ticobox-stories\.js/);
  assert.match(search, /social-updates\.js/);
  const updatesStart = search.indexOf('<section class="social-updates-panel"');
  const peopleStart = search.indexOf('id="social-updates-people"', updatesStart);
  const searchPanelStart = search.indexOf('<section class="profile-search-panel"', peopleStart);
  assert.ok(updatesStart >= 0 && peopleStart > updatesStart && searchPanelStart > peopleStart,
    'a faixa única de avatares deve ficar antes da busca.');
  assert.equal((search.match(/class="social-updates-panel"/g) || []).length, 1);
  assert.doesNotMatch(search, /ticobox-story-strip|notes-strip/);
  assert.match(storiesCss, /\.social-updates-panel\s*\{[^}]*border:[^;]+;[^}]*border-radius:/s);
  assert.match(storiesCss, /\.social-updates-people\s*\{[^}]*display:\s*flex/);
  assert.match(storiesCss, /\.social-updates-chooser\s*\{[^}]*position:\s*fixed/);
  assert.match(storiesCss, /\.social-updates-note-bubble\s*\{/);
  assert.match(storiesCss, /\.social-updates-person\.has-story \.social-updates-visual::before/);
  const updatesJs = readWebsite('assets/js/pages/social-updates.js');
  assert.match(updatesJs, /social-updates-note-bubble/);
  assert.match(updatesJs, /bubble\.textContent = noteText/);
  assert.match(updatesJs, /identityKey/);
  assert.match(updatesJs, /TicoBoxStories\?\.openFor/);
  assert.match(updatesJs, /TicoProfileNotes\?\.openById/);
  assert.match(storiesCss, /@media \(max-width: 600px\)[\s\S]*?\.ticobox-story-nav \{ display: none; \}/);
  assert.match(storiesCss, /@media \(max-width: 600px\)\s*\{\s*\.social-updates-panel/);
  assert.match(build, /'ticobox\.html', 'perguntas\.html'/);
  assert.match(manager, /\/ticobox\/inbox/);
  assert.match(stories, /ticobox-story-progress/);
  assert.match(stories, /ownerName = String\(owner\.name \|\| owner\.displayName \|\| owner\.username/);
  assert.match(stories, /TicoInteligente\?\.renderProfileAvatar/);
  assert.match(stories, /navigator\.share/);
  assert.match(stories, /method: 'DELETE'/);
  assert.match(stories, /\/report/);
  assert.match(readApi('src/routes/api.ticobox-stories.js'), /router\.post\('\/stories\/:id\/report'/);
  assert.match(readApi('src/models/TicoBoxReport.js'), /targetType: \{ type: String, enum: \['question', 'story'\]/);
});
