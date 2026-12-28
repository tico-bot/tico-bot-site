'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const read = file => fs.readFileSync(path.join(WEBSITE, file), 'utf8');

const protectedPages = [
  'index.html',
  'perfil.html',
  'grupos.html',
  'ticobox.html',
  'ppp.html',
  'Jogos/cassino.html',
  'Jogos/corrida.html',
  'Jogos/minas.html',
  'Jogos/slots.html',
  'Jogos/cara-ou-coroa.html',
];

test('todas as telas internas validam a sessão sem bloquear o conteúdo quando o JWT ainda não expirou', () => {
  for (const page of protectedPages) {
    const html = read(page);
    const prefix = page.startsWith('Jogos/') ? '../assets' : 'assets';
    assert.ok(html.includes(prefix + '/js/core/auth-pending.js'), page + ': esconde conteúdo antes da validação');
    assert.ok(html.includes(prefix + '/css/shared/auth-guard.css'), page + ': aplica bloqueio visual inicial');
    assert.ok(html.includes(prefix + '/js/core/api-config.js'), page + ': carrega primeiro a configuração da API');
    assert.ok(html.includes(prefix + '/js/core/auth-guard.js'), page + ': aplica proteção de rota');
    assert.ok(html.indexOf('api-config.js') < html.indexOf('auth-guard.js'), page + ': a API deve ser configurada primeiro');
    assert.ok(html.indexOf('auth-guard.js') < html.indexOf('floating-nav.js'), page + ': a sessão é verificada antes da navegação');
  }
});

test('Login, Cadastro e Recuperação permanecem públicas; Admin mantém seu próprio login', () => {
  for (const page of ['login.html', 'cadastro.html', 'recuperar.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /auth-guard\.js/u, page + ': rota pública');
    assert.doesNotMatch(html, /auth-pending\.js/u, page + ': não deve bloquear o próprio acesso');
  }
  assert.match(read('admin.html'), /id="admin-email"/u, 'o painel mantém seu formulário administrativo próprio');
  assert.match(read('cassino.html'), /url=Jogos\/cassino\.html/u, 'o endereço antigo leva à rota de jogos protegida');
  assert.match(read('corrida.html'), /url=Jogos\/corrida\.html/u, 'o endereço antigo leva à rota de jogo protegida');
});

test('o guard valida tokens na API, respeita a API local e preserva o link mágico do Perfil', () => {
  const guard = read('assets/js/core/auth-guard.js');
  const earlyScript = read('assets/js/core/auth-pending.js');
  const styles = read('assets/css/shared/auth-guard.css');

  assert.match(guard, /\/user\/me/u);
  assert.match(guard, /\/admin\/verify/u);
  assert.match(guard, /piro_jwt/u);
  assert.match(guard, /piro_admin_token/u);
  assert.match(guard, /window\.location\.replace\(destination\.href\)/u);
  assert.match(guard, /login\.html/u);
  assert.doesNotMatch(guard, /targetAddressSpace/u);
  assert.match(read('assets/js/core/api-config.js'), /options\.targetAddressSpace = 'loopback'/u);
  assert.match(guard, /isMagicProfileLink/u);
  assert.match(guard, /URLSearchParams\(window\.location\.search\)\.has\('token'\)/u);
  assert.match(guard, /root\.classList\.remove\('auth-pending'\)/u);
  assert.match(guard, /function jwtExpiresAt\(token\)/u, 'verifica localmente a expiração do JWT para renderizar sem esperar o Render');
  assert.match(guard, /if \(optimisticMember\) \{[\s\S]*?root\.classList\.remove\('auth-pending'\)[\s\S]*?publishAuthState\(true, false, true\)/u,
    'um token de membro ainda válido libera imediatamente a estrutura da página');
  assert.match(guard, /verified: response\.ok \|\| rejected/u,
    'apenas uma rejeição explícita da API invalida a sessão em segundo plano');
  assert.match(guard, /: optimisticMember/u,
    'uma falha temporária da API não deve esconder a página nem forçar logout');
  assert.match(guard, /AbortSignal\?\.timeout/u);
  assert.match(earlyScript, /auth-pending/u);
  assert.match(styles, /html\.auth-pending body/u);
  assert.match(styles, /visibility:\s*hidden/u);
});

test('o Login e o Cadastro não redirecionam com base apenas na presença de um token antigo', () => {
  for (const file of ['assets/js/auth/login.js', 'assets/js/auth/register.js']) {
    const script = read(file);
    assert.match(script, /await window\.fetch\(API \+ '\/user\/me'/u);
    assert.match(script, /if \(response\.ok && sessionStorage\.getItem\('piro_jwt'\) === existingToken\)/u);
    assert.match(script, /response\.status === 401 \|\| response\.status === 403/u);
    assert.match(script, /AbortSignal\?\.timeout/u);
  }
});

test('Recuperação usa o sistema visual compartilhado e mantém o contrato de OTP da API', () => {
  const html = read('recuperar.html');
  const script = read('assets/js/auth/recovery.js');
  const styles = read('assets/css/pages/auth-recovery.css');

  assert.match(html, /class="auth-shell auth-shell--recovery"/u);
  assert.match(html, /id="idWhatsApp"/u);
  assert.match(html, /id="codigo"/u);
  assert.match(html, /id="novaSenha"/u);
  assert.match(html, /id="confirmarSenha"/u);
  assert.match(html, /!recuperar/u);
  assert.match(html, /assets\/js\/auth\/auth-ui\.js/u);
  assert.match(html, /assets\/css\/pages\/auth-pro\.css/u);
  assert.match(html, /assets\/css\/pages\/auth-recovery\.css/u);
  assert.ok(html.indexOf('auth-ui.js') < html.indexOf('recovery.js'));

  assert.match(script, /\/auth\/recuperar/u);
  assert.match(script, /novaSenha\.length < 10 \|\| novaSenha\.length > 128/u);
  assert.match(script, /UI\.passwordIssue\(novaSenha\)/u);
  assert.match(script, /novaSenha !== confirmacao/u);
  assert.match(script, /JSON\.stringify\(payload\)/u);
  assert.match(styles, /\.auth-help-card/u);
  assert.match(styles, /max-width:\s*760px/u);
  assert.match(styles, /prefers-reduced-motion/u);
});
