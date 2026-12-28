'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const read = file => fs.readFileSync(path.join(website, file), 'utf8');

test('editor de foto de perfil está ligado ao Social-Tico e às páginas sociais', () => {
  const ownHtml = read('perfil.html');
  const publicHtml = read('usuario.html');
  const searchHtml = read('buscar.html');
  const editor = read('assets/js/pages/profile-avatar-editor.js');
  const avatar = read('assets/js/core/profile-avatar.js');
  const css = read('assets/css/shared/profile-avatar.css');
  const ownProfile = read('assets/js/pages/profile.js');
  const publicProfile = read('assets/js/pages/social-profile.js');
  const search = read('assets/js/pages/profile-search.js');
  const notes = read('assets/js/pages/profile-notes.js');

  for (const id of ['profile-avatar-preview', 'profile-avatar-input', 'profile-avatar-choose', 'profile-avatar-remove', 'profile-avatar-msg']) {
    assert.ok(ownHtml.includes('id="' + id + '"'), 'campo ausente no editor: ' + id);
  }
  assert.match(ownHtml, /profile-avatar-editor/);
  for (const html of [ownHtml, publicHtml, searchHtml]) {
    assert.match(html, /assets\/js\/core\/profile-avatar\.js/);
    assert.match(html, /assets\/css\/shared\/profile-avatar\.css/);
  }
  assert.match(editor, /MIME|image\/webp|image\/png|image\/jpeg/);
  assert.match(editor, /8 \* 1024 \* 1024/);
  assert.match(editor, /createImageBitmap/);
  assert.match(editor, /TicoImageCropper\.open/);
  assert.match(ownHtml, /assets\/js\/core\/image-cropper\.js/);
  assert.match(ownHtml, /assets\/css\/shared\/image-cropper\.css/);
  assert.match(editor, /\/user\/avatar/);
  assert.match(editor, /tico-avatar-updated/);
  assert.match(avatar, /\/user\/avatar\//);
  assert.match(ownProfile, /tico-profile-loaded/);
  assert.match(publicProfile, /TicoProfileAvatar\.render/);
  assert.match(search, /TicoProfileAvatar\.render/);
  assert.match(notes, /TicoProfileAvatar\.render/);
  assert.match(notes, /avatarData\?\.avatarVersion/);
  assert.match(notes, /data\.viewer/);
  assert.match(notes, /state\.ownProfile\.profileId/);
  assert.match(notes, /profileId: state\.ownNote\.profileId \|\| state\.ownProfile\.profileId/);
  assert.match(notes, /avatarVersion: state\.ownNote\.avatarVersion \|\| state\.ownProfile\.avatarVersion/);
  assert.match(css, /object-fit: cover/);
});

test('API de fotos mantém o armazenamento separado e protege upload e remoção', () => {
  const api = fs.readFileSync(path.join(root, 'apps/api/src/routes/api.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'apps/api/src/services/profile-avatar-store.js'), 'utf8');
  const config = fs.readFileSync(path.join(root, 'apps/website/assets/js/core/api-config.js'), 'utf8');
  const envExample = fs.readFileSync(path.join(root, 'apps/api/.env.example'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'apps/api/src/server.js'), 'utf8');

  assert.match(api, /router\.put\('\/user\/avatar', profileAvatarUploadLimiter, auth/);
  assert.match(api, /router\.delete\('\/user\/avatar', auth/);
  assert.match(api, /router\.get\('\/user\/avatar\/:profileId'/);
  assert.match(api, /avatarUpdatedAt/);
  assert.match(api, /res\.setHeader\('Cache-Control', 'no-store'\)/);
  assert.match(api, /avatarVersion/);
  assert.match(api, /limit: '8mb'/);
  assert.match(api, /limitInputPixels: 20000000/);
  assert.match(api, /webp\(\{ quality: 86/);
  assert.match(store, /createConnection\(uri/);
  assert.match(store, /dbName: DATABASE_NAME/);
  assert.match(store, /GridFSBucket/);
  assert.match(store, /MONGODB_SOCIAL_URI/);
  assert.match(store, /profileAvatars/);
  assert.match(server, /profileAvatarStore\.close/);
  assert.match(envExample, /^MONGODB_SOCIAL_URI=/m);
  assert.match(config, /https:\/\/tico-media-api\.onrender\.com\/api/);
  assert.doesNotMatch(config, /127\.0\.0\.1:3101\/api/);
  assert.doesNotMatch(store, /process\.env\.MONGO_URI/);
});
