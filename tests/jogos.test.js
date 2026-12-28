'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const BOT_REPO = process.env.TICO_BOT_REPO_PATH
  ? path.resolve(process.env.TICO_BOT_REPO_PATH)
  : path.resolve(ROOT, '..', '..', 'Bots', 'Tico-Bot');
const pages = {
  slots: path.join(WEBSITE, 'Jogos', 'slots.html'),
  corrida: path.join(WEBSITE, 'Jogos', 'corrida.html'),
};

function readPage(name) {
  return fs.readFileSync(pages[name], 'utf8');
}

function inlineScript(html) {
  const match = html.match(/<script\b[^>]*src="([^"]*assets\/js\/games\/(?:casino|racing)\.js)(?:\?[^"]*)?"[^>]*>/i);
  assert.ok(match, 'página deve carregar o seu módulo JavaScript externo');
  const scriptPath = path.resolve(WEBSITE, 'Jogos', match[1]);
  return fs.readFileSync(scriptPath, 'utf8');
}

function extractFunction(script, functionName) {
  const marker = `function ${functionName}(`;
  const start = script.indexOf(marker);
  assert.notEqual(start, -1, `função ${functionName} deve existir`);
  const bodyStart = script.indexOf('{', start);
  let depth = 0;
  for (let i = bodyStart; i < script.length; i++) {
    if (script[i] === '{') depth++;
    else if (script[i] === '}' && --depth === 0) return script.slice(start, i + 1);
  }
  throw new Error(`função ${functionName} não foi fechada`);
}

test('os módulos externos de Cassino e Corrida têm sintaxe válida', () => {
  for (const [name, file] of Object.entries(pages)) {
    assert.doesNotThrow(() => new Function(inlineScript(readPage(name))), name);
  }
});

test('o título Slots Tico permanece legível após os estilos globais de tema', () => {
  const casinoCss = fs.readFileSync(path.join(WEBSITE, 'assets/css/pages/casino.css'), 'utf8');
  assert.match(readPage('slots'), /<h2 class="slot-title">[\s\S]*?Slots Tico<\/h2>/);
  assert.match(casinoCss, /body \.slot-machine \.slot-title \{[\s\S]*?color: #ffffff !important;[\s\S]*?background: none !important;[\s\S]*?-webkit-text-fill-color: #ffffff !important;/);
});

test('minijogos só exibem o seletor de grupo quando há mais de uma carteira', () => {
  const games = [
    {
      page: 'slots.html',
      script: 'assets/js/games/casino.js',
      picker: 'group-picker-fields',
      empty: 'group-selector-empty',
      single: /grupos\.length === 1[\s\S]*?selectedIndex = 1[\s\S]*?onGrupoChange\(\)/,
    },
    {
      page: 'corrida.html',
      script: 'assets/js/games/racing.js',
      picker: 'group-picker-fields',
      empty: 'group-selector-empty',
      single: /grupos\.length === 1[\s\S]*?selectedIndex = 1[\s\S]*?onGrupoChange\(\)/,
    },
    {
      page: 'cara-ou-coroa.html',
      script: 'assets/js/games/coinflip.js',
      picker: 'coin-group-picker',
      empty: 'coin-no-groups',
      single: /picker\.hidden = grupos\.length <= 1[\s\S]*?selectedIndex = indexPending >= 0 \? indexPending \+ 1 : 1[\s\S]*?await mudarGrupo\(\)/,
    },
    {
      page: 'minas.html',
      script: 'assets/js/games/minas.js',
      picker: 'minas-group-picker',
      empty: 'minas-no-groups',
      single: /picker\.hidden = grupos\.length <= 1[\s\S]*?selectedIndex = 1[\s\S]*?await mudarGrupo\(\)/,
    },
  ];

  for (const game of games) {
    const html = fs.readFileSync(path.join(WEBSITE, 'Jogos', game.page), 'utf8');
    const script = fs.readFileSync(path.join(WEBSITE, game.script), 'utf8');
    assert.match(html, new RegExp('id="' + game.picker + '"'), game.page + ' deve identificar o seletor');
    assert.match(html, new RegExp('id="' + game.empty + '"'), game.page + ' deve tratar a ausência de grupos');
    assert.match(script, /picker\.hidden = grupos\.length <= 1/,
      game.page + ' deve esconder a escolha quando há zero ou um grupo');
    assert.match(script, game.single, game.page + ' deve selecionar e ativar automaticamente a carteira única');
  }

  const casino = fs.readFileSync(path.join(WEBSITE, 'assets/js/games/casino.js'), 'utf8');
  const racing = fs.readFileSync(path.join(WEBSITE, 'assets/js/games/racing.js'), 'utf8');
  assert.match(casino, /picker\.hidden = grupos\.length <= 1/);
  assert.match(racing, /picker\.hidden = grupos\.length <= 1/);
});

test('a tabela de prêmios começa escondida e o botão alterna sua visibilidade', () => {
  const html = readPage('slots');
  assert.match(html, /<button[\s\S]*?id="btn-toggle-paytable"[\s\S]*?aria-expanded="false"[\s\S]*?>[\s\S]*?Mostrar tabela de prêmios[\s\S]*?<\/button>/);
  assert.match(html, /<div class="paytable-card" id="paytable" style="display:none">/);
  const script = inlineScript(html);
  const fn = extractFunction(script, 'setPaytableVisibility');
  const paytable = { style: { display: 'none' } };
  const button = { innerHTML: '', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
  const getElement = id => id === 'paytable' ? paytable : id === 'btn-toggle-paytable' ? button : null;
  const ticoIcons = { svg: name => '<svg data-icon="' + name + '"></svg>' };
  const setVisibility = new Function('$', 'TicoIcons', fn + '; return setPaytableVisibility;')(getElement, ticoIcons);

  setVisibility(true);
  assert.equal(paytable.style.display, 'block');
  assert.equal(button.attributes['aria-expanded'], 'true');
  assert.equal(button.innerHTML, 'Ocultar tabela de prêmios <svg data-icon="chevron-down"></svg>');

  setVisibility(false);
  assert.equal(paytable.style.display, 'none');
  assert.equal(button.attributes['aria-expanded'], 'false');
  assert.equal(button.innerHTML, '<svg data-icon="trophy"></svg> Mostrar tabela de prêmios <svg data-icon="chevron-down"></svg>');
});

test('a tabela de odds da Corrida começa escondida e pode ser alternada pelo botão', () => {
  const html = readPage('corrida');
  assert.match(html, /<button[\s\S]*?id="btn-toggle-odds"[\s\S]*?aria-expanded="false"[\s\S]*?>[\s\S]*?Mostrar tabela de odds[\s\S]*?<\/button>/);
  assert.match(html, /<div class="odds-card" id="odds-card" style="display:none">/);
  const script = inlineScript(html);
  const fn = extractFunction(script, 'setOddsVisibility');
  const oddsCard = { style: { display: 'none' } };
  const button = { innerHTML: '', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
  const getElement = id => id === 'odds-card' ? oddsCard : id === 'btn-toggle-odds' ? button : null;
  const ticoIcons = { svg: name => '<svg data-icon="' + name + '"></svg>' };
  const setVisibility = new Function('$', 'TicoIcons', fn + '; return setOddsVisibility;')(getElement, ticoIcons);

  setVisibility(true);
  assert.equal(oddsCard.style.display, 'block');
  assert.equal(button.attributes['aria-expanded'], 'true');
  assert.equal(button.innerHTML, 'Ocultar tabela de odds <svg data-icon="chevron-down"></svg>');

  setVisibility(false);
  assert.equal(oddsCard.style.display, 'none');
  assert.equal(button.attributes['aria-expanded'], 'false');
  assert.equal(button.innerHTML, '<svg data-icon="chart-column"></svg> Mostrar tabela de odds <svg data-icon="chevron-down"></svg>');
  assert.doesNotMatch(script, /\$\('odds-card'\)\.style\.display\s*=\s*show\s*\?\s*'block'\s*:\s*'none'/);
});

test('o design system partilhado e as folhas das páginas estão organizados', () => {
  assert.ok(fs.existsSync(path.join(WEBSITE, 'assets/css/shared/design-system.css')));
  assert.ok(fs.existsSync(path.join(WEBSITE, 'assets/css/pages/casino.css')));
  assert.ok(fs.existsSync(path.join(WEBSITE, 'assets/css/pages/racing.css')));
  assert.ok(fs.existsSync(path.join(WEBSITE, 'assets/css/pages/game-lobby.css')));
  assert.equal(fs.existsSync(path.join(ROOT, 'site-enhancements.css')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'ios-glass.css')), false);
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.git' || entry.name === 'node_modules') return [];
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.name.endsWith('.html') ? [full] : [];
  });
  for (const file of walk(WEBSITE)) {
    const html = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /ios-glass\.css/i, `${path.relative(WEBSITE, file)} should not reference the old filename`);
    assert.match(html, /assets\/css\/shared\/design-system\.css/);
    for (const match of html.matchAll(/<link\b[^>]*href="([^"]*\.css)"[^>]*>/gi)) {
      assert.ok(fs.existsSync(match[1].startsWith('/') ? path.join(WEBSITE, match[1].slice(1)) : path.resolve(path.dirname(file), match[1])), `stylesheet path in ${path.relative(WEBSITE, file)} should exist`);
    }
  }
});

test('as quatro páginas de jogo têm retorno visível para a central de jogos', () => {
  for (const page of ['slots.html', 'corrida.html', 'minas.html', 'cara-ou-coroa.html']) {
    const html = fs.readFileSync(path.join(WEBSITE, 'Jogos', page), 'utf8');
    assert.match(html, /<a class="tico-page-back" href="cassino\.html" aria-label="Voltar à central de jogos">/,
      `${page} deve oferecer retorno previsível à central de jogos`);
    assert.match(html, /class="tico-page-back__icon"/, `${page} deve exibir o ícone de retorno`);
  }

  const sharedCss = fs.readFileSync(path.join(WEBSITE, 'assets/css/shared/games-theme.css'), 'utf8');
  assert.match(sharedCss, /\.tico-page-back\s*\{[^}]*min-height:\s*44px/s);
  assert.match(sharedCss, /\.tico-page-back:focus-visible/);
});

test('os dois jogos aceitam apenas apostas inteiras positivas no parser do navegador', () => {
  for (const name of Object.keys(pages)) {
    const script = inlineScript(readPage(name));
    const fn = extractFunction(script, 'parseApostaInput');
    let currentValue;
    const parseInput = new Function('$', `${fn}; return parseApostaInput;`)(() => ({ get value() { return currentValue; } }));
    for (const [value, expected] of [
      ['10', 10], ['100000', 100000], ['10abc', null], ['10.5', null], ['-10', null], ['', null], ['1e2', null], ['9007199254740992', null],
    ]) {
      currentValue = value;
      assert.equal(parseInput(), expected, `${name}: entrada ${JSON.stringify(value)}`);
    }
  }
});

test('nomes de grupo são escapados antes de entrar no HTML', () => {
  for (const name of Object.keys(pages)) {
    const script = inlineScript(readPage(name));
    const fn = extractFunction(script, 'escapeHtml');
    const escape = new Function(`${fn}; return escapeHtml;`)();
    assert.equal(escape(`Grupo <script>"x" & 'y'</script>`), 'Grupo &lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;');
  }
});

test('odds e probabilidades exibidas na Corrida estão no conjunto esperado', () => {
  const corrida = inlineScript(readPage('corrida'));
  const expected = [
    { odds: 3.70, velocidade: 9 }, { odds: 4.16, velocidade: 8 },
    { odds: 4.76, velocidade: 7 }, { odds: 5.55, velocidade: 6 },
    { odds: 6.66, velocidade: 5 }, { odds: 16.65, velocidade: 2 },
  ];
  const uiMatch = corrida.match(/const BICHOS = \[([\s\S]*?)\];/);
  assert.ok(uiMatch, 'a lista de bichos do site deve existir');
  const actual = [...uiMatch[1].matchAll(/odds:\s*([\d.]+),\s*velocidade:\s*(\d+)/g)]
    .map(m => ({ odds: Number(m[1]), velocidade: Number(m[2]) }));
  assert.deepEqual(actual, expected);
  const totalPeso = actual.reduce((sum, bicho) => sum + bicho.velocidade, 0);
  for (const bicho of actual) {
    assert.ok(Math.abs((bicho.velocidade / totalPeso) * bicho.odds - 0.9) < 0.002);
  }
});

test('a página Cassino funciona como central de seleção entre os quatro jogos', () => {
  const lobby = fs.readFileSync(path.join(WEBSITE, 'Jogos', 'cassino.html'), 'utf8');
  const script = fs.readFileSync(path.join(WEBSITE, 'assets/js/pages/game-lobby.js'), 'utf8');
  const lobbyCss = fs.readFileSync(path.join(WEBSITE, 'assets/css/pages/game-lobby.css'), 'utf8');
  assert.match(lobby, /class="casino-hero"/);
  assert.match(lobby, /CENTRAL DE JOGOS · TICO BOT/);
  assert.match(lobby, /class="casino-hero-mark"/);
  assert.match(lobbyCss, /\.casino-hero\s*\{[^}]*display:\s*flex/s);
  assert.match(lobbyCss, /\.casino-hero\s*\{[^}]*justify-content:\s*space-between/s);
  assert.match(lobbyCss, /\.casino-hero-copy h1\s*\{[^}]*font:\s*700 clamp\(42px, 7vw, 66px\)/s);
  assert.match(lobbyCss, /\.casino-hero-mark\s*\{[^}]*width:\s*164px/s);
  assert.match(lobbyCss, /\.lobby-heading\s*\{[^}]*justify-content:\s*space-between/s);
  assert.match(lobbyCss, /\.game-grid\s*\{[^}]*grid-auto-rows:\s*minmax\(360px, 1fr\)/s);
  assert.match(lobbyCss, /\.game-card\s*\{[^}]*grid-template-rows:\s*auto 124px 1fr auto/s);
  assert.match(lobbyCss, /\.game-card-content p\s*\{[^}]*min-height:\s*62px/s);
  assert.match(lobby, /04 JOGOS/);
  assert.match(lobby, /tico\.svg#info/);
  assert.match(lobby, /href="slots\.html" data-game-link/);
  assert.match(lobby, /href="corrida\.html" data-game-link/);
  assert.match(lobby, /href="minas\.html" data-game-link/);
  assert.match(lobby, /href="cara-ou-coroa\.html" data-game-link/);
  assert.match(lobby, /04 JOGOS/);
  assert.match(lobby, /Corrida de Bichos/);
  assert.match(lobby, /Minas Tico/);
  assert.match(lobby, /Cara ou Coroa/);
  assert.match(lobby, /tico\.svg#minefield/);
  assert.match(lobby, /tico\.svg#coin/);
  assert.match(lobby, /Todos os jogos em um só lugar/);
  assert.doesNotThrow(() => new Function(script));
  assert.match(script, /searchParams\.set\('token', token\)/);
  assert.match(fs.readFileSync(path.join(WEBSITE, 'Jogos', 'slots.html'), 'utf8'), /assets\/js\/games\/casino\.js/);
});

test('Minas Tico tem página independente, módulo externo e controles do tabuleiro', () => {
  const html = fs.readFileSync(path.join(WEBSITE, 'Jogos', 'minas.html'), 'utf8');
  const script = fs.readFileSync(path.join(WEBSITE, 'assets/js/games/minas.js'), 'utf8');
  const css = fs.readFileSync(path.join(WEBSITE, 'assets/css/pages/minas.css'), 'utf8');
  assert.match(html, /assets\/css\/pages\/minas\.css/);
  assert.match(html, /assets\/js\/games\/minas\.js/);
  assert.match(html, /id="minas-board"/);
  assert.match(html, /id="grupo-select"/);
  assert.match(html, /id="btn-cashout"/);
  assert.match(html, /href="cassino\.html"/);
  assert.doesNotThrow(() => new Function(script));
  assert.match(script, /\/minas\/iniciar/);
  assert.match(script, /\/minas\/ativa/);
  assert.match(script, /\/minas\/.*\/abrir/);
  assert.match(script, /\/minas\/.*\/sacar/);
  assert.match(script, /\/games\/wallet\//);
  assert.match(script, /crypto\.randomUUID/);
  assert.match(css, /grid-template-columns:\s*repeat\(5/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(script, /!minas|router\.js/);
});

test('Cara ou Coroa tem página própria, animação, validações e integração segura com a API do Tico', () => {
  const html = fs.readFileSync(path.join(WEBSITE, 'Jogos', 'cara-ou-coroa.html'), 'utf8');
  const script = fs.readFileSync(path.join(WEBSITE, 'assets/js/games/coinflip.js'), 'utf8');
  const interfaceScript = fs.readFileSync(path.join(WEBSITE, 'assets/js/games/coinflip-interface.js'), 'utf8');
  const css = fs.readFileSync(path.join(WEBSITE, 'assets/css/pages/coinflip.css'), 'utf8');
  const api = fs.readFileSync(path.join(BOT_REPO, 'src', 'routes', 'api', 'jogos.js'), 'utf8');
  const model = fs.readFileSync(path.join(BOT_REPO, 'src', 'models', 'games', 'JogoRequest.js'), 'utf8');

  assert.match(html, /assets\/css\/pages\/coinflip\.css/);
  assert.match(html, /assets\/js\/games\/coinflip-interface\.js/);
  assert.match(html, /assets\/js\/games\/coinflip\.js/);
  assert.ok(html.indexOf('coinflip-interface.js') < html.indexOf('coinflip.js'), 'o módulo de interface deve carregar antes da lógica de apostas');
  assert.match(html, /id="coin-session-stats"/);
  assert.match(html, /id="coin-history-card"/);
  assert.match(html, /id="coin-rules"/);
  assert.doesNotThrow(() => new Function(interfaceScript));
  assert.match(interfaceScript, /recordResult/);
  assert.match(html, /id="coin-3d"/);
  assert.match(html, /id="grupo-select"/);
  assert.match(html, /id="btn-play"/);
  assert.match(html, /data-side="0"/);
  assert.match(html, /data-side="1"/);
  assert.match(html, /Prêmio total[\s\S]*?2,00x/);
  assert.doesNotThrow(() => new Function(script));

  const fn = extractFunction(script, 'parseAposta');
  let value;
  const parse = new Function('$', fn + '; return parseAposta;')(() => ({ value }));
  for (const [input, expected] of [
    ['10', 10], ['100000', 100000], ['10abc', null],
    ['10.5', null], ['-10', null], ['', null], ['1e2', null],
    ['9007199254740992', null],
  ]) {
    value = input;
    assert.equal(parse(), expected, 'entrada ' + JSON.stringify(input));
  }

  assert.match(script, /\/cassino\/cara-ou-coroa/);
  assert.match(script, /\/games\/request\//);
  assert.match(script, /\/games\/wallet\//);
  assert.match(script, /crypto\.randomUUID/);
  assert.match(script, /sessionStorage\.setItem/);
  assert.match(api, /router\.post\('\/cassino\/cara-ou-coroa'/);
  assert.match(api, /crypto\.randomInt\(2\)/);
  assert.match(api, /const premio = ganhou \? valorAposta \* 2 : 0/);
  assert.match(model, /'coinflip'/);
  assert.match(css, /@keyframes coin-toss/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('as faces de Cara ou Coroa aparecem corretamente em 3D e têm cores próprias', () => {
  const css = fs.readFileSync(path.join(WEBSITE, 'assets/css/pages/coinflip.css'), 'utf8');
  const script = fs.readFileSync(path.join(WEBSITE, 'assets/js/games/coinflip.js'), 'utf8');
  const coinRule = css.split('.coin-3d {')[1]?.split('}')[0] || '';
  const caraFace = css.split('.coin-face--cara {')[1]?.split('}')[0] || '';
  const coroaFace = css.split('.coin-face--coroa {')[1]?.split('}')[0] || '';

  assert.ok(coinRule.includes('transform-style: preserve-3d'));
  assert.ok(!coinRule.includes('filter:'), 'filtros no contêiner achatam as faces 3D');
  assert.ok(caraFace.includes('linear-gradient'), 'Cara deve ter sua própria cor');
  assert.ok(coroaFace.includes('linear-gradient'), 'Coroa deve ter sua própria cor');
  assert.ok(css.includes('.coin-3d.is-cara::before'));
  assert.ok(css.includes('.coin-3d.is-coroa::before'));
  assert.ok(script.includes("face === 1 ? 'is-coroa' : 'is-cara'"));
  assert.ok(script.includes('resultadoIdx === 1 ? 1 : 0'));
});

test('os atalhos antigos direcionam para as versões dos jogos integradas à API', () => {
  const cassino = fs.readFileSync(path.join(WEBSITE, 'cassino.html'), 'utf8');
  const corrida = fs.readFileSync(path.join(WEBSITE, 'corrida.html'), 'utf8');
  const index = fs.readFileSync(path.join(WEBSITE, 'index.html'), 'utf8');
  assert.match(cassino, /http-equiv="refresh" content="0; url=Jogos\/cassino\.html"/);
  assert.match(corrida, /http-equiv="refresh" content="0; url=Jogos\/corrida\.html"/);
  assert.match(fs.readFileSync(path.join(WEBSITE, 'assets/js/pages/casino-redirect.js'), 'utf8'), /window\.location\.replace\('Jogos\/cassino\.html'/);
  assert.match(fs.readFileSync(path.join(WEBSITE, 'assets/js/pages/racing-redirect.js'), 'utf8'), /window\.location\.replace\('Jogos\/corrida\.html'/);
  assert.match(index, /href="Jogos\/cassino\.html"/);
  assert.match(fs.readFileSync(path.join(WEBSITE, 'Jogos', 'cassino.html'), 'utf8'), /href="corrida\.html" data-game-link/);
});


test('uma rodada sem confirmação reutiliza o mesmo ID e bloqueia uma aposta diferente', () => {
  const script = inlineScript(readPage('slots'));
  const prepareFn = extractFunction(script, 'prepararRequestId');
  const clearFn = extractFunction(script, 'limparRequestId');
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
  let sequence = 0;
  const fakeCrypto = { randomUUID: () => `test-uuid-${++sequence}` };
  const helpers = new Function('sessionStorage', 'globalThis', 'crypto', `${prepareFn}; ${clearFn}; return { prepararRequestId, limparRequestId };`)(storage, { crypto: fakeCrypto }, fakeCrypto);
  const payload = { idGrupo: 'grupo@g.us', aposta: 10 };
  const first = helpers.prepararRequestId('slots', payload);
  assert.equal(first, 'test-uuid-1');
  assert.equal(helpers.prepararRequestId('slots', payload), first);
  assert.equal(helpers.prepararRequestId('slots', { idGrupo: 'grupo@g.us', aposta: 20 }), null);
  helpers.limparRequestId('slots', first);
  assert.equal(helpers.prepararRequestId('slots', { idGrupo: 'grupo@g.us', aposta: 20 }), 'test-uuid-2');

  const failingStorage = {
    getItem() { return null; },
    setItem() { throw new Error('storage disabled'); },
    removeItem() {},
  };
  const safeHelpers = new Function('sessionStorage', 'globalThis', 'crypto', `${prepareFn}; return prepararRequestId;`)(failingStorage, { crypto: fakeCrypto }, fakeCrypto);
  assert.equal(safeHelpers('slots', payload), null, 'sem persistência do ID não deve enviar uma aposta insegura');
});
