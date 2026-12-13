'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const website = path.join(root, 'apps', 'website');

function read(relative) {
  return fs.readFileSync(path.join(website, relative), 'utf8');
}

test('perfil social público tem página própria, ligação ao Ranking e estados de privacidade', () => {
  const html = read('usuario.html');
  const js = read('assets/js/pages/social-profile.js');
  const css = read('assets/css/pages/social-profile.css');
  const rankingHtml = read('index.html');
  const rankingView = read('assets/js/ranking/ranking-view.js');

  for (const id of [
    'social-profile-card', 'social-name', 'social-username', 'social-bio',
    'social-followers', 'social-following', 'social-follow-action', 'social-share-profile',
    'social-private-lock', 'social-profile-details', 'connections-overlay',
  ]) assert.ok(html.includes('id="' + id + '"'), 'campo ausente: ' + id);

  assert.ok(html.includes('assets/js/pages/social-profile.js'));
  assert.ok(html.includes('social-profile.css'));
  assert.ok(html.includes('social-profile-updates.css'));
  assert.ok(html.includes('id="social-story-link"'));
  assert.ok(html.includes('id="social-note-bubble"'));
  assert.match(js, /\/user\/profile\//);
  assert.match(js, /\/user\/follow\//);
  assert.match(js, /profilePrivate/);
  assert.match(js, /followStatus/);
  assert.match(js, /params\.get\('id'\)/);
  assert.match(js, /navigator\.clipboard/);
  assert.match(js, /profileShareUrl/);
  assert.match(js, /Compartilhar perfil/);
  assert.match(js, /profileId/);
  assert.match(rankingHtml, /id="modal-open-profile"/);
  assert.match(rankingView, /usuario\.html\?/);
  assert.match(rankingView, /user\.profileId/);
  assert.match(css, /@media\s*\(max-width:\s*600px\)/);
  assert.match(css, /prefers-reduced-motion/);

  assert.ok(fs.readFileSync(path.join(root, 'tools/build-site.cjs'), 'utf8').includes("'usuario.html'"),
    'a página de perfil social deve integrar o build');
});

test('busca de perfis é integrada à navegação e abre apenas perfis públicos identificáveis', () => {
  const html = read('buscar.html');
  const js = read('assets/js/pages/profile-search.js');
  const css = read('assets/css/pages/profile-search.css');
  const navCss = read('assets/css/shared/floating-nav.css');
  const build = fs.readFileSync(path.join(root, 'tools/build-site.cjs'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'apps/api/src/routes/api.js'), 'utf8');

  assert.ok(html.includes('id="profile-search-input"'));
  assert.ok(html.includes('id="profile-search-results"'));
  assert.ok(html.includes('assets/js/pages/profile-search.js'));
  assert.match(js, /\/user\/search\?q=/);
  assert.match(js, /usuario\.html\?/);
  assert.match(js, /AbortController/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(navCss, /min\(520px/);
  assert.ok(build.includes("'buscar.html'"), 'a busca deve integrar o build do site');
  assert.match(api, /router\.get\('\/user\/search'/);
  assert.match(api, /profilePrivate/);

  for (const page of ['index.html', 'perfil.html', 'ppp.html', 'usuario.html', 'Jogos/cassino.html']) {
    assert.match(read(page), /href="(?:\.\.\/)?buscar\.html"/, page + ' deve oferecer a busca na navegação');
  }
});

test('área pessoal permite alternar conta privada e gerir solicitações recebidas', () => {
  const html = read('perfil.html');
  const js = read('assets/js/pages/profile-social.js');
  const css = read('assets/css/pages/profile-pro.css');

  for (const id of [
    'profile-private-toggle', 'profile-private-msg',
    'own-followers-count', 'own-following-count', 'own-pending-count',
  ]) assert.ok(html.includes('id="' + id + '"'), 'campo ausente: ' + id);

  assert.ok(html.includes('assets/js/pages/profile-social.js'));
  assert.match(js, /\/user\/profile-privacy/);
  const notifications = read('assets/js/core/notifications.js');
  assert.match(notifications, /\/user\/follow-requests/);
  assert.match(notifications, /dataset\.identifier/);
  assert.match(css, /social-manager-privacy/);
  assert.match(css, /follow-request-actions/);
});

test('a camada social não usa o telefone como identificador público', () => {
  const page = read('assets/js/pages/social-profile.js');
  const routes = fs.readFileSync(path.join(root, 'apps/api/src/routes/api.js'), 'utf8');
  const routeStart = routes.indexOf("router.get('/user/profile/:username'");
  const routeEnd = routes.indexOf("// POST /api/user/profile/:username/view", routeStart);
  const publicProfileRoute = routes.slice(routeStart, routeEnd);

  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  assert.doesNotMatch(publicProfileRoute, /telefone\s*:/);
  assert.doesNotMatch(publicProfileRoute, /idWhatsApp\s*:/);
  assert.match(publicProfileRoute, /profilePrivate/);
  assert.match(publicProfileRoute, /locked/);
  assert.doesNotMatch(page, /\/user\/telefone/);
});


test('perfil próprio usa cabeçalho social e concentra edições num modal Editar Perfil', () => {
  const html = read('perfil.html');
  const css = read('assets/css/pages/profile-social-own.css') +
    read('assets/css/pages/profile-pro.css') +
    read('assets/css/pages/profile-own-tiktok.css') +
    read('assets/css/pages/profile-own-mobile.css') +
    read('assets/css/pages/profile-own-mobile-layout.css') +
    read('assets/css/pages/profile-own-mobile-topbar.css');
  const modalJs = read('assets/js/pages/profile-edit-modal.js');
  const profileJs = read('assets/js/pages/profile.js');
  const socialJs = read('assets/js/pages/profile-social.js');
  assert.ok(html.includes('assets/css/pages/profile-own-tiktok.css'));
  assert.match(css, /profile-social-hero \.profile-avatar[\s\S]*?border-radius: 50%/);
  const modalStart = html.indexOf('id="profile-edit-overlay"');
  assert.ok(html.includes('id="open-edit-profile"'));
  assert.match(html, /Editar Perfil/);
  const dashboardStart = html.indexOf('<div class="profile-dashboard-grid">', modalStart);
  assert.ok(modalStart >= 0 && dashboardStart > modalStart);
  assert.ok(read('assets/js/core/notifications.js').includes('function renderNotifications(items, requests = [])'));
  const modal = html.slice(modalStart, dashboardStart);
  for (const id of [
    'username-input', 'display-name-input', 'bio-input',
    'mostrar-telefone-publico', 'profile-private-toggle',
    'btn-sair-conta', 'btn-apagar-conta',
  ]) assert.ok(modal.includes('id="' + id + '"'), 'campo deve ficar dentro do modal: ' + id);
  assert.ok(html.includes('id="share-own-profile"'));
  assert.ok(html.includes('id="share-own-profile-status"'));
  assert.ok(html.includes('assets/css/pages/profile-own-mobile.css'));
  assert.ok(html.includes('assets/css/pages/profile-own-mobile-layout.css'));
  assert.ok(html.includes('assets/css/pages/profile-own-mobile-topbar.css'));
  assert.match(css, /\.profile-topbar-label \{\s*display: none;/);
  assert.match(css, /\.profile-notification-toggle > span:not\(\.profile-notification-badge\) \{\s*display: none;/);
  assert.match(css, /\.tico-notification-account-copy \{\s*display: none;/);
  assert.match(css, /\.tico-brand-group \{\s*flex: 0 1 auto;\s*min-width: 0;/);
  assert.match(css, /#painel\.profile-page \{[^}]*width: calc\(100% - 32px\)/);
  assert.match(css, /body\.profile-body \{\s*width: 100%;\s*min-width: 0;[\s\S]*?overflow-x: clip;/);
  assert.match(css, /\.profile-field-action \{\s*align-items: stretch;\s*flex-direction: column;/);
  assert.match(css, /\.rel-info,[\s\S]*?\.pet-info \{\s*min-width: 0;/);
  assert.match(css, /@media \(max-width: 440px\)[\s\S]*?\.profile-social-metrics \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(css, /\.profile-social-actions \{\s*display: flex;[\s\S]*?flex-wrap: wrap;/);
  assert.match(css, /\.profile-edit-trigger,[\s\S]*?min-width: 136px;/);
  assert.doesNotMatch(html, /ver-perfil-publico|Ver perfil p&uacute;blico/i,
    'o botão Ver perfil público deve ser removido');
  assert.doesNotMatch(profileJs, /ver-perfil-publico/,
    'o compartilhamento não deve depender do botão removido');
  assert.match(profileJs, /ownProfilePublicUrl/);
  assert.match(profileJs, /compartilharPerfilProprio/);
  assert.match(profileJs, /navigator\.clipboard/);
  assert.ok(html.includes('id="own-followers-count"'));
  assert.ok(html.includes('id="own-following-count"'));
  assert.ok(html.includes('id="own-pending-count"'));
  assert.ok(html.includes('profile-edit-modal.js'));
  assert.match(modalJs, /event\.key === 'Escape'/);
  assert.match(modalJs, /overlay\.addEventListener\('click'/);
  assert.match(profileJs, /usernameLabel\.textContent/);
  assert.match(socialJs, /profile-privacy-label/);
  assert.match(css, /profile-edit-trigger/);
  assert.match(css, /profile-edit-overlay\[hidden\]/);
});

test('favicon TicoNatal2 é usado em todas as páginas do site', () => {
  const iconPath = path.join(website, 'favicon.png');
  const icon = fs.readFileSync(iconPath);
  assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a',
    'favicon deve ser um PNG válido');
  for (const page of [
    'index.html', 'perfil.html', 'usuario.html', 'buscar.html', 'ppp.html',
    'admin.html', 'login.html', 'cadastro.html', 'recuperar.html',
    'cassino.html', 'corrida.html',
    'Jogos/cassino.html', 'Jogos/corrida.html', 'Jogos/minas.html',
    'Jogos/slots.html', 'Jogos/cara-ou-coroa.html',
  ]) {
    assert.match(read(page), /<link rel="icon" href="(?:\.\.\/)?favicon\.png" type="image\/png" \/>/,
      page + ' deve usar o novo favicon');
  }
  const build = fs.readFileSync(path.join(root, 'tools/build-site.cjs'), 'utf8');
  assert.match(build, /'favicon\.png'/, 'o build deve publicar o favicon PNG');
});

test('controle Mostrar estatísticas fica dentro de Editar Perfil sem mudar o painel e o botão', () => {
  const html = read('perfil.html');
  const css = read('assets/css/pages/profile-own-tiktok.css');
  const headerStart = html.indexOf('profile-social-hero');
  const modalStart = html.indexOf('id="profile-edit-overlay"');
  const togglePosition = html.indexOf('id="toggle-profile-quick-stats"');
  const modalEnd = html.indexOf('class="profile-dashboard-grid"', modalStart);
  const statsPanel = html.indexOf('id="profile-quick-stats"');

  assert.ok(headerStart >= 0 && modalStart > headerStart);
  assert.ok(togglePosition > modalStart && togglePosition < modalEnd,
    'o controle deve estar dentro do modal Editar Perfil');
  assert.doesNotMatch(html.slice(headerStart, modalStart), /toggle-profile-quick-stats/,
    'o controle não deve permanecer no cabeçalho');
  assert.ok(statsPanel > headerStart && statsPanel < modalStart,
    'as estatísticas continuam exibidas no topo do perfil');
  assert.match(html, /profile-quick-stats-setting/);
  assert.match(css, /\.profile-edit-dialog \.profile-quick-stats-controls/);
  assert.match(css, /\.profile-quick-stats-toggle/);
  assert.match(css, /\.profile-edit-trigger,\s*\nbody\.profile-body:not\(\.social-profile-body\) \.profile-share-own-trigger\s*\{\s*min-height: 45px;\s*padding: 0 22px;\s*border-radius: 999px;/,
    'o botão Editar Perfil mantém o estilo TikTok existente');
});

test('global notification center is session-gated across website areas', () => {
  const js = read('assets/js/core/notifications.js');
  const nav = read('assets/js/core/floating-nav.js');
  const css = read('assets/css/shared/notifications.css');
  for (const id of [
    'toggle-notifications', 'notifications-panel', 'notifications-unread-badge',
    'notifications-list', 'notifications-mark-read', 'close-notifications',
    'tico-notification-account',
    'tico-notification-account-avatar', 'tico-notification-account-name',
    'tico-notification-account-username',
  ]) assert.ok(js.includes('id="' + id + '"'), 'campo ausente no componente global: ' + id);

  assert.match(nav, /notifications\.js/);
  assert.match(nav, /publishAuthState\(memberAuthenticated, adminAuthenticated\)/);
  assert.match(js, /state\?\.member === true/);
  assert.ok(js.includes("request('/user/me')"));
  assert.ok(js.includes('TICO_MEDIA_API_BASE'));
  assert.ok(js.includes('/user/avatar/'));
  assert.ok(js.includes('tico-profile-loaded'));
  assert.ok(js.includes('tico-avatar-updated'));
  assert.ok(js.includes('tico-profile-username-updated'));
  assert.match(js, /const username = String\(currentAccount\.username \|\| ''\)/);
  assert.match(js, /accountUsername\.textContent = username \? '@' \+ username : 'Conta Tico Bot'/);
  assert.match(js, /renderAccount\(\{ \.\.\.currentAccount, username: event\.detail\.username \}\)/);
  assert.ok(js.includes('perfil.html'));
  assert.match(read('assets/js/pages/profile.js'), /tico-profile-username-updated/);
  assert.match(js, /payload\?\.tokenType !== 'profile'/);
  assert.match(js, /\/user\/notifications/);
  assert.match(js, /\/user\/notifications\/read/);
  assert.match(js, /event\.key === 'Escape'/);
  assert.match(css, /tico-notifications-anchor--topbar/);
  assert.match(css, /tico-notifications-anchor--floating/);
  assert.match(css, /tico-notification-account/);
  assert.match(css, /tico-notification-account-avatar/);
  assert.match(css, /@media \(max-width: 600px\)/);

  for (const page of ['index.html', 'perfil.html', 'ppp.html', 'buscar.html', 'admin.html', 'login.html', 'cadastro.html', 'recuperar.html', 'usuario.html', 'Jogos/cassino.html', 'Jogos/minas.html', 'Jogos/slots.html', 'Jogos/cara-ou-coroa.html', 'Jogos/corrida.html']) {
    assert.ok(read(page).includes('floating-nav.js'), page + ' deve carregar a navegaÃ§Ã£o comum');
  }
});

test('navegação fixa Buscar na mesma posição e oferece conexões e moderação nos perfis', () => {
  const nav = read('assets/js/core/floating-nav.js');
  const ownHtml = read('perfil.html');
  const ownJs = read('assets/js/pages/profile-social.js');
  const ownCss = read('assets/css/pages/profile-social-own.css') +
    read('assets/css/pages/profile-connections-search.css');
  const profileHtml = read('usuario.html');
  const profileJs = read('assets/js/pages/social-profile.js');
  const profileCss = read('assets/css/pages/social-profile.css');
  const api = fs.readFileSync(path.join(root, 'apps/api/src/routes/api.js'), 'utf8');

  assert.match(nav, /insertBefore\(searchLink, pppLink\)/);
  for (const type of ['followers', 'following', 'requests']) {
    assert.ok(ownHtml.includes('data-own-connections="' + type + '"'));
  }
  for (const id of [
    'own-connections-overlay', 'own-connections-title', 'own-connections-list',
    'own-connections-search-wrap', 'own-connections-search', 'own-connections-search-status',
  ]) {
    assert.ok(ownHtml.includes('id="' + id + '"'));
  }
  assert.ok(ownHtml.includes('assets/css/pages/profile-connections-search.css'));
  assert.match(ownJs, /function normalizeConnectionSearch\(value\)/);
  assert.match(ownJs, /\.normalize\('NFD'\)/);
  assert.match(ownJs, /function filterOwnConnections\(\)/);
  assert.match(ownJs, /own-connections-search'\)\?\.addEventListener\('input', filterOwnConnections\)/);
  assert.match(ownJs, /connection-person/);
  assert.match(ownJs, /Nenhuma pessoa encontrada/);
  assert.match(ownCss, /\.connections-search/);
  assert.match(ownCss, /connections-search-empty/);
  assert.match(ownJs, /\/user\/social\/me\/connections\?type=/);
  assert.match(ownJs, /\/user\/follow-requests/);
  assert.match(ownJs, /data-own-action="unfollow"/);
  assert.match(ownJs, /data-own-action="accept"/);
  assert.match(ownJs, /data-own-action="reject"/);
  assert.match(ownCss, /connection-action-button/);

  for (const id of [
    'social-more-action', 'social-more-menu', 'social-block-action',
    'social-report-open', 'social-report-overlay', 'social-report-form',
  ]) assert.ok(profileHtml.includes('id="' + id + '"'), 'campo ausente: ' + id);
  assert.match(profileJs, /\/user\/block\//);
  assert.match(profileJs, /\/user\/report\//);
  assert.match(profileJs, /submitReport/);
  assert.match(profileJs, /toggleBlock/);
  assert.match(profileCss, /social-more-menu/);
  assert.match(profileCss, /social-report-form/);
  assert.match(api, /router\.get\('\/user\/social\/me\/connections'/);
  assert.match(api, /router\.post\('\/user\/block\//);
  assert.match(api, /router\.post\('\/user\/report\//);
  assert.match(api, /blockStatus/);
});

test('perfil público mostra o Story e a Nota atuais com o mesmo anel e balão da Busca', () => {
  const html = read('usuario.html');
  const script = read('assets/js/pages/social-profile-updates.js');
  const controller = read('assets/js/pages/social-profile.js');
  const css = read('assets/css/pages/social-profile-updates.css');
  assert.match(script, /readFeed\('\/ticobox\/stories\/feed'\)/);
  assert.match(script, /readFeed\('\/user\/notes\/feed'\)/);
  assert.match(script, /matchesProfile\(group\.owner, profile\)/);
  assert.match(script, /matchesProfile\(item, profile\)/);
  assert.match(script, /url\.searchParams\.set\('story', latestStory\.id\)/);
  assert.match(script, /url\.searchParams\.set\('notes', 'tagged'\)/);
  assert.match(script, /url\.searchParams\.set\('note', note\.id\)/);
  assert.match(controller, /TicoSocialProfileUpdates\?\.load/);
  assert.match(html, /social-profile-updates\.js/);
  assert.match(css, /conic-gradient\(#feda75, #fa7e1e, #d62976, #962fbf, #4f5bd5, #feda75\)/);
  assert.match(css, /social-updates-note-bubble/);
  assert.match(html, /social-profile-avatar-stage/);
});

test('perfil público usa a organização inspirada no TikTok e mantém ações sociais reais', () => {
  const html = read('usuario.html');
  const css = read('assets/css/pages/social-profile.css') +
    read('assets/css/pages/social-profile-tiktok.css') +
    read('assets/css/pages/social-profile-tiktok-responsive.css');
  const js = read('assets/js/pages/social-profile.js');
  const actionsStart = html.indexOf('class="social-profile-actions"');
  const sharePosition = html.indexOf('id="social-share-profile"');
  const morePosition = html.indexOf('id="social-more-action"');
  const contentPosition = html.indexOf('id="social-profile-content"');

  for (const id of [
    'social-avatar', 'social-name', 'social-username', 'social-following',
    'social-followers', 'social-messages-count', 'social-follow-action',
    'social-share-profile', 'social-more-action', 'social-posts-tab',
    'social-stats-tab', 'social-posts-panel', 'social-profile-details',
  ]) assert.ok(html.includes('id="' + id + '"'), 'campo ausente: ' + id);

  assert.ok(actionsStart >= 0 && sharePosition > actionsStart && morePosition > sharePosition,
    'compartilhar e mais opções devem ficar ao lado de seguir');
  assert.ok(contentPosition > actionsStart, 'as abas de conteúdo devem aparecer abaixo do cabeçalho');
  assert.match(html, /class="social-share-icon-button"/);
  assert.match(html, /class="social-more-icon-button"/);
  assert.match(html, /Sem conteúdo público/);
  assert.match(css, /\.social-profile-body \.social-avatar[\s\S]*?border-radius: 50%/);
  assert.match(css, /\.social-profile-tabs/);
  assert.match(css, /\.social-empty-state/);
  assert.match(css, /@media\s*\(max-width:\s*760px\)/);
  assert.match(js, /TicoProfileAvatar\.render\(\$\('social-avatar'\), profile\.name, profile\.profileId, profile\.avatarVersion\)/);
  assert.match(js, /function activateProfileTab\(tabName = 'posts'\)/);
  assert.match(js, /data-profile-tab/);
  assert.match(js, /social-share-profile'\)\.hidden = profile\.isOwner/);
});

test('Notas aparecem na página Buscar com editor, respostas e integração privada à API', () => {
  const html = read('buscar.html');
  const js = read('assets/js/pages/profile-notes.js');
  const mentionJs = read('assets/js/pages/profile-note-mentions.js');
  const css = read('assets/css/pages/profile-notes.css');
  const composerCss = read('assets/css/pages/profile-note-composer.css');
  const notifications = read('assets/js/core/notifications.js');
  const notificationModel = fs.readFileSync(path.join(root, 'apps/api/src/models/Notification.js'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'apps/api/src/routes/api.js'), 'utf8');
  const noteModel = fs.readFileSync(path.join(root, 'apps/api/src/models/Note.js'), 'utf8');
  const replyModel = fs.readFileSync(path.join(root, 'apps/api/src/models/NoteReply.js'), 'utf8');
  const likeModel = fs.readFileSync(path.join(root, 'apps/api/src/models/NoteLike.js'), 'utf8');

  for (const id of [
    'social-updates-panel', 'social-updates-people', 'social-updates-chooser',
    'notes-replies-button', 'notes-overlay', 'note-composer', 'note-reader',
    'note-reader-like-hint', 'note-edit-button', 'note-reply-form', 'note-replies-panel',
    'note-replies-list', 'note-like-button', 'note-like-label',
    'note-like-count', 'note-likes-summary', 'note-mention-suggestions',
    'note-mentions-selected', 'note-mention-status',
  ]) assert.ok(html.includes('id="' + id + '"') || html.includes('class="' + id + '"'), 'estrutura ausente: ' + id);

  assert.match(html, /assets\/css\/pages\/profile-notes\.css/);
  assert.match(html, /assets\/css\/pages\/profile-note-composer\.css/);
  assert.ok(html.includes('id="notes-replies-button" class="profile-notes-replies" type="button" hidden'));
  assert.ok(js.includes('button.hidden = count === 0'));
  const updatesJs = read('assets/js/pages/social-updates.js');
  assert.match(js, /TicoSocialUpdates\?\.setNotes/);
  assert.match(js, /note-reader-text'\)\.addEventListener\('dblclick'/);
  assert.match(js, /toggleNoteLike\(state\.activeNote\)/);
  assert.match(updatesJs, /identityKey/);
  assert.match(updatesJs, /data-social-choice/);
  assert.match(updatesJs, /TicoBoxStories\?\.openFor/);
  assert.match(updatesJs, /TicoProfileNotes\?\.openById/);
  assert.match(updatesJs, /Ver sua Nota/);
  assert.match(updatesJs, /hasPublishedNote/);
  assert.match(updatesJs, /if \(hasStory && hasNote\) \{\s*openChooser\(entry, trigger\)/);
  assert.match(updatesJs, /if \(hasStory\) \{\s*window\.TicoBoxStories\?\.openFor\(entry\)/);
  assert.match(updatesJs, /else if \(hasNote\) \{\s*window\.TicoProfileNotes\?\.openById\(entry\.note\.id\)/);
  assert.match(updatesJs, /button\.addEventListener\('click', \(\) => openEntry\(entry, button\)\)/);
  assert.match(js, /note-edit-button'\)\.addEventListener\('click', openComposer/);
  assert.match(js, /function openById\(noteId\)[\s\S]*?find\(item => item\.id === noteId\)/);
  assert.match(composerCss, /notes-compose-form/);
  assert.match(composerCss, /notes-compose-form/);
  assert.ok(css.includes('.profile-notes-replies[hidden]'));
  assert.match(html, /assets\/js\/pages\/profile-note-mentions\.js/);
  assert.match(html, /assets\/js\/pages\/profile-notes\.js/);
  assert.doesNotMatch(html, /note-visibility|Seguidores mútuos|Todos os meus seguidores/);
  assert.match(html, /Sua Nota será compartilhada automaticamente com todos os seus seguidores/);
  assert.match(html, /profile-search-brand-group/);
  assert.match(js, /\/user\/notes\/feed/);
  assert.match(js, /loadFeed\(fallbackOwnNote = null, \{ useCache = true \} = \{\}\)/);
  assert.match(js, /state\.ownNote = savedOwnNote/);
  assert.match(js, /TicoSocialUpdates\?\.setNotes\(state\.notes/);
  assert.match(js, /await loadFeed\(savedOwnNote, \{ useCache: false \}\)/);
  assert.match(js, /notes\.unshift\(fallbackOwnNote\)/);
  assert.match(js, /\/user\/notes\/replies/);
  assert.match(js, /\/user\/notes\/me/);
  assert.match(js, /\/user\/notes\//);
  assert.match(js, /get\('notes'\) === 'replies'/);
  assert.match(js, /notes.*tagged/);
  assert.match(js, /TicoNoteMentions/);
  assert.match(mentionJs, /\/user\/search\?q=/);
  assert.match(mentionJs, /note-mention-option/);
  assert.match(mentionJs, /setRangeText/);
  assert.match(mentionJs, /até cinco pessoas/);
  assert.match(html, /social-updates\.js\?v=20261212-single-content-open/);
  assert.match(html, /social-updates-chooser/);
  assert.doesNotMatch(html, /id="notes-strip"|id="ticobox-story-strip"/);
  assert.match(css, /notes-reader-like-hint/);
  assert.match(composerCss, /width: fit-content/);
  assert.match(composerCss, /max-height:\s*64px/);
  assert.match(composerCss, /-webkit-line-clamp:\s*3/);
  assert.match(composerCss, /box-sizing:\s*border-box/);
  assert.match(composerCss, /width:\s*116px/);
  assert.match(composerCss, /flex:\s*0 0 116px/);
  assert.match(composerCss, /max-width:\s*100%/);
  assert.match(js, /note-reader-text'\)\.addEventListener\('dblclick'/);
  assert.match(composerCss, /notes-compose-form/);
  assert.match(composerCss, /\.notes-dialog-feedback:empty/);
  assert.match(css, /notes-overlay/);
  assert.match(css, /notes-like-button/);
  assert.match(css, /profile-note-like-preview/);
  assert.match(js, /toggleNoteLike/);
  assert.match(js, /likedByMe/);
  assert.match(js, /likesCount/);
  assert.match(noteModel, /expireAfterSeconds:\s*0/);
  assert.match(noteModel, /maxlength:\s*60/);
  assert.match(replyModel, /maxlength:\s*250/);
  assert.match(replyModel, /expireAfterSeconds:\s*0/);
  assert.match(likeModel, /unique:\s*true/);
  assert.match(likeModel, /expireAfterSeconds:\s*0/);
  assert.match(api, /router\.get\('\/user\/notes\/feed'/);
  assert.match(api, /router\.post\('\/user\/notes\/:noteId\/likes'/);
  assert.match(api, /router\.post\('\/user\/notes'/);
  assert.match(api, /router\.delete\('\/user\/notes\/me'/);
  assert.match(api, /router\.post\('\/user\/notes\/:noteId\/replies'/);
  assert.match(api, /router\.get\('\/user\/notes\/replies'/);
  assert.match(api, /type: 'note_mention'/);
  assert.match(api, /mentionedUserIds/);
  assert.match(api, /visibility: 'followers'/);
  assert.match(api, /action: 'note_mention'/);
  assert.match(notificationModel, /'note_mention'/);
  assert.match(notifications, /buscar\.html\?notes=replies/);
  assert.match(notifications, /buscar\.html\?notes=tagged&note=/);
});

test('todas as barras superiores exibem a marca Tico Bot sem o selo COMUNIDADE', () => {
  const pages = [
    'index.html', 'buscar.html', 'perfil.html', 'usuario.html', 'ppp.html',
    'Jogos/cassino.html', 'Jogos/corrida.html', 'Jogos/cara-ou-coroa.html',
    'Jogos/slots.html', 'Jogos/minas.html',
  ];
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /class="tico-brand-group[^"]*"/, page + ' deve manter a marca agrupada');
    assert.doesNotMatch(html, /class="tico-brand-context[^"]*"/,
      page + ' não deve exibir o selo COMUNIDADE');
    assert.match(html, /class="nav-brand-name">Tico Bot<\/span>/,
      page + ' deve preservar o nome Tico Bot');
    assert.match(html, /assets\/css\/shared\/site-theme\.css/,
      page + ' deve carregar o estilo compartilhado');
  }
  const theme = read('assets/css/shared/site-theme.css');
  assert.match(theme, /\.tico-brand-group/);
  assert.doesNotMatch(theme, /\.tico-brand-context/);
});
