'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');
const read = relative => fs.readFileSync(path.join(website, relative), 'utf8');

test('curtidas nas Notas usam avatar, SVG e texto sem emoji', () => {
  const html = read('buscar.html');
  const notes = read('assets/js/pages/profile-notes.js');
  const likes = read('assets/js/pages/profile-note-likes.js');

  assert.ok(html.includes('assets/js/pages/profile-note-likes.js'));
  assert.ok(html.includes('assets/css/pages/profile-note-likes.css'));
  assert.ok(html.indexOf('profile-note-likes.js') < html.indexOf('profile-notes.js'));
  assert.ok(notes.includes("note-reader-text').addEventListener('dblclick'"));
  assert.ok(notes.includes('toggleNoteLike(state.activeNote)'));
  assert.ok(html.includes('note-reader-like-hint'));
  assert.ok(notes.includes('TicoNoteLikes?.animate(button)'));
  assert.ok(likes.includes('document.createElementNS(SVG_NS, \'svg\')'));
  assert.ok(likes.includes('TicoProfileAvatar?.url?.(person.profileId)'));
  assert.ok(likes.includes('curtiu'));
  assert.doesNotMatch(likes, /[♥❤💗💖]/u);
  assert.doesNotMatch(notes, /[♥❤💗💖]/u);
});

test('curtidas têm animação de entrada, reação ao clique e respeitam movimento reduzido', () => {
  const css = read('assets/css/pages/profile-note-likes.css');

  assert.ok(css.includes('@keyframes profile-note-like-enter'));
  assert.ok(css.includes('@keyframes notes-heart-pop'));
  assert.ok(css.includes('.notes-like-button.is-like-animating .tico-icon'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('.profile-note-like-avatar-image'));
  assert.ok(css.includes('text-overflow: ellipsis;'));
});
