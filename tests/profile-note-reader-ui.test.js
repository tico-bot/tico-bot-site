'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');
const read = relative => fs.readFileSync(path.join(website, relative), 'utf8');

test('abrir Nota de outra pessoa ativa o leitor compacto sem mudar o compositor próprio', () => {
  const html = read('buscar.html');
  const js = read('assets/js/pages/profile-notes.js');
  const css = read('assets/css/pages/profile-note-reader.css');

  assert.ok(html.includes('assets/css/pages/profile-note-reader.css'));
  assert.ok(html.includes('class="notes-dialog-content notes-reader-card"'));
  assert.ok(html.includes('id="note-reader-text"'));
  assert.ok(html.includes('id="note-author-avatar"'));
  assert.ok(html.includes('id="note-reader-posted-at" class="notes-reader-posted-at"'));
  assert.ok(!html.includes('note-reader-expiry'));
  assert.ok(html.includes('id="note-reply-form" class="notes-reader-reply-form tico-input-shell"'));
  assert.ok(html.includes('id="note-reply-text" class="notes-reader-reply-input" type="text"'));
  assert.ok(html.includes('id="note-send-reply" class="notes-reader-send"'));
  assert.match(js, /function formatPostedAt\(value\)/);
  assert.match(js, /new Date\(note\.createdAt\)/);
  assert.match(js, /Postada às /);
  assert.match(js, /postedAt\.dateTime = postedAtDate\.toISOString\(\)/);
  assert.match(js, /overlay\.classList\.toggle\('is-note-reading', view === 'read'\)/);
  assert.match(js, /overlay\.classList\.remove\('is-note-reading', 'is-note-composing'\)/);
  assert.match(css, /\.notes-overlay\.is-note-reading \.notes-dialog\s*\{/);
  assert.match(css, /\.notes-overlay\.is-note-reading \.notes-reader-avatar\s*\{/);
  assert.match(css, /\.notes-overlay\.is-note-reading \.notes-reader-posted-at\s*\{/);
  assert.match(css, /\.notes-reader-reply-form\s*\{/);
});

test('o leitor compacto preserva curtir, fechar, enviar resposta e acessibilidade', () => {
  const html = read('buscar.html');
  const css = read('assets/css/pages/profile-note-reader.css');

  assert.ok(html.includes('id="notes-close"'));
  assert.ok(html.includes('id="note-like-button"'));
  assert.ok(html.includes('id="note-like-count"'));
  assert.ok(html.includes('id="note-likes-summary"'));
  assert.ok(html.includes('aria-label="Enviar resposta"'));
  assert.ok(css.includes('@keyframes note-reader-card-enter'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('notes-reader-visually-hidden'));
  assert.ok(css.includes('max-height: min(80vh, 500px)'));
});
