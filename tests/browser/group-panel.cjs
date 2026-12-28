'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const website = path.resolve(__dirname, '../../apps/website');
const origin = 'http://localhost:8000';
const groups = [
  { id: '123@g.us', name: 'Clube do Café', role: 'admin', members: 18, canConfigure: true },
  { id: '456@g.us', name: 'Oficina', role: 'moderator', members: 7, canConfigure: false },
];
const delay = () => Promise.withResolvers();

test('painel de grupos com sessões e respostas simuladas', async t => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  t.after(() => browser.close());
  for (const width of [1440, 390, 320]) await t.test(String(width) + 'px', async t => {
    const context = await browser.newContext({ viewport: { width, height: 820 } });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    let token = true, deny = false, empty = false, failConfig = false, prefix = '/', writes = 0;
    const started = delay(), release = delay();
    const auditStarted = delay(), auditRelease = delay();
    await page.addInitScript(() => {
      if (!window.name) sessionStorage.setItem('piro_jwt', 'ficticio');
      // Simula um transporte que ainda entrega a resposta após trocar de grupo.
      const fetch = window.fetch.bind(window);
      window.fetch = (url, options) => fetch(url, { ...options, signal: undefined });
    });
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      const send = (json, status = 200) => route.fulfill({ json, status });
      if (url.pathname.includes('/api/')) {
        if (!token) return send({ error: 'Sessão expirada.' }, 401);
        if (!url.pathname.includes('/group-panel/')) return send({ name: 'Teste' });
        if (deny) return send({ error: 'Acesso negado.' }, 403);
        if (url.pathname.endsWith('/groups')) return send({ groups: empty ? [] : groups });
        if (url.pathname.endsWith('/overview')) {
          const first = decodeURIComponent(url.pathname).includes(groups[0].id);
          if (first) { started.resolve(); await release.promise; }
          return send({ members: first ? 18 : 7, role: first ? 'admin' : 'moderator', plan: 'full' });
        }
        if (url.pathname.endsWith('/config')) {
          if (route.request().method() === 'PATCH') {
            prefix = route.request().postDataJSON().prefixo;
            writes++;
            return send({ config: { prefixo: prefix }, auditSaved: true });
          }
          if (failConfig) return send({ error: 'Falha temporária.' }, 503);
          return send({ plan: 'full', filters: [], config: { prefixo: prefix, antiPalavrasProibidas: [] } });
        }
        if (url.pathname.endsWith('/automation')) return send({ plan: 'full', config: {}, triggers: [], scheduled: { available: true, items: [] } });
        if (url.pathname.endsWith('/members')) return send({ members: [], total: 0 });
        if (url.pathname.endsWith('/activity')) return send({ week: {}, rows: [] });
        if (url.pathname.endsWith('/audit')) return send({ incidentes: [{ id: 'teste' }], paginas: 1 });
        if (url.pathname.endsWith('/audit/teste')) {
          auditStarted.resolve();
          await auditRelease.promise;
          return send({ error: 'Permissão antiga.' }, 403);
        }
        return send({}, 404);
      }
      if (url.origin !== origin) return route.abort();
      const file = path.resolve(website, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(website + path.sep)) return route.abort();
      try { await fs.access(file); } catch { return route.fulfill({ status: 404 }); }
      return route.fulfill({ path: file });
    });
    const checkWidth = async () => assert.ok(await page.evaluate(() =>
      document.documentElement.scrollWidth <= window.innerWidth), 'rolagem horizontal');
    const tab = name => page.locator('[data-section="' + name + '"]');
    await page.goto(origin + '/grupos.html');
    await page.locator('#gp-name').getByText(groups[0].name).waitFor();
    await started.promise;
    const search = page.getByLabel('Buscar grupo');
    await search.fill('cafe');
    assert.equal(await page.locator('.gp-group-entry').count(), 1);
    await search.fill('zzz');
    await page.getByText('Nenhum grupo corresponde à busca.').waitFor();
    await search.fill('');
    await page.getByRole('button', { name: /Oficina/ }).click();
    await page.locator('.gp-stat strong').getByText('7', { exact: true }).waitFor();
    release.resolve();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.gp-stat strong').first().textContent(), '7');
    assert.equal(await tab('settings').isVisible(), false);
    await checkWidth();
    await page.getByRole('button', { name: /Clube do Café/ }).click();
    for (const name of ['overview', 'security', 'automation', 'members', 'audit', 'activity', 'settings']) {
      await tab(name).click();
      await page.locator('#gp-section .gp-card').first().waitFor();
      await checkWidth();
    }
    await page.getByLabel('Prefixo dos comandos').fill('!');
    failConfig = true;
    await page.getByText('Salvar prefixo').click();
    await page.getByText('Configurações salvas. Falha temporária.').waitFor();
    failConfig = false;
    await page.getByText('Tentar novamente').click();
    await page.getByLabel('Prefixo dos comandos').waitFor();
    assert.equal(await page.getByLabel('Prefixo dos comandos').inputValue(), '!');
    assert.equal(writes, 1);
    await page.getByLabel('Prefixo dos comandos').fill('#');
    await page.getByText('Salvar prefixo').click();
    await page.getByText('Configurações salvas.', { exact: true }).waitFor();
    assert.equal(prefix, '#');
    await tab('audit').click();
    await page.getByText('Ver detalhes').click();
    await auditStarted.promise;
    await page.getByRole('button', { name: /Oficina/ }).click();
    await page.locator('.gp-stat strong').first().waitFor();
    auditRelease.resolve();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.gp-stat strong').first().textContent(), '7');
    assert.equal(await page.locator('#gp-status').textContent(), '');
    deny = true;
    await page.getByText('Atualizar grupos').click();
    await page.getByText(/Acesso negado/).waitFor();
    assert.equal(await page.locator('#gp-workspace').isVisible(), false);
    assert.equal(await page.locator('.gp-group-entry').count(), 0, 'não mantém grupos após acesso negado');
    await checkWidth();
    deny = false;
    empty = true;
    await page.getByText('Atualizar grupos').click();
    await page.getByText('Nenhum grupo disponível').waitFor();
    assert.equal(await page.locator('.gp-group-entry').count(), 0);
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    const retryBox = await page.locator('#gp-empty-refresh').boundingBox();
    const navBox = await page.locator('.tico-floating-nav').boundingBox();
    assert.ok(retryBox && navBox && retryBox.y + retryBox.height <= navBox.y);
    token = false;
    await page.evaluate(() => { window.name = 'sem-sessao'; sessionStorage.clear(); });
    await page.reload();
    await page.waitForURL(/login/);
  });
});
