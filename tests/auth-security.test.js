'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const API = path.join(ROOT, 'apps', 'api');
const read = file => fs.readFileSync(path.join(WEBSITE, file), 'utf8');
const readApi = file => fs.readFileSync(path.join(API, 'src', file), 'utf8');
const readDist = file => fs.readFileSync(path.join(ROOT, 'dist', file), 'utf8');

test('cadastro envia OTP e exige código no pedido de cadastro', () => {
  const page = read('cadastro.html');
  const script = read('assets/js/auth/register.js');
  const api = readApi('routes/api.js');
  assert.match(page, /id="btnEnviarCodigo"/);
  assert.match(page, /id="codigo"[^>]*pattern="\[0-9\]\{6\}"/);
  assert.ok(script.includes('/auth/otp/enviar'));
  assert.ok(script.includes('/auth/cadastrar'));
  assert.match(script, /codigo,/);
  assert.match(script, /password\.length < 10/);
  assert.match(page, /maxlength="72"/);
  assert.match(script, /sessionStorage\.setItem\('piro_jwt'/);
  assert.match(api, /router\.post\('\/auth\/otp\/enviar'/);
});

test('login envia identifier no contrato esperado e mantém JWT apenas na sessão', () => {
  const page = read('login.html');
  const script = read('assets/js/auth/login.js');
  const api = readApi('routes/api.js');
  assert.match(script, /JSON\.stringify\(\{ identifier, password \}\)/);
  assert.match(script, /sessionStorage\.setItem\('piro_jwt', data\.jwt\)/);
  assert.match(script, /localStorage\.removeItem\('jwt'\)/);
  assert.doesNotMatch(script, /localStorage\.setItem\('jwt'/);
  assert.match(page, /assets\/js\/core\/api-config\.js/);
  assert.match(api, /const \{ identifier, username, password \} = req\.body \|\| \{\}/);
  assert.match(api, /rateLimitLogin/);
  assert.match(api, /DUMMY_PASSWORD_HASH/);
});

test('perfil controla privacidade do telefone e consome bio fornecida pela API', () => {
  const page = read('perfil.html');
  const script = read('assets/js/pages/profile.js');
  const api = readApi('routes/api.js');
  assert.match(page, /id="mostrar-telefone-publico"/);
  assert.ok(script.includes('/user/privacy'));
  assert.match(script, /mostrarTelefonePublico: checkbox\.checked/);
  assert.match(script, /u\.mostrarTelefonePublico !== false/);
  assert.match(script, /u\.bio/);
  assert.ok(api.includes("router.patch('/user/privacy', auth"));
  assert.match(api, /mostrarTelefonePublico: usuario\.mostrarTelefonePublico !== false/);
  assert.match(api, /bio:\s+usuario\.bio/);
});

test('ranking aplica privacidade e fornece dados seguros para a interface', () => {
  const page = read('index.html');
  const script = read('assets/js/pages/ranking.js');
  const api = readApi('routes/api.js');
  assert.match(api, /telefone:\s+publico\.telefone/);
  assert.match(api, /telefoneOculto:\s+publico\.telefoneOculto/);
  assert.match(api, /bio:\s+publico\.bio/);
  assert.match(script, /escapeHtml\(u\.bio\)/);
  assert.match(page, /modal-bio/);
  assert.match(script, /user\.telefoneOculto \?/);
  const rankingStart = api.indexOf("router.get('/user/ranking'");
  const rankingEnd = api.indexOf('// GET /api/user/ranking/grupo', rankingStart);
  assert.notEqual(rankingStart, -1);
  assert.notEqual(rankingEnd, -1);
  assert.doesNotMatch(api.slice(rankingStart, rankingEnd), /idWhatsApp:\s+a\._id/);
});

test('admin usa sessão JWT curta e exige token adicional para operações de contas', () => {
  const page = read('admin.html');
  const script = readDist('assets/js/pages/admin.js');
  const api = readApi('routes/api.js');
  assert.ok(script.includes('/admin/login'));
  assert.match(script, /sessionStorage\.setItem\('piro_admin_token', data\.token\)/);
  assert.doesNotMatch(script, /sessionStorage\.setItem\('piro_admin_key'/);
  assert.match(script, /x-contas-key/);
  assert.match(script, /x-contas-token/);
  assert.ok(api.includes("router.post('/admin/login'"));
  assert.match(api, /expiresIn: '1h'/);
  assert.ok(api.includes("router.get('/admin/contas', adminAuth, contasAuth"));
  assert.match(api, /adminSessionId !== req\.admin\?\.sessionId/);
  assert.match(page, /assets\/js\/pages\/admin\.js/);
});

test('recuperação usa OTP por mensagem privada através da ponte assinada', () => {
  const page = read('recuperar.html');
  const script = read('assets/js/auth/recovery.js');
  const api = readApi('routes/api.js');
  const bridge = readApi('services/bot-bridge.js');
  assert.match(page, /conversa privada do WhatsApp/);
  assert.match(script, /novaSenha\.length < 10 \|\| novaSenha\.length > 128/);
  assert.match(api, /novaSenha\.length < 10 \|\| novaSenha\.length > 128/);
  assert.match(api, /await botBridge\.assertAvailable\(\)/);
  assert.match(api, /botBridge\.sendMessage\(\{ jid: jidDestino/);
  assert.match(bridge, /X-Tico-Signature/);
  assert.match(bridge, /X-Tico-Nonce/);
  assert.doesNotMatch(api, /require\(['"]\.\.\/bot['"]\)/);
  assert.doesNotMatch(api, /require\(['"]\.\.\/router['"]\)/);
});

test('o frontend não contém segredos ou caminhos internos do backend', () => {
  const config = read('assets/js/core/api-config.js');
  assert.match(config, /https:\/\/tico-bot-mt64\.onrender\.com\/api/);
  assert.match(config, /http:\/\/127\.0\.0\.1:3000\/api/);
  assert.doesNotMatch(config, /BOT_BRIDGE_SECRET|JWT_SECRET|MONGO_URI|ADMIN_KEY/);
});
