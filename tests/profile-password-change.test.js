'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'apps/website/perfil.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'apps/website/assets/js/pages/profile-password.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'apps/website/assets/css/pages/profile-password.css'), 'utf8');

test('account editor exposes the private WhatsApp password-change flow', () => {
  assert.match(html, /profile-edit-tab-account/);
  assert.match(html, /\/codigosenha/);
  assert.match(html, /password-change-code/);
  assert.match(html, /password-change-new/);
  assert.match(html, /password-change-confirm/);
  assert.match(html, /profile-password\.js/);
  assert.match(html, /profile-password\.css/);
});

test('password-change frontend confirms the code and matching new password', () => {
  assert.match(script, /\/auth\/alterar-senha-otp/);
  assert.match(script, /Authorization:\s*'Bearer '\s*\+\s*token/);
  assert.match(script, /novaSenha\.length < 10/);
  assert.match(script, /new TextEncoder\(\)\.encode\(novaSenha\)/);
  assert.match(script, /novaSenha !== confirmacao/);
  assert.match(script, /sessionStorage\.removeItem\('piro_jwt'\)/);
  assert.match(script, /sessionStorage\.removeItem\('piro_admin_token'\)/);
  assert.match(script, /window\.location\.replace\('login\.html'\)/);
});

test('password-change panel has responsive dark-theme styles', () => {
  assert.match(styles, /\.profile-password-security/);
  assert.match(styles, /background:\s*rgba\(0, 0, 0, \.38\)/);
  assert.match(styles, /@media \(max-width: 560px\)/);
});
