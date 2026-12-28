'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const API = path.join(ROOT, 'apps', 'api', 'src');
const DIST = path.join(ROOT, 'dist');

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

test('Painel Admin oferece uma área de Cobrança no desktop e no mobile', () => {
  const html = read(path.join(WEBSITE, 'admin.html'));
  assert.match(html, /data-aba="cobranca"/);
  assert.match(html, /id="aba-cobranca"/);
  assert.match(html, /id="billing-stat-pending"/);
  assert.match(html, /id="billing-stat-revenue"/);
  assert.match(html, /id="billing-payment-rows"/);
  assert.match(html, /id="billing-subscription-rows"/);
  assert.match(html, /admin-billing\.css/);
});

test('o módulo de cobrança pesquisa, pagina, confirma Pix pendente e retoma ativação bloqueada', () => {
  const script = read(path.join(WEBSITE, 'assets/js/admin/page/08-billing-part.js'));
  assert.match(script, /\/admin\/billing\//);
  assert.match(script, /data-billing-action="approve"/);
  assert.match(script, /data-billing-action="reject"/);
  assert.match(script, /data-billing-action="resume"/);
  assert.match(script, /payment\.status === 'approved' && payment\.canRetryFulfillment === true/);
  assert.match(script, /!payment\.freeTransfer && Number\(payment\.amountCents\) > 0/);
  assert.match(script, /payment\.status === 'pending_review'/);
  assert.match(script, /abrirModal\(/);
  assert.match(script, /billing-payment-next/);
  assert.match(script, /billing-subscription-next/);
});

test('a API de cobrança está protegida por sessão administrativa e usa a ponte HMAC', () => {
  const api = read(path.join(API, 'routes/api.js'));
  const route = read(path.join(API, 'routes/api.admin-billing.js'));
  const bridge = read(path.join(API, 'services/bot-bridge.js'));
  assert.match(api, /router\.use\('\/admin\/billing', adminAuth, createAdminBillingRouter\(botBridge\)\)/);
  for (const endpoint of ['overview', 'payments', 'subscriptions', 'payment-action']) {
    assert.ok(route.includes("router.post('/" + endpoint + "'"), 'endpoint ausente: ' + endpoint);
  }
  assert.match(bridge, /createHmac\('sha256'/);
  assert.match(bridge, /getBillingOverview/);
  assert.match(bridge, /runBillingPaymentAction/);
});

test('o build publicado inclui a central e os estilos, sem expor fontes administrativas', () => {
  assert.match(read(path.join(DIST, 'admin.html')), /id="aba-cobranca"/);
  assert.match(read(path.join(DIST, 'assets/js/pages/admin.js')), /carregarPainelCobranca/);
  assert.ok(fs.existsSync(path.join(DIST, 'assets/css/pages/admin-billing.css')));
  assert.equal(fs.existsSync(path.join(DIST, 'assets/js/admin/page/08-billing-part.js')), false);
});
