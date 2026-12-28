'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const website = path.join(__dirname, '../apps/website');
const read = file => fs.readFileSync(path.join(website, file), 'utf8');
const apiCode = read('assets/js/core/group-panel-api.js');

test('Meus grupos is a protected, separately built page with distinct navigation', () => {
  const html = read('grupos.html');
  for (const section of ['overview', 'security', 'settings', 'members', 'activity', 'audit']) {
    assert.match(html, new RegExp('data-section="' + section + '"'));
  }
  assert.match(html, /noindex, nofollow/);
  assert.ok(html.indexOf('auth-guard.js') < html.indexOf('group-panel-api.js'));
  assert.ok(html.indexOf('group-panel-api.js') < html.indexOf('group-panel.js'));
  assert.match(read('assets/js/core/floating-nav.js'), /grupos\.html/);
  assert.match(fs.readFileSync(path.join(__dirname, '../tools/build-site.cjs'), 'utf8'), /'grupos\.html'/);
  assert.match(read('admin.html'), /id="admin-email"/);
});
test('frontend API accepts only the normal user token and never calls global admin', async () => {
  const calls = [];
  const window = {
    sessionStorage: { getItem: key => key === 'piro_jwt' ? 'member-token' : 'admin-secret' },
    TICO_API_BASE: 'https://example.test/api',
    fetch: async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ ok: true }) }; },
  };
  vm.runInNewContext(apiCode, { window });
  const api = window.TicoGroupPanelApi;
  const group = api.group('12345@g.us');
  await api.request(group + '/config', { method: 'PATCH', body: { antiLink: true } });
  assert.equal(calls[0].url, 'https://example.test/api/group-panel/groups/12345%40g.us/config');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer member-token');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(calls[0].options.credentials, 'omit');
  window.sessionStorage.getItem = () => null;
  await assert.rejects(api.request('/groups'), { status: 401 });
  assert.equal(calls.length, 1);
});
test('frontend preserves scoped HTTP errors and never converts denial into success', async () => {
  const window = { sessionStorage: { getItem: () => 'member' }, TICO_API_BASE: 'https://example.test/api',
    fetch: async () => ({ ok: false, status: 403, json: async () => ({ error: 'Acesso negado.' }) }) };
  vm.runInNewContext(apiCode, { window });
  await assert.rejects(window.TicoGroupPanelApi.request('/groups'), { status: 403, message: 'Acesso negado.' });
});
test('dynamic content uses DOM text nodes rather than injecting participant markup', () => {
  const page = read('assets/js/pages/group-panel.js');
  assert.match(page, /node\.textContent = String\(text\)/);
  assert.doesNotMatch(page, /\.innerHTML\s*=|insertAdjacentHTML/);
  assert.match(page, /state\.controller\?\.abort\(\)/);
  assert.match(page, /generation === state\.generation/);
  assert.match(page, /window\.confirm\(/);
});
