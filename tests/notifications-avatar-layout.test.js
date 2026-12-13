'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');
const read = relative => fs.readFileSync(path.join(website, relative), 'utf8');

test('notificações usam a foto do autor e preservam iniciais quando não há imagem', () => {
  const js = read('assets/js/core/notifications.js');
  assert.ok(js.includes('function notificationAvatar(actor)'));
  assert.ok(js.includes('actor.profileId'));
  assert.ok(js.includes("'/user/avatar/' + encodeURIComponent(profileId)"));
  assert.ok(js.includes('notification-item-avatar-fallback'));
  assert.ok(js.includes('notificationAvatar(item.actor) || marker'));
});

test('pedidos de acompanhamento aparecem na lista principal com ações de aceitar e recusar', () => {
  const js = read('assets/js/core/notifications.js');
  const css = read('assets/css/shared/notifications.css');
  assert.ok(js.includes('function renderNotifications(items, requests = [])'));
  assert.ok(js.includes("title: 'Novo pedido para acompanhar você'"));
  assert.ok(js.includes("message: actor.name + ' deseja acompanhar seu perfil.'"));
  assert.ok(js.includes('button.dataset.identifier = item.requestIdentifier'));
  assert.ok(js.includes("request('/user/follow-requests/' + encodeURIComponent(identifier)"));
  assert.ok(js.includes("list.addEventListener('click'"));
  assert.ok(css.includes('.notification-request-actions'));
  assert.ok(!css.includes('.notification-follow-requests'));
  assert.ok(!js.includes('notification-follow-requests'));
  assert.ok(!js.includes('Solicitações de acompanhamento'));
  assert.ok(!js.includes('Pedidos recebidos'));
});

test('cartões de notificação reservam espaço para o avatar e adaptam o layout no mobile', () => {
  const css = read('assets/css/shared/notifications.css');
  assert.ok(css.includes('grid-template-columns: 36px minmax(0, 1fr) auto;'));
  assert.ok(css.includes('.notification-item-avatar-image'));
  assert.ok(css.includes('object-fit: cover;'));
  assert.ok(css.includes('@media (max-width: 600px)'));
  assert.ok(css.includes('.notification-item { grid-template-columns: 36px minmax(0, 1fr); }'));
});

test('a API disponibiliza apenas o UID público do autor para carregar o avatar', () => {
  const api = fs.readFileSync(path.join(__dirname, '..', 'apps', 'api', 'src', 'routes', 'api.js'), 'utf8');
  assert.ok(api.includes(".select('idWhatsApp uid username displayName nome')"));
  assert.ok(api.includes('profileId: actor.uid || null'));
});

test('privacidade do telefone usa um layout vertical compacto dentro do editor', () => {
  const css = read('assets/css/pages/profile-social-own.css');
  assert.ok(css.includes('.profile-edit-dialog .privacy-phone-setting'));
  assert.ok(css.includes('flex-direction: column;'));
  assert.ok(css.includes('.profile-edit-dialog .privacy-phone-setting .privacy-phone-actions'));
  assert.ok(css.includes('grid-column: auto;'));
  assert.ok(css.includes('min-height: 0;'));
});
