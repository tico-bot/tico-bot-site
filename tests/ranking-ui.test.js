'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const API = path.join(ROOT, 'apps', 'api');

function read(base, relative) {
  return fs.readFileSync(path.join(base, relative), 'utf8');
}

function lines(value) {
  return value.split(/\r?\n/).length;
}

test('Ranking mantém frontend separado em módulos pequenos e carregados na ordem correta', () => {
  const html = read(WEBSITE, 'index.html');
  const scripts = [
    'assets/js/core/profile-avatar.js',
    'assets/js/ranking/ranking-format.js',
    'assets/js/ranking/ranking-view.js',
    'assets/js/pages/ranking.js',
  ];
  const styles = [
    'assets/css/pages/ranking-base.css',
    'assets/css/pages/ranking-board.css',
    'assets/css/pages/ranking-avatar.css',
    'assets/css/pages/ranking-dialog.css',
  ];

  assert.match(html, /Ranking da comunidade/);
  assert.match(html, /id="podium-global"/);
  assert.match(html, /id="list-global"/);
  assert.match(html, /id="search-global"/);
  assert.match(html, /data-sort="xp"/);
  assert.match(html, /data-sort="gold"/);
  assert.match(html, /data-sort="mensagens"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /id="modal-overlay"/);
  assert.match(html, /assets\/css\/pages\/ranking\.css/);
  assert.match(html, /ranking-view\.js\?v=20261228-phone-display/);

  for (const script of scripts) {
    const source = read(WEBSITE, script);
    assert.ok(lines(source) <= 400, script + ' deve permanecer modular');
    assert.doesNotThrow(() => new Function(source), script + ' deve ter sintaxe válida');
    assert.ok(html.includes(script), script + ' deve ser carregado na página');
  }
  for (const stylesheet of styles) {
    const source = read(WEBSITE, stylesheet);
    assert.ok(lines(source) <= 400, stylesheet + ' deve permanecer modular');
    if (stylesheet === styles[3]) assert.match(source, /@media/);
  }

  const imports = read(WEBSITE, 'assets/css/pages/ranking.css');
  for (const stylesheet of styles.map(value => path.basename(value))) {
    assert.ok(imports.includes(stylesheet), stylesheet + ' deve integrar a folha principal');
  }
  const responsive = read(WEBSITE, 'assets/css/pages/ranking-dialog.css');
  assert.match(responsive, /prefers-reduced-motion/);
  assert.match(responsive, /@media \(max-width: 760px\)[\s\S]*?\.search-wrap \{ flex: 0 0 auto; width: 100%; min-height: 44px; \}/);
  assert.match(responsive, /@media \(max-width: 540px\)[\s\S]*?\.panel-heading \{[^}]*padding: 19px 15px 10px;/);
  assert.match(responsive, /\.ranking-controls \{ padding: 8px 14px 7px; \}/);
  assert.match(responsive, /\.ranking-overview \{ padding: 2px 14px 14px; \}/);
});

test('as posições são recalculadas no navegador de acordo com o critério escolhido', () => {
  const source = read(WEBSITE, 'assets/js/ranking/ranking-format.js');
  const context = { window: {} };
  vm.runInNewContext(source, context);
  const sortRanking = context.window.TicoRankingFormat.sortRanking;
  const fixtures = [
    { nome: 'filipe', xp: 1434, gold: 8913549, mensagens: 915, posicao: 1 },
    { nome: 'Felipe', xp: 572, gold: 43686, mensagens: 18986, posicao: 2 },
    { nome: 'Gabriel', xp: 296, gold: 69056179, mensagens: 1083, posicao: 3 },
    { nome: 'Brendo', xp: 240, gold: 0, mensagens: 52, posicao: 4 },
  ];

  const byXp = sortRanking(fixtures, 'xp');
  const byGold = sortRanking(fixtures, 'gold');
  const byMessages = sortRanking(fixtures, 'mensagens');

  assert.deepEqual(Array.from(byXp, user => user.nome), ['filipe', 'Felipe', 'Gabriel', 'Brendo']);
  assert.deepEqual(Array.from(byGold, user => user.nome), ['Gabriel', 'filipe', 'Felipe', 'Brendo']);
  assert.deepEqual(Array.from(byMessages, user => user.nome), ['Felipe', 'Gabriel', 'filipe', 'Brendo']);
  assert.deepEqual(Array.from(byGold, user => user.posicao), [1, 2, 3, 4]);
  assert.deepEqual(Array.from(byMessages, user => user.posicao), [1, 2, 3, 4]);
  assert.equal(fixtures[0].posicao, 1, 'a lista recebida da API não deve ser mutada');
});

test('Ranking consulta o backend por critério, cancela respostas antigas e mantém pesquisa local', () => {
  const html = read(WEBSITE, 'index.html');
  const controller = read(WEBSITE, 'assets/js/pages/ranking.js');
  const view = read(WEBSITE, 'assets/js/ranking/ranking-view.js');
  assert.match(controller, /sort: state\.sortBy/);
  assert.match(controller, /F\.sortRanking\(data\.ranking, state\.sortBy\)/);
  assert.match(controller, /limit: String\(PAGE_LIMIT\)/);
  assert.match(controller, /new AbortController\(\)/);
  assert.match(controller, /requestSequence/);
  assert.match(controller, /\['xp', 'gold', 'mensagens'\]/);
  assert.match(controller, /load-more-global/);
  assert.match(controller, /clear-search/);
  assert.match(view, /user\?\.avatarAvailable !== true/);
  assert.match(view, /TicoProfileAvatar\?\.url\(profileId, user\?\.avatarVersion\)/);
  assert.match(view, /ranking-avatar-image/);
  assert.doesNotMatch(view, /ranking-avatar-image[\s\S]{0,180}?loading="lazy" decoding="async" hidden/);
  assert.match(view, /bindAvatarImages/);
  assert.ok(html.includes('assets/js/core/profile-avatar.js'));
  assert.match(view, /telefoneOculto/);
  assert.match(view, /xpProgresso/);
  assert.match(view, /aria-hidden/);
  assert.match(view, /aria-valuenow/);
  assert.match(view, /Pratas/);
  assert.match(view, /textContent/);

  const dialog = read(WEBSITE, 'assets/css/pages/ranking-dialog.css');
  for (const selector of [
    '.participant-profile-head',
    '.participant-rank',
    '.participant-contact',
    '.participant-performance',
    '.participant-xp-panel',
  ]) assert.ok(html.includes(selector.slice(1)) || dialog.includes(selector),
    selector + ' deve fazer parte do novo perfil');
  assert.match(html, /ESTATÍSTICAS GERAIS/);
  assert.match(html, /Saldo em Prata/);
  assert.match(html, /Fechar perfil/);
  assert.match(dialog, /@media \(max-width: 540px\)/);

  const avatarStyles = read(WEBSITE, 'assets/css/pages/ranking-avatar.css');
  assert.match(avatarStyles, /object-fit: cover/);
  assert.match(avatarStyles, /ranking-avatar-fallback/);
});

test('Ranking possui rota, serviço e utilitário próprios no backend', () => {
  const api = read(API, 'src/routes/api.js');
  const route = read(API, 'src/routes/ranking.js');
  const service = read(API, 'src/services/ranking-service.js');
  const publicUser = read(API, 'src/utils/public-user.js');

  assert.ok(api.indexOf("router.use(require('../utils/cors').corsMiddleware)") < api.indexOf("router.use(require('./ranking'))"),
    'o endpoint de ranking deve permanecer atrás do middleware CORS');
  assert.match(api, /require\('\.\.\/utils\/public-user'\)/);
  assert.match(route, /router\.get\('\/user\/ranking'/);
  assert.match(route, /SORT_FIELDS\.includes\(sortBy\)/);
  assert.match(route, /validarLimite/);
  assert.match(service, /resolveIdentityMappings/);
  assert.match(service, /CarteiraGrupo\.levelFromXp/);
  assert.match(service, /rankingCompleto\.sort/);
  assert.match(service, /gold/);
  assert.match(service, /mensagens/);
  assert.match(publicUser, /mostrarTelefonePublico/);

  for (const [name, source] of [
    ['route', route],
    ['service', service],
    ['public-user', publicUser],
  ]) {
    assert.ok(lines(source) <= 400, name + ' deve permanecer abaixo de 400 linhas');
    assert.doesNotThrow(() => new Function(source.replace(/^'use strict';/, '')), name);
  }
});

test('o sprite contém todos os ícones usados pelo novo Ranking', () => {
  const html = read(WEBSITE, 'index.html');
  const sprite = read(WEBSITE, 'assets/icons/tico.svg');
  const used = [...html.matchAll(/tico\.svg#([a-z0-9-]+)/g)].map(match => match[1]);
  for (const id of new Set(used)) {
    assert.match(sprite, new RegExp('<symbol id="' + id + '"'), 'ícone SVG ausente: ' + id);
  }
});

test('busca local aceita nome e @usuário sem consultar identificadores privados',()=>{
  const context={window:{}};vm.runInNewContext(read(WEBSITE,'assets/js/ranking/ranking-format.js'),context);
  const f=context.window.TicoRankingFormat.matchesParticipant;
  const user={nome:'João da Silva',username:'joao_test',telefone:'5511999999999',idWhatsApp:'123@lid'};
  assert.equal(f(user,'joao'),true);assert.equal(f(user,'@joao_test'),true);assert.equal(f(user,'5511999999999'),false);assert.equal(f(user,'123@lid'),false);
  assert.match(read(WEBSITE,'assets/js/ranking/ranking-view.js'),/user\.telefoneOculto \? ''/);
});
test('classificação e busca compartilham a identidade sem recolorir outras páginas',()=>{
  const ranking=read(WEBSITE,'index.html'),search=read(WEBSITE,'buscar.html'),css=read(WEBSITE,'assets/css/pages/community.css');
  for(const html of [ranking,search])assert.match(html,/community\.css\?v=20261228-lote3/);
  assert.match(ranking,/id="ranking-search-hint"/);
  assert.match(search,/id="profile-search-retry"/);
  assert.ok(search.indexOf('id="profile-search-input"')>search.indexOf('id="social-updates-people"'));
  assert.match(css,/\.community-ranking/);assert.match(css,/\.community-search/);
  assert.doesNotMatch(read(WEBSITE,'perfil.html'),/community\.css/);
});
test('controller revoga resposta anterior mesmo quando o novo critério está em cache',()=>{
  const controller=read(WEBSITE,'assets/js/pages/ranking.js');
  const start=controller.indexOf('async function loadRanking');
  assert.ok(controller.indexOf('++requestSequence',start)<controller.indexOf('cached.age <= RANKING_CACHE_FRESH_MS',start));
  assert.match(controller,/state\.loadedSort !== sortBy/);
  const search=read(WEBSITE,'assets/js/pages/profile-search.js');
  const s=search.indexOf('async function searchProfiles');
  assert.ok(search.indexOf('++requestSequence',s)<search.indexOf('cached.age <= 30',s));
  assert.match(search,/retry\.addEventListener/);
});
