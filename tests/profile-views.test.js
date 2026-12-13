'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const website = path.join(root, 'apps', 'website');

function read(relativePath) {
  return fs.readFileSync(path.join(website, relativePath), 'utf8');
}

test('perfil próprio oferece atalho e histórico de visualizações dentro do editor', () => {
  const html = read('perfil.html');
  const script = read('assets/js/pages/profile-social.js');
  const css = read('assets/css/pages/profile-view-history.css');
  const modalStart = html.indexOf('id="profile-edit-overlay"');
  const modalEnd = html.indexOf('class="profile-dashboard-grid"', modalStart);
  const toggle = html.indexOf('id="profile-view-history-toggle"');

  assert.ok(html.includes('id="open-profile-views"'));
  assert.ok(html.includes('id="profile-view-count"'));
  assert.ok(html.includes('id="profile-views-overlay"'));
  assert.ok(html.includes('id="profile-views-list"'));
  assert.ok(toggle > modalStart && toggle < modalEnd,
    'a preferência de histórico deve ficar dentro de Editar Perfil');
  assert.match(html, /últimos 10 dias/);
  assert.match(html, /ativo por padrão/);
  assert.match(html, /as duas contas mantêm o recurso ativo/);
  assert.match(script, /\/user\/profile-views/);
  assert.match(script, /\/user\/profile-views\/privacy/);
  assert.match(script, /visitantes que também mantêm o histórico ativo/);
  assert.match(script, /profile-view-visitor/);
  assert.match(script, /loadProfileViewsPage/);
  assert.match(script, /profile-views-load-more/);
  assert.match(script, /nextOffset/);
  assert.match(script, /event\.key === 'Escape'/);
  assert.match(css, /profile-view-history-setting/);
  assert.match(css, /profile-view-visitor time/);
});

test('visitas só são enviadas após abrir um perfil e o backend controla a reciprocidade', () => {
  const publicProfile = read('assets/js/pages/social-profile.js');
  const api = fs.readFileSync(path.join(root, 'apps/api/src/routes/api.js'), 'utf8');
  const schema = fs.readFileSync(path.join(root, 'apps/api/src/models/ProfileView.js'), 'utf8');
  const service = fs.readFileSync(path.join(root, 'apps/api/src/services/profile-view-service.js'), 'utf8');

  assert.match(publicProfile, /\/user\/profile\//);
  assert.match(publicProfile, /method: 'POST'/);
  assert.match(publicProfile, /mediaApi\('\/user\/profile\//);
  const ownProfile = read('assets/js/pages/profile-social.js');
  assert.match(ownProfile, /TicoInteligente\?\.getJSON/);
  assert.match(ownProfile, /requestMedia\(path\)/);
  assert.match(ownProfile, /requestMedia\('\/user\/profile-views\/privacy/);
  assert.match(ownProfile, /loadProfileCounters/);
  assert.match(ownProfile, /renderProfileCounters\(stats\.counters/);
  assert.match(api, /router\.post\('\/user\/profile\/:username\/view', auth, accountAuth/);
  assert.match(api, /viewer\.profileViewHistoryEnabled === false \|\| target\.profileViewHistoryEnabled === false/);
  assert.match(api, /router\.get\('\/user\/profile-views', auth, accountAuth/);
  assert.match(api, /nextOffset: hasMore \? offset \+ PROFILE_VIEW_LIMIT : null/);
  assert.match(api, /router\.patch\('\/user\/profile-views\/privacy', auth, accountAuth/);
  assert.match(api, /clearProfileViews\(profileIds\)/);
  const config = fs.readFileSync(path.join(root, 'apps/api/src/config/profile-views.js'), 'utf8');
  const startup = fs.readFileSync(path.join(root, 'apps/api/src/services/profile-view-startup.js'), 'utf8');
  assert.match(schema, /expireAfterSeconds: PROFILE_VIEW_RETENTION_SECONDS/);
  assert.match(schema, /autoIndex: false/);
  assert.match(schema, /unique:\s*true/);
  assert.match(config, /PROFILE_VIEW_RETENTION_DAYS = 10/);
  assert.match(config, /PROFILE_VIEW_WINDOW_MS = PROFILE_VIEW_RETENTION_SECONDS \* 1000/);
  assert.match(service, /require\('\.\.\/config\/profile-views'\)/);
  assert.match(startup, /profileViewHistoryEnabled:\s*\{\s*\$ne:\s*true\s*\}/);
  assert.match(startup, /PROFILE_VIEW_RETENTION_SECONDS/);
  assert.match(startup, /PROFILE_VIEW_HISTORY_MIGRATION/);
  assert.match(fs.readFileSync(path.join(root, 'apps/api/src/models/Usuario.js'), 'utf8'), /profileViewHistoryEnabled: \{ type: Boolean, default: true/);
});

