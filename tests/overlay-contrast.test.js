'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');
const readCss = relative => fs.readFileSync(path.join(website, relative), 'utf8');

test('central de notificações e cartões permanecem opacos durante a entrada', () => {
  const css = readCss('assets/css/shared/notifications.css');
  const panelRules = css.slice(css.indexOf('/* A central abre com superfície sólida'));
  assert.match(panelRules, /\.profile-notifications-panel\s*\{[^}]*opacity:\s*1;[^}]*background-color:\s*#131313;/u);
  assert.match(panelRules, /\.notification-item,[\s\S]*?opacity:\s*1;/u);
  assert.doesNotMatch(panelRules, /opacity:\s*0/u);
  assert.match(panelRules, /transition:\s*transform/u);
});

test('modal Editar Perfil usa fundo sólido e animação sem fade do conteúdo', () => {
  const css = readCss('assets/css/pages/profile-social-own.css');
  assert.match(css, /\.profile-edit-dialog-head\s*\{[^}]*background:\s*#151515;/u);
  assert.match(css, /\.profile-edit-dialog-footer\s*\{[^}]*background:\s*#151515;/u);
  assert.match(css, /@keyframes\s+profile-modal-enter\s*\{[^}]*transform:[^}]*\}/u);
  assert.doesNotMatch(css.match(/@keyframes\s+profile-modal-enter\s*\{[^}]*\}/u)?.[0] || '', /opacity/u);
  assert.doesNotMatch(css, /animation:\s*profile-modal-fade/u);
});

test('leitor de Notas mantém o cartão opaco durante a animação', () => {
  const css = readCss('assets/css/pages/profile-notes.css');
  assert.match(css, /\.notes-dialog\s*\{[^}]*background:\s*#171717;/u);
  const keyframe = css.match(/@keyframes\s+profile-note-enter\s*\{[^}]*\}/u)?.[0] || '';
  assert.match(keyframe, /transform:/u);
  assert.doesNotMatch(keyframe, /opacity/u);
});

test('menus de seleção usam superfície sólida e não animam opacidade', () => {
  const css = readCss('assets/css/shared/custom-selects.css');
  assert.match(css, /\.tico-select__menu\s*\{[^}]*background:\s*#151515;/u);
  const keyframe = css.match(/@keyframes\s+tico-select-open\s*\{[^}]*\}/u)?.[0] || '';
  assert.match(keyframe, /translate:/u);
  assert.doesNotMatch(keyframe, /opacity/u);
  assert.doesNotMatch(css, /\.tico-select__menu\s*\{[^}]*backdrop-filter/u);
});

test('modal administrativo separa a animação do fundo da superfície do diálogo', () => {
  const css = readCss('assets/css/pages/admin.css');
  assert.match(css, /\.modal-overlay\s*\{[^}]*background:\s*transparent;/u);
  assert.match(css, /\.modal-overlay::before\s*\{[^}]*background:\s*rgba\(0,0,0,\.7\);/u);
  assert.match(css, /\.modal-box\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*1;[^}]*background:\s*var\(--surface\);/u);
  const keyframe = css.match(/@keyframes\s+slideUp\s*\{[^}]*\}/u)?.[0] || '';
  assert.match(keyframe, /transform:/u);
  assert.doesNotMatch(keyframe, /opacity/u);
});

test('modal do Ranking anima o backdrop sem aplicar transparência ao cartão', () => {
  const css = readCss('assets/css/pages/ranking-dialog.css');
  assert.match(css, /\.modal-overlay\s*\{[^}]*background:\s*transparent;/u);
  assert.match(css, /\.modal-overlay::before\s*\{[^}]*background:\s*rgba\(2, 5, 11, \.82\);/u);
  assert.match(css, /\.modal-card\s*\{[^}]*position:\s*relative;\s*z-index:\s*1;/u);
  assert.match(css, /\.modal-overlay\.open::before\s*\{\s*opacity:\s*1;/u);
  assert.doesNotMatch(css.match(/\.modal-overlay\s*\{[^}]*\}/u)?.[0] || '', /opacity:\s*0/u);
});


test('janela de notificações escapa das camadas do cabeçalho e acompanha o botão', () => {
  const js = fs.readFileSync(path.join(website, 'assets/js/core/notifications.js'), 'utf8');
  const css = readCss('assets/css/shared/notifications.css');

  assert.match(js, /document\.body\.append\(panel\)/u);
  assert.match(js, /function positionPanel\(\)/u);
  assert.match(js, /host\.getBoundingClientRect\(\)/u);
  assert.match(js, /panel\.style\.maxHeight/u);
  assert.match(js, /panel\.contains\(event\.target\)/u);
  assert.match(js, /window\.addEventListener\('resize'/u);
  assert.match(js, /window\.addEventListener\('scroll'/u);
  assert.match(css, /\.profile-notifications-panel\s*\{\s*position:\s*fixed;\s*z-index:\s*1602;/u);
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.profile-notifications-panel\s*\{\s*max-height:\s*calc\(100dvh - 82px\);/u);
  assert.match(css, /\.notification-follow-requests \.social-requests-heading\s*\{\s*display:\s*flex;/u);
  assert.match(css, /\.notification-follow-requests \.social-requests-heading span\s*\{[^}]*white-space:\s*nowrap;/u);
  assert.match(css, /\.notification-follow-requests \.follow-request-row\s*\{\s*display:\s*flex;/u);
});
