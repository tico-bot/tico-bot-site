'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const html = fs.readFileSync(path.join(website, 'admin.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'dist/assets/js/pages/admin.js'), 'utf8');
const source = html + '\\n' + script;
const adminCss = fs.readFileSync(path.join(website, 'assets/css/pages/admin.css'), 'utf8')
  + fs.readFileSync(path.join(website, 'assets/css/pages/admin-extensions.css'), 'utf8');
const designSystem = fs.readFileSync(path.join(website, 'assets/css/shared/design-system.css'), 'utf8');

for (const [campo, nome] of [
  ['botAtivo', 'Bot'],
  ['xpAtivo', 'XP'],
  ['antiLink', 'Anti-Link'],
  ['boasVindas', 'Boas-Vindas'],
]) {
  test(nome + ' mantém estado visível e acessível no cartão do grupo', () => {
    assert.ok(script.includes('data-campo='), 'o botão deve identificar o campo de configuração');
    assert.ok(script.includes('config?.' + campo), 'o estado ' + campo + ' deve ser renderizado');
    assert.match(script, /toggle-wrap/);
    assert.match(script, /toggle-status/);
    assert.match(script, /aria-pressed=/);
    assert.match(script, /data-label=/);
  });
}

test('os filtros avançados aparecem como interruptores individuais por grupo', () => {
  for (const [campo, nome] of [
    ['antiLinkGp', 'Anti-Convites'], ['antiPalavraAtivo', 'Anti-Palavrão'],
    ['antiVideoAtivo', 'Anti-Vídeo'], ['antiImgAtivo', 'Anti-Imagem'],
    ['antiAudioAtivo', 'Anti-Áudio'], ['antiDocAtivo', 'Anti-Documento'],
    ['antiContatoAtivo', 'Anti-Contato'], ['antiStickerAtivo', 'Anti-Figurinha'],
    ['antiLocAtivo', 'Anti-Localização'], ['antiCatalogoAtivo', 'Anti-Catálogo'],
    ['antiStatusGrupoAtivo', 'Anti-Status'], ['slowModeAtivo', 'Slow Mode'],
    ['antiFloodAtivo', 'Anti-Flood'],
  ]) {
    assert.ok(script.includes(`['${campo}'`), `${nome} deve estar disponível no painel`);
  }
  assert.match(script, /grupo-filtros-heading/);
  assert.match(script, /data-campo=\\?\"\$\{campo\}/);
});

test('a opção Tradicional só aparece quando a API do Render está selecionada', () => {
  assert.match(script, /window\.TICO_API_MODE !== 'local'/);
  assert.match(script, /value="tradicional"[\s\S]*?Tradicional/);
  assert.match(script, /value="interativo"[\s\S]*?Interativo/);
});

test('o seletor oferece VIP manual e retorno ao plano automático', () => {
  assert.match(script, /grupo-plano-select/);
  assert.match(script, /planoAcessoManual/);
  assert.match(script, /VIP manual · acesso completo/);
  assert.match(script, /Automatico|automatico/);
});

test('o botão de sincronização deixa explícito que força uma nova verificação', () => {
  assert.match(html, /Verificar Grupos Agora/);
  assert.match(script, /aria-busy/);
  assert.match(script, /Verificando grupos/);
});

test('o design system mantém foco visível e respeita movimento reduzido', () => {
  assert.match(designSystem, /focus-visible/);
  assert.match(designSystem, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(designSystem, /button:not\(\.toggle\)/);
});

test('os interruptores mantêm formato horizontal e layout responsivo', () => {
  assert.match(adminCss, /\.toggle\s*\{[\s\S]*?width:\s*44px;[\s\S]*?height:\s*25px;[\s\S]*?border-radius:\s*999px !important;/);
  assert.match(adminCss, /\.toggle\.on::after/);
  assert.match(adminCss, /\.toggle-wrap\.is-active \.toggle-status/);
  assert.match(adminCss, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
});

test('o texto acompanha a ativação e o rollback quando a API falha', () => {
  assert.match(script, /function atualizarVisualToggle\(btn, ativo\)/);
  assert.match(script, /estado\.textContent = ativo \? 'Ligado' : 'Desligado'/);
  assert.match(script, /atualizarVisualToggle\(btn, novoValor\)/);
  assert.match(script, /atualizarVisualToggle\(btn, !novoValor\)/);
});
