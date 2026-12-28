'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const API = path.join(ROOT, 'apps', 'api');
const DIST = path.join(ROOT, 'dist');
const ADMIN_PARTS = [
  'assets/js/admin/page/01-panel-part.js',
  'assets/js/admin/page/01a-group-part.js',
  'assets/js/admin/page/02-panel-part.js',
  'assets/js/admin/page/03-panel-part.js',
  'assets/js/admin/page/04-panel-part.js',
  'assets/js/admin/page/04a-user-directory-part.js',
  'assets/js/admin/page/04b-user-profile-part.js',
  'assets/js/admin/page/05-panel-part.js',
  'assets/js/admin/page/06-panel-part.js',
  'assets/js/admin/page/06a-account-blocking-part.js',
  'assets/js/admin/page/06a-ppp-moderation-part.js',
  'assets/js/admin/page/07-panel-part.js',
  'assets/js/admin/page/08-billing-part.js',
  'assets/js/admin/page/09-anti-link-audit-part.js',
  'assets/js/admin/page/10-anti-link-audit-timeline-part.js',
];

function readWebsite(relativePath) {
  return fs.readFileSync(path.join(WEBSITE, relativePath), 'utf8');
}
function readDist(relativePath) {
  return fs.readFileSync(path.join(DIST, relativePath), 'utf8');
}
function readApi(relativePath) {
  return fs.readFileSync(path.join(API, relativePath), 'utf8');
}

test('o monorepo mantém website, API, testes e ferramentas em áreas separadas', () => {
  for (const directory of [
    'apps/website/assets/css/pages',
    'apps/website/assets/css/shared',
    'apps/website/assets/js/core',
    'apps/website/assets/js/auth',
    'apps/website/assets/js/games',
    'apps/website/assets/js/pages',
    'apps/website/assets/js/ranking',
    'apps/website/assets/js/ppp',
    'apps/website/assets/js/admin',
    'apps/website/assets/images/pets',
    'apps/api/src/routes',
    'apps/api/src/config',
    'apps/api/src/services',
    'apps/api/src/models',
    'apps/api/src/utils',
    'apps/api/src/data',
    'tests',
    'tools',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, directory)), 'pasta ausente: ' + directory);
  }
  for (const file of ['package.json', '.env.example']) {
    assert.ok(fs.existsSync(path.join(API, file)), 'arquivo ausente: ' + file);
  }
  assert.ok(fs.existsSync(path.join(ROOT, '.github/workflows/pages.yml')), 'workflow de publicação do website ausente');
  assert.equal(fs.existsSync(path.join(ROOT, 'render.yaml')), false,
    'o website não deve definir um segundo serviço backend no Render; o backend unificado é publicado pelo repositório Tico Media API');
});

test('as páginas públicas usam scripts externos e não contêm handlers inline', () => {
  const pages = [
    'index.html', 'perfil.html', 'ppp.html', 'admin.html', 'login.html',
    'cadastro.html', 'recuperar.html', 'ticobox.html', 'perguntas.html', 'cassino.html', 'corrida.html',
    'Jogos/cassino.html', 'Jogos/slots.html', 'Jogos/corrida.html', 'Jogos/minas.html', 'Jogos/cara-ou-coroa.html',
  ];
  for (const page of pages) {
    const html = readWebsite(page);
    assert.doesNotMatch(html, /<script\b(?![^>]*\bsrc\s*=)[^>]*>/i, page);
    assert.doesNotMatch(html, /<style\b/i, page);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, page);
    assert.match(html, /<script\b[^>]*\bsrc\s*=/i, page);
  }
});

test('as partes do painel administrativo têm menos de 400 linhas', () => {
  for (const part of ADMIN_PARTS) {
    const lines = readWebsite(part).split(/\r?\n/).length;
    assert.ok(lines <= 400, part + ' contém ' + lines + ' linhas');
  }
});

test('o build recompõe o painel na ordem exata das partes-fonte', () => {
  const expected = ADMIN_PARTS.map(readWebsite).join('\n');
  assert.equal(readDist('assets/js/pages/admin.js'), expected);
});

test('o artefato público não inclui API, segredos, testes ou ferramentas internas', () => {
  for (const hiddenPath of ['tests', 'tools', 'apps', 'node_modules', '.env', 'package.json', 'render.yaml', 'assets/js/admin/page']) {
    assert.equal(fs.existsSync(path.join(DIST, hiddenPath)), false, hiddenPath + ' não deve ser publicado');
  }
  assert.equal(fs.existsSync(path.join(DIST, 'assets/js/pages/admin.js')), true);
  assert.equal(fs.existsSync(path.join(DIST, 'assets/js/admin/inventory-catalog.js')), true);
});

test('a publicação usa exclusivamente dist e não mantém cópias geradas na raiz', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8');
  const build = fs.readFileSync(path.join(ROOT, 'tools/build-site.cjs'), 'utf8');
  assert.match(workflow, /upload-pages-artifact@/);
  assert.match(workflow, /path:\s*[\"']?dist[\"']?/);
  assert.doesNotMatch(build, /publishPagesRoot/);
  for (const generatedPath of [
    'index.html', 'perfil.html', 'ppp.html', 'admin.html', 'login.html',
    'cadastro.html', 'recuperar.html', 'ticobox.html', 'perguntas.html', 'cassino.html', 'corrida.html',
    'favicon.ico', 'Jogos', 'assets', '_config.yml',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, generatedPath)), false, generatedPath + ' não deve existir como cópia gerada na raiz');
  }
  for (const sourcePage of ['index.html', 'perfil.html', 'ppp.html', 'admin.html', 'ticobox.html', 'perguntas.html', 'Jogos/cassino.html', 'Jogos/corrida.html', 'Jogos/minas.html']) {
    assert.equal(fs.existsSync(path.join(WEBSITE, sourcePage)), true, sourcePage + ' permanece na fonte');
    assert.equal(fs.existsSync(path.join(DIST, sourcePage)), true, sourcePage + ' é publicado a partir do build');
  }
  assert.equal(fs.existsSync(path.join(ROOT, 'docs/architecture.md')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'docs/operations.md')), true);
});

test('a API não carrega o bot nem os handlers internos do WhatsApp', () => {
  const api = readApi('src/routes/api.js');
  const bridge = readApi('src/services/bot-bridge.js');
  assert.match(api, /require\('\.\.\/services\/bot-bridge'\)/);
  for (const forbidden of ["require('../bot')", "require('../router')", "require('../handlers/", "require('../scripts/"]) {
    assert.equal(api.includes(forbidden), false, 'dependência interna proibida: ' + forbidden);
  }
  assert.match(bridge, /createHmac\('sha256'/);
  assert.match(bridge, /X-Tico-Nonce/);
  assert.match(bridge, /AbortSignal\.timeout/);
});

test('o inventário do painel usa um catálogo serializado, sem iniciar handlers do bot', () => {
  const source = readApi('src/utils/adminInventory.js');
  const catalog = JSON.parse(readApi('src/data/admin-inventory-catalogs.json'));
  assert.match(source, /admin-inventory-catalogs\.json/);
  assert.equal(Object.keys(catalog.CATALOGO_PESCA).length, 176);
  assert.equal(Object.keys(catalog.ITENS_LOJA).length, 56);
  assert.doesNotMatch(source, /require\(['"]\.\.\/handlers/);
});


test('todos os ecrãs públicos usam o seletor visual partilhado, inclusive campos dinâmicos', () => {
  const pages = [
    'index.html', 'perfil.html', 'ppp.html', 'admin.html',
    'login.html', 'cadastro.html', 'recuperar.html', 'ticobox.html', 'perguntas.html', 'cassino.html', 'corrida.html',
    'Jogos/cassino.html', 'Jogos/slots.html', 'Jogos/corrida.html',
    'Jogos/minas.html', 'Jogos/cara-ou-coroa.html',
  ];
  const component = readWebsite('assets/js/core/custom-selects.js');
  const styles = readWebsite('assets/css/shared/custom-selects.css');

  assert.doesNotThrow(() => new Function(component));
  assert.match(component, /new MutationObserver/);
  assert.match(component, /role', 'combobox'/);
  assert.match(component, /role', 'listbox'/);
  assert.match(component, /dispatchEvent\(new Event\('change'/);
  assert.match(component, /ArrowDown/);
  assert.match(component, /Escape/);
  assert.match(component, /TicoCustomSelects/);
  assert.match(styles, /\.tico-select__menu/);
  assert.match(styles, /\.tico-select__option\[aria-selected="true"\]/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);

  for (const page of pages) {
    const html = readDist(page);
    const prefix = page.startsWith('Jogos/') ? '../assets' : 'assets';
    assert.ok(html.includes(prefix + '/css/shared/custom-selects.css'), page + ' deve carregar o tema dos seletores');
    assert.ok(html.includes(prefix + '/js/core/custom-selects.js'), page + ' deve carregar o componente');
    assert.ok(html.indexOf('custom-selects.js') < html.indexOf('</head>'), page + ' deve inicializar o componente antes dos scripts da página');
  }
  assert.ok(readWebsite('Jogos/cara-ou-coroa.html').includes('<select id="grupo-select">'), 'o select original continua ligado à API');
  assert.ok(component.length < 26000, 'o componente compartilhado mantém tamanho controlado');
});

test('o Ranking apresenta somente a classificação global e não oferece o modo ao vivo', () => {
  const html = readWebsite('index.html');
  const script = readWebsite('assets/js/pages/ranking.js');
  const styles = readWebsite('assets/css/pages/ranking.css');
  assert.doesNotMatch(html, /Ativar ao vivo|id="live-badge"|id="live-progress"|live-progress-track/);
  assert.doesNotMatch(script, /liveBadge|liveActive|cycleLive|startLive|MODO "AO VIVO"/);
  assert.doesNotMatch(styles, /live-badge|live-dot|live-progress|live-pulse/);
  assert.doesNotMatch(html, /Ranking por Grupo|grupo-select|search-grupo|tab-grupo|refresh-grupo|stat-groups/);
  assert.doesNotMatch(script, /loadGrupos|loadGrupoRanking|ranking\/grupo|grupo-select|refresh-grupo|search-grupo/);
  assert.doesNotMatch(styles, /group-filter|group-select-wrap|group-meta|tab-btn|tabs-wrap/);
  assert.match(html, /id="refresh-global"/, 'a atualização manual continua disponível');
  assert.match(html, /id="search-global"/, 'a pesquisa global continua disponível');
});

test('o design system centraliza cores e dimensões herdadas pelas páginas', () => {
  const css = readWebsite('assets/css/shared/design-system.css');
  for (const token of [
    '--bg:', '--surface:', '--surface2:', '--surface3:',
    '--roxo:', '--mint:', '--vermelho:', '--amarelo:',
    '--text:', '--muted:', '--muted2:', '--radius:',
  ]) {
    assert.ok(css.includes(token), 'token ausente: ' + token);
  }
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /:focus-visible/);
});
