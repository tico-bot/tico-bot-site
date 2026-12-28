'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', 'apps', 'website');
const read = file => fs.readFileSync(path.join(website, file), 'utf8');

test('Login possui estrutura semântica, estados acessíveis e navegação para cadastro e recuperação', () => {
  const html = read('login.html');
  const css = read('assets/css/pages/auth-pro.css');
  const script = read('assets/js/auth/login.js');

  assert.match(html, /class="auth-shell auth-shell--login"/);
  assert.match(html, /aria-labelledby="login-title"/);
  assert.match(html, /id="loginError"[^>]*role="alert"/);
  assert.match(html, /id="loginInfo"[^>]*role="status"/);
  assert.match(html, /href="cadastro\.html"/);
  assert.match(html, /href="recuperar\.html"/);
  assert.match(html, /aria-controls="password"/);
  assert.match(css, /\.auth-showcase/);
  assert.match(css, /\.auth-panel/);
  assert.match(script, /TicoAuthUI/);
  assert.match(script, /JSON\.stringify\(\{ identifier, password \}\)/);
});

test('Cadastro agrupa confirmação do WhatsApp e credenciais em etapas distintas', () => {
  const html = read('cadastro.html');
  const recoveryHtml = read('recuperar.html');
  const script = read('assets/js/auth/register.js');
  const css = read('assets/css/pages/auth-pro.css');

  assert.match(html, /class="auth-shell auth-shell--register"/);
  assert.match(html, /register-phone-title/);
  assert.match(html, /placeholder="\+351 912 345 678"/);
  assert.match(html, /maxlength="24"/);
  assert.match(recoveryHtml, /placeholder="\+351 912 345 678"/);
  assert.match(recoveryHtml, /maxlength="24"/);
  assert.match(html, /inputmode="tel"/);
  assert.match(html, /register-credentials-title/);
  for (const id of ['idWhatsApp', 'displayName', 'codigo', 'email', 'username', 'password', 'passwordConfirm', 'btnCadastrar']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /autocomplete="one-time-code"/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /class="auth-message hidden"[^>]*role="status"/);
  assert.match(html, /assets\/js\/auth\/auth-ui\.js/);
  assert.match(css, /\.auth-fields-grid/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.doesNotMatch(script, /\/auth\/otp\/enviar/);
  assert.match(script, /\/auth\/cadastrar/);
  assert.match(html, /\/codigo/);
  assert.match(script, /displayName/);
  assert.match(script, /UI\.passwordIssue\(password\)/);
});

test('o módulo comum de autenticação concentra estados, mensagens, senha e normalização', () => {
  const source = read('assets/js/auth/auth-ui.js');
  const sandbox = { TicoIcons: { svg: name => '<svg data-icon="' + name + '"></svg>' } };
  new Function('window', source)(sandbox);

  assert.equal(typeof sandbox.TicoAuthUI.setBusy, 'function');
  assert.equal(typeof sandbox.TicoAuthUI.setMessage, 'function');
  assert.equal(typeof sandbox.TicoAuthUI.bindPasswordToggle, 'function');
  assert.equal(sandbox.TicoAuthUI.normalizePhone('+55 (65) 99999-1234'), '5565999991234');
  assert.equal(sandbox.TicoAuthUI.normalizePhone('+351 912 345 678'), '351912345678');
  assert.equal(sandbox.TicoAuthUI.passwordIssue('secure-password-123'), '');
  assert.match(sandbox.TicoAuthUI.passwordIssue('short'), /10 caracteres/u);
  assert.match(sandbox.TicoAuthUI.passwordIssue('😀'.repeat(19)), /72 bytes/u);
});

test('login e cadastro compartilham identidade comercial, sem alterar os contratos de autenticação', () => {
  const style = read('assets/css/pages/auth-commercial.css');
  for (const file of ['login.html', 'cadastro.html']) {
    const html = read(file);
    assert.match(html, /class="auth-page commercial-page auth-commercial"/);
    assert.match(html, /assets\/css\/pages\/commercial\.css/);
    assert.match(html, /assets\/css\/pages\/auth-commercial\.css/);
    assert.match(html, /class="com-header auth-commercial-header"/);
    assert.match(html, /href="tico\.html" class="com-brand"/);
    assert.match(html, /src="favicon\.png"/);
    assert.match(html, /href="#conteudo"/);
    assert.match(html, /class="auth-footer auth-commercial-alternate"/);
    assert.match(html, /autocomplete="(?:current-password|new-password)"/);
  }
  const register = read('cadastro.html');
  assert.match(register, /id="code-guide"/);
  assert.match(register, /aria-describedby="code-hint code-guide"/);
  assert.match(register, /<code>\/codigo<\/code>/);
  assert.match(style, /@media \(max-width: 760px\)/);
  assert.match(style, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(style, /aria-invalid="true"/);
  assert.match(style, /order: -1/);
  assert.match(read('recuperar.html'), /auth-commercial\.css/);
  assert.match(read('recuperar.html'), /<code>\/recuperar<\/code>/);
});
