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

test('cadastro exige OTP emitido no privado pelo comando /codigo', () => {
  const page = read('cadastro.html');
  const script = read('assets/js/auth/register.js');
  const api = readApi('routes/api.js');
  assert.doesNotMatch(page, /btnEnviarCodigo/);
  assert.match(page, /id="displayName"/);
  assert.match(page, /id="codigo"[^>]*pattern="\[0-9\]\{6\}"/);
  assert.doesNotMatch(script, /auth\/otp\/enviar/);
  assert.match(script, /hasPrefill/);
  assert.match(script, /prefillParams\.get\('nome'\)/);
  assert.match(script, /prefillParams\.get\('telefone'\)/);
  assert.ok(script.includes('/auth/cadastrar'));
  assert.match(script, /codigo:\s*code/);
  assert.match(script, /UI\.passwordIssue\(password\)/);
  assert.match(read('assets/js/auth/auth-ui.js'), /Buffer\.byteLength|TextEncoder/);
  assert.match(page, /maxlength="128"/);
  assert.match(page, /assets\/js\/auth\/auth-ui\.js/);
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
  assert.match(api, /authInput\.validateLoginPayload\(req\.body\)/);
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
  const view = read('assets/js/ranking/ranking-view.js');
  const route = readApi('routes/ranking.js');
  const service = readApi('services/ranking-service.js');
  const publicUser = readApi('utils/public-user.js');

  assert.match(publicUser, /\btelefone,/);
  assert.match(publicUser, /telefoneOculto:\s+ocultarTelefone/);
  assert.match(publicUser, /usuarioBio\.bio/);
  assert.match(view, /F\.escapeHtml\(user\.bio\)/);
  assert.match(page, /modal-bio/);
  assert.match(view, /user\.telefoneOculto \?/);
  assert.match(route, /router\.get\('\/user\/ranking'/);
  assert.match(service, /dadosPublicosUsuario/);
  assert.doesNotMatch(service.slice(service.indexOf('const ranking ='), service.indexOf('const totalCarteiras')), /idWhatsApp:/);
});
test('admin usa login individual, role persistida e sessão JWT curta', () => {
  const page = read('admin.html');
  const script = readDist('assets/js/pages/admin.js');
  const api = readApi('routes/api.js');
  const model = readApi('models/Usuario.js');
  assert.ok(script.includes('/admin/login'));
  assert.match(page, /id="admin-email"/);
  assert.match(script, /JSON\.stringify\(\{ email, password \}\)/);
  assert.match(script, /sessionStorage\.setItem\('piro_admin_token', data\.token\)/);
  assert.doesNotMatch(script, /JSON\.stringify\(\{ key:/);
  assert.match(api, /payload\.tokenType !== 'admin-session'/);
  assert.match(api, /conta\.role !== 'admin'/);
  assert.match(api, /ADMIN_BOOTSTRAP_EMAIL/);
  assert.match(model, /role:\s*\{ type: String, enum: \['user', 'admin'\], default: 'user'/);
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
  assert.match(api, /authInput\.validateRecoveryPayload\(req\.body, parseNumeroWhatsApp, OTP_ERRO_GENERICO\)/);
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
  assert.match(config, /http:\/\/127\.0\.0\.1:3101\/api/);
  assert.match(config, /http:\/\/127\.0\.0\.1:3101\/health/);
  assert.doesNotMatch(config, /http:\/\/127\.0\.0\.1:3000\/api/);
  assert.doesNotMatch(config, /BOT_BRIDGE_SECRET|JWT_SECRET|MONGO_URI|ADMIN_KEY/);
});
