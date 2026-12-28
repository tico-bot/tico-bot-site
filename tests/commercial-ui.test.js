'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const website = path.join(root, 'apps/website');
const data = require('../apps/website/assets/data/commercial-plans.json');
const { normalizeCatalog, comparisonRows, paymentCommand, readCatalog, liveURL } = require('../apps/website/assets/js/pages/commercial-plans.js');

test('a área comercial é pública, acessível e incluída no build sem substituir o ranking', () => {
  const pages = ['tico.html', 'funcionalidades.html', 'planos.html'];
  const build = fs.readFileSync(path.join(root, 'tools/build-site.cjs'), 'utf8');
  for (const page of pages) {
    const source = fs.readFileSync(path.join(website, page), 'utf8');
    assert.ok(build.includes("'" + page + "'"));
    assert.match(source, /lang="pt-BR"/);
    assert.match(source, /name="viewport"/);
    assert.match(source, /class="com-skip" href="#conteudo"/);
    assert.match(source, /id="conteudo"/);
    for (const link of pages) assert.ok(source.includes('href="' + link + '"'));
    assert.doesNotMatch(source, /auth-guard|auth-pending|session-token|<script\b(?![^>]*\bsrc\s*=)|<style\b|\son[a-z]+\s*=/i);
  }
  const index = fs.readFileSync(path.join(website, 'index.html'), 'utf8');
  const login = fs.readFileSync(path.join(website, 'login.html'), 'utf8');
  assert.match(index, /href="tico.html"/);
  assert.match(index, /auth-pending/);
  assert.match(login, /href="tico.html"/);
  assert.match(login, /id="loginForm"/);
});

test('páginas de apresentação não inventam preços nem fluxo de pagamento', () => {
  const plans = fs.readFileSync(path.join(website, 'planos.html'), 'utf8');
  assert.match(plans, /gratuito, sem assinatura/);
  assert.match(plans, /conferência manual/i);
  assert.match(plans, /Gere seu pedido pelo site/);
  assert.match(plans, /Pix é feito pelo aplicativo do seu banco/);
  assert.match(plans, /O site não realiza transferências/);
  assert.match(plans, /Não existe confirmação automática nesta etapa/);
  assert.match(plans, /Após a aprovação manual, o Tico cuida/);
  assert.match(plans, /\/paguei CODIGO/);
  assert.match(plans, /não está à venda/);
  assert.doesNotMatch(plans.replace(/checkout-navigation\.js/g, 'navigation.js'), /R\$\s*\d|wa\.me\/\d|pix[\s-]*key|checkout/i);
  assert.doesNotMatch(plans, /assets\/js\/pages\/checkout\.js/);
  assert.match(plans, /<fieldset class="com-period"/);
  assert.match(plans, /<details>/);
});

test('catálogo publicado fornece preços e pacotes oficiais para os cinco períodos', () => {
  const result = normalizeCatalog(data);
  assert.ok(result);
  assert.deepEqual(result.plans.map(x => x.id), ['basic', 'support', 'community']);
  for (const plan of result.plans) {
    assert.deepEqual(plan.packages.map(x => x.months), [1, 2, 3, 6, 12]);
    for (const pkg of plan.packages) {
      assert.equal(pkg.amountCents + pkg.discountAmountCents, plan.amountCents * pkg.months);
      assert.ok(paymentCommand(plan.id, pkg.months));
    }
  }
  assert.equal(paymentCommand('support', 1), '/pagamento vip');
  assert.equal(paymentCommand('community', 12), '/pagamento comunidade 12m');
  assert.equal(paymentCommand('coin', 2), null);
  assert.equal(paymentCommand('basic', 7), null);
});

test('catálogo inválido ou contraditório é rejeitado e campos extras não são expostos', () => {
  const mutate = fn => { const clone = structuredClone(data); fn(clone); return normalizeCatalog(clone); };
  assert.equal(mutate(x => x.schemaVersion = 2), null);
  assert.equal(mutate(x => x.payment.confirmation = 'automatic'), null);
  assert.equal(mutate(x => x.privateFree = false), null);
  assert.equal(mutate(x => x.plans[0].packages[0].amountCents = 1), null);
  assert.equal(mutate(x => x.plans[1].inheritsPlan = 'community'), null);
  assert.equal(mutate(x => x.plans[0].benefitDescriptions[0] = {}), null);
  assert.equal(mutate(x => x.plans.push(x.plans[0])), null);
  const safe = mutate(x => { x.privateData = 'untrusted'; x.plans[0].pixKey = 'untrusted'; });
  assert.ok(safe);
  assert.equal(safe.privateData, undefined);
  assert.equal(safe.plans[0].pixKey, undefined);
});

test('consulta usa GET sem credenciais, aceita publicação offline e rejeita resposta de API inválida', async () => {
  let call;
  const result = await readCatalog(async (url, init) => {
    call = { url, init };
    return { ok: true, json: async () => data };
  }, 'assets/data/commercial-plans.json');
  assert.ok(result);
  assert.equal(call.url, 'assets/data/commercial-plans.json');
  assert.equal(call.init.method, 'GET');
  assert.equal(call.init.credentials, 'omit');
  assert.equal(call.init.redirect, 'error');
  assert.equal(call.init.headers, undefined);
  assert.equal(await readCatalog(async () => { throw new Error('offline'); }, '/public/plans'), null);
  assert.equal(await readCatalog(async () => ({ ok: true, json: async () => ({ bad: true }) }), '/public/plans'), null);
});

test('a URL pública não permite host inesperado ou pedido loopback de página hospedada', () => {
  const win = { TICO_API_PRODUCTION: 'https://tico-bot.example/api', TICO_API_BASE: 'https://tico-bot.example/api', location: { hostname: 'tico-bot.github.io' } };
  assert.equal(liveURL(win), 'https://tico-bot.example/api/public/plans');
  assert.equal(liveURL({ ...win, TICO_API_BASE: 'http://127.0.0.1:3000/api' }), 'https://tico-bot.example/api/public/plans');
  assert.equal(liveURL({ ...win, TICO_API_BASE: 'https://otro.example/api' }), null);
  assert.equal(liveURL({ ...win, TICO_API_BASE: 'https://tico-bot.example/api?token=x' }), null);
  assert.equal(liveURL({ ...win, TICO_API_BASE: 'http://127.0.0.1:3000/api', location: { hostname: 'localhost' } }), 'http://127.0.0.1:3000/api/public/plans');
});

test('tema comercial permite telas compactas e respeita redução de movimento', () => {
  const css = fs.readFileSync(path.join(website, 'assets/css/pages/commercial.css'), 'utf8');
  assert.match(css, /@media\(max-width: 720px\)/);
  assert.match(css, /@media\(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.com-table-scroll[^}]*overflow: auto/);
  assert.match(css, /\.com-period input:focus-visible/);
});


test('a comparação preserva todos os benefícios herdados do VIP Comunidade sem depender da redação', () => {
  const catalog = normalizeCatalog(data);
  assert.ok(catalog);
  const rows = comparisonRows(catalog);
  assert.deepEqual(rows.map(row => row.values), [
    ['1','1','2'], [true,true,true], [false,true,true], [false,true,true],
    [false,false,true], [false,false,true], [false,false,true]
  ]);
  const edited = structuredClone(data);
  edited.plans.forEach(plan => { plan.benefitDescriptions = ['Texto atualizado']; });
  assert.deepEqual(comparisonRows(normalizeCatalog(edited)), rows);
  const stale = structuredClone(data);
  delete stale.plans[2].benefitKeys;
  assert.equal(normalizeCatalog(stale), null);
  const invalidInheritance = structuredClone(data);
  invalidInheritance.plans[2].inheritsPlan = null;
  assert.equal(normalizeCatalog(invalidInheritance), null);
});
test('destaques da página de funcionalidades são comandos reais do catálogo público', () => {
  const source = fs.readFileSync(path.join(website, 'funcionalidades.html'), 'utf8');
  const catalog = require('../apps/website/assets/data/command-catalog.json');
  const commands = new Set(catalog.commands.flatMap(item => [item.command, ...item.aliases]));
  const examples = [...source.matchAll(/<code>\/([^\s<]+)[^<]*<\/code>/g)].map(item => item[1]);
  for (const command of examples) assert.ok(commands.has(command), command);
  assert.match(source, /DESTAQUE · FIGURINHA SONORA<\/span><code>\/sa<\/code>/);
  assert.ok(examples.includes('quiz')); assert.ok(examples.includes('traduzir')); assert.ok(examples.includes('antilink'));
});
