'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');
const read = relative => fs.readFileSync(path.join(website, relative), 'utf8');

test('o criador de Nota usa cartão compacto e preserva os controles do fluxo', () => {
  const html = read('buscar.html');
  const js = read('assets/js/pages/profile-notes.js');
  const css = read('assets/css/pages/profile-note-composer-card.css');

  assert.ok(html.includes('assets/css/pages/profile-note-composer-card.css'));
  assert.ok(html.includes('id="note-composer" class="notes-dialog-content notes-compose-form"'));
  assert.ok(html.includes('id="note-compose-avatar" class="notes-compose-avatar"'));
  assert.ok(html.includes('class="notes-compose-identity"'));
  assert.match(js, /function updateComposerAvatar\(\)/);
  assert.match(js, /TicoProfileAvatar\.render\(avatar, note\.name \|\| profile\.name \|\| 'Você', profileId, version\)/);
  assert.match(js, /updateComposerAvatar\(\);\s+ownText\.value/);
  assert.ok(css.includes('.notes-overlay.is-note-composing .notes-compose-avatar'));
  assert.ok(css.includes('.notes-overlay.is-note-composing .notes-compose-avatar .tico-profile-avatar-image'));
  assert.ok(html.includes('id="note-text" class="notes-field" maxlength="60"'));
  assert.ok(html.includes('id="note-char-count"'));
  assert.ok(html.includes('id="note-mention-suggestions"'));
  assert.ok(html.includes('id="note-mentions-selected"'));
  assert.ok(html.includes('id="note-mention-status"'));
  assert.ok(html.includes('id="note-delete"'));
  assert.ok(html.includes('id="note-save"'));
  assert.match(js, /overlay\.classList\.toggle\('is-note-composing', view === 'compose'\)/);
  assert.match(js, /overlay\.classList\.remove\('is-note-reading', 'is-note-composing'\)/);
  assert.match(js, /function updateNoteCharacterCount\(\)/);
  assert.match(js, /counter\.textContent = count \+ ' de 60 caracteres'/);
  assert.match(js, /ownText\.addEventListener\('input', updateNoteCharacterCount\)/);
  assert.match(js, /window\.TicoNoteMentions\?\.set\(state\.ownNote\?\.mentioned \|\| \[\]\)/);
  assert.match(css, /\.notes-overlay\.is-note-composing \.notes-dialog\s*\{/);
  assert.match(css, /\.notes-overlay\.is-note-composing \.notes-compose-form\s*\{/);
  assert.match(css, /\.notes-overlay\.is-note-composing \.note-mentions\s*\{/);
  assert.match(css, /@keyframes note-composer-card-enter/);
});

test('criador de Nota se adapta ao celular e respeita movimento reduzido', () => {
  const css = read('assets/css/pages/profile-note-composer-card.css');

  assert.match(css, /@media \(max-width: 600px\)/);
  assert.match(css, /@media \(max-width: 360px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /max-height: min\(86vh, 660px\)/);
});
