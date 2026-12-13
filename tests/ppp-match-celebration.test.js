'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(
  path.join(ROOT, 'apps/website/assets/js/ppp/ppp-match-celebration.js'),
  'utf8'
);

function createHarness() {
  const documentEvents = {};
  function createNode() {
    return {
      hidden: true,
      textContent: '',
      focused: false,
      listeners: {},
      addEventListener(type, listener) { this.listeners[type] = listener; },
      focus() { this.focused = true; },
      fire(type, event = {}) {
        this.listeners[type]?.({ target: this, ...event });
      },
    };
  }
  const nodes = {
    'ppp-match-celebration': createNode(),
    'ppp-match-celebration-name': createNode(),
    'ppp-match-celebration-continue': createNode(),
  };
  const document = {
    getElementById: id => nodes[id] || null,
    addEventListener: (type, listener) => { documentEvents[type] = listener; },
  };
  const window = {};
  vm.runInNewContext(source, { window, document, setTimeout, clearTimeout });
  return { api: window.TicoPPPMatchCelebration, nodes, documentEvents };
}

test('a celebração aparece com o nome do perfil e fecha ao continuar', async () => {
  const { api, nodes } = createHarness();
  api.init();
  const pending = api.show('Manu');

  assert.equal(nodes['ppp-match-celebration'].hidden, false);
  assert.equal(nodes['ppp-match-celebration-name'].textContent, 'Manu');
  assert.equal(nodes['ppp-match-celebration-continue'].focused, true);

  nodes['ppp-match-celebration-continue'].fire('click');
  assert.equal(await pending, true);
  assert.equal(nodes['ppp-match-celebration'].hidden, true);
});

test('o nome recebido é tratado como texto e Escape encerra a animação', async () => {
  const { api, nodes, documentEvents } = createHarness();
  const unsafeName = '<script>alert(1)</script>';
  const pending = api.show(unsafeName);

  assert.equal(nodes['ppp-match-celebration-name'].textContent, unsafeName);
  let prevented = false;
  let stopped = false;
  documentEvents.keydown({
    key: 'Escape',
    preventDefault() { prevented = true; },
    stopImmediatePropagation() { stopped = true; },
  });

  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(await pending, true);
  assert.equal(nodes['ppp-match-celebration'].hidden, true);
});
