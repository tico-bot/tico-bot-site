'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');
test('moderação do grupo em desktop e celular', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const width of [1440, 390, 320]) await t.test(String(width), async t => {
    const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [], writes = [];
    let configure = true;
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.addInitScript(() => sessionStorage.setItem('piro_jwt', 'fixture'));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.includes('/api/')) {
        const send = json => route.fulfill({ json });
        if (url.pathname.endsWith('/groups')) return send({ groups: [{ id: '123@g.us', name: 'Comunidade de teste', role: configure ? 'admin' : 'moderator', canConfigure: configure, members: 12 }] });
        if (url.pathname.endsWith('/overview')) return send({ members: 12, admins: 2, role: 'admin', plan: 'full' });
        if (url.pathname.endsWith('/moderation')) {
          if (route.request().method() === 'POST') { writes.push(route.request().postDataJSON()); return send({ ok: true }); }
          return send({ restrictions: [{ id: 'r1', name: 'Pessoa de teste', kind: 'mute', reason: 'Teste', status: 'active' }],
            roles: [], blocks: [], emergency: null, permissions: ['mute', 'desmute'],
            members: [{ ref: 'opaque', name: 'Pessoa de teste' }], history: [] });
        }
        return send({ name: 'Teste' });
      }
      if (url.hostname !== 'localhost') return route.abort();
      try { await route.fulfill({ path: path.join(__dirname, '../../apps/website', decodeURIComponent(url.pathname)) }); }
      catch { await route.fulfill({ status: 404 }); }
    });
    await page.goto('http://localhost/grupos.html');
    await page.getByRole('button', { name: 'Moderação', exact: true }).click();
    await page.getByText('Cargos personalizados', { exact: true }).waitFor();
    await page.getByLabel('Filtrar restrições').selectOption('expired');
    await page.getByText('Nenhuma restrição neste estado.').waitFor();
    await page.getByLabel('Filtrar restrições').selectOption('');
    await page.getByRole('button', { name: 'Revogar', exact: true }).click();
    await page.getByText('Alteração salva.', { exact: true }).waitFor();
    assert.equal(writes[0].action, 'revoke');
    await page.getByLabel('Participante', { exact: true }).selectOption('opaque');
    await page.getByLabel('Motivo', { exact: true }).fill('Teste de interface');
    await page.getByRole('button', { name: 'Aplicar restrição', exact: true }).click();
    await page.getByText('Alteração salva.', { exact: true }).waitFor();
    assert.equal(writes[1].action, 'restrict');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByLabel('Motivo', { exact: true }).focus();
    assert.equal(await page.getByLabel('Motivo', { exact: true }).evaluate(e => e === document.activeElement), true);
    await page.screenshot({ path: path.join(os.tmpdir(), 'tico-l1-' + width + '.png'), fullPage: true });
    configure = false;
    await page.getByText('Atualizar grupos', { exact: true }).click();
    await page.getByRole('button', { name: 'Moderação', exact: true }).click();
    await page.getByText('Cargos personalizados', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Aplicar restrição', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  });
});
