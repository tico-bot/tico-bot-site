'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const html = fs.readFileSync(path.join(WEBSITE, 'ppp.html'), 'utf8');
const read = relative => fs.readFileSync(path.join(WEBSITE, relative), 'utf8');

test('a página PPP apresenta as cinco áreas e os formulários de operação', () => {
  const responsive = read('assets/css/pages/ppp-sections.css');
  assert.match(responsive, /@media \(max-width: 680px\)[\s\S]*?\.ppp-topbar \.nav-inner \{[\s\S]*?display: flex;[\s\S]*?justify-content: space-between;/);
  assert.doesNotMatch(html, /<span class="tico-brand-context">COMUNIDADE<\/span>/);
  assert.match(responsive, /\.ppp-topbar \.tico-brand-group \{[\s\S]*?min-width: 0;/);
  assert.match(responsive, /\.ppp-topbar \.ppp-topbar-label \{[\s\S]*?margin-left: auto;[\s\S]*?white-space: nowrap;/);
  for (const view of ['overview', 'profile', 'discovery', 'matches', 'safety']) {
    assert.match(html, new RegExp('data-view-target="' + view + '"'));
    assert.match(html, new RegExp('data-view-panel="' + view + '"'));
  }
  for (const id of [
    'ppp-create-form', 'ppp-edit-form', 'ppp-discovery-load',
    'ppp-match-list', 'ppp-block-form', 'ppp-report-form',
  ]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /assets\/js\/ppp\/ppp-render\.js/);
  assert.match(html, /ppp-live\.css/);
  assert.match(html, /noindex, nofollow/);
  assert.doesNotMatch(html, /id="ppp-create-group"|id="ppp-discovery-profile"|Grupo de origem|groupId/);
  assert.match(html, /<span class="ppp-section-kicker">PERFIL<\/span>/);
  assert.doesNotMatch(html, /API protegida|Validando sessão|Verificando sessão|ppp-session-status/);
  assert.doesNotMatch(read('assets/js/pages/ppp.js'), /!status\s*\|\|/);
  for (const id of [
    'ppp-create-bio', 'ppp-create-sex', 'ppp-create-gender',
    'ppp-create-gender-other', 'ppp-create-preference',
    'ppp-create-age-min', 'ppp-create-age-max', 'ppp-create-orientation',
    'ppp-create-contact', 'ppp-create-photo-type', 'ppp-create-photo-file',
    'ppp-edit-sex', 'ppp-edit-gender-other', 'ppp-edit-photo-type',
  ]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.ok(html.includes('assets/js/ppp/ppp-form.js?v=20261213-create-profile-field-prefix'));
  assert.match(html, /assets\/js\/core\/image-cropper\.js/);
  assert.match(html, /assets\/css\/shared\/image-cropper\.css/);
  assert.match(read('assets/js/pages/ppp.js'), /TicoImageCropper\.open\(collected\.photoFile\)/);
  assert.match(html, /id="ppp-discovery-screen"/);
  assert.match(html, /id="ppp-discovery-back"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /id="ppp-create-age"/);
  assert.match(html, /id="ppp-edit-age"/);
  assert.match(read('assets/js/ppp/ppp-form.js'), /return \$\('ppp-' \+ prefix \+ '-' \+ suffix\)/);
  const liveCss = read('assets/css/pages/ppp-live.css');
  assert.match(liveCss, /\.ppp-discovery-controls\s*\{[^}]*display:\s*grid/s);
  assert.match(liveCss, /\.ppp-discovery-controls\s*>\s*\.ppp-button\s*\{[^}]*justify-self:\s*end/s);
  assert.match(liveCss, /@media\s*\(max-width:\s*560px\)[\s\S]*\.ppp-discovery-controls\s*>\s*\.ppp-button\s*\{[^}]*width:\s*100%/);
});

test('a área pessoal apresenta a foto personalizada do perfil PPP ativo', () => {
  const renderSource = read('assets/js/ppp/ppp-render.js');
  const page = read('assets/js/pages/ppp.js');
  const css = read('assets/css/pages/ppp-sections.css');
  const elements = Object.fromEntries([
    'ppp-overview-profile', 'ppp-overview-groups', 'ppp-metric-profiles',
    'ppp-metric-groups', 'ppp-metric-matches', 'ppp-metric-safety', 'ppp-overview-status',
    'ppp-overview-group-status', 'ppp-overview-section', 'ppp-overview-title',
    'ppp-overview-privacy', 'ppp-overview-admin-label', 'ppp-metric-profile-label',
    'ppp-metric-profile-description', 'ppp-metric-reach-label', 'ppp-metric-reach-description',
    'ppp-metric-matches-label', 'ppp-metric-matches-description', 'ppp-metric-age-bands-label',
    'ppp-metric-age-bands-description',
  ].map(id => [id, { innerHTML: '', textContent: '' }]));
  const personalArea = {
    section: 'ÁREA PESSOAL', title: 'Seu espaço PPP', status: 'Perfil ativo',
    profile: {
      name: 'Felipe', age: 14, ageBand: '13-17', code: '3FFA01BD',
      photoType: 'custom', hasPhoto: true, type: 'Perfil',
      photoAlt: 'Foto PPP de Felipe',
      details: ['Sexo: Masculino', 'Gênero: Homem', 'Foto personalizada'],
    },
    privacyNote: 'Somente perfis associados à sua identidade autenticada.',
    actionLabel: 'Administrar perfil',
  };
  const stats = {
    profiles: 1, matches: 0, reach: 'Global', ageBands: ['13-17', '18+'],
    safety: { profileScope: 'global' },
    metrics: {
      profile: { label: 'Meu perfil', value: 1, description: 'Cadastro único por número de WhatsApp' },
      reach: { label: 'Alcance', value: 'Global', description: 'Um perfil em toda a Rede PPP' },
      matches: { label: 'Matches', value: 0, description: 'Conexões recíprocas' },
      ageBands: { label: 'Faixas etárias', value: '13–17 / 18+', description: 'Separação no servidor' },
    },
  };
  const window = {
    TICO_SPRITE_URL: '/assets/icons/tico.svg#',
    TicoInteligente: { getPPPStats: () => stats, getPPPPersonalArea: () => personalArea },
  };
  const document = { getElementById: id => elements[id] || null };

  vm.runInNewContext(renderSource, { window, document });
  window.TicoPPPRender.renderOverview({
    profiles: [{
      name: 'Felipe',
      age: 14,
      ageBand: '13-17',
      code: '3FFA01BD',
      photoType: 'custom',
      sex: 'masculino',
      gender: 'homem',
    }],
    matches: [],
  });

  const overview = elements['ppp-overview-profile'].innerHTML;
  assert.match(overview, /ppp-overview-avatar-image/);
  assert.match(overview, /data-profile-photo="3FFA01BD"/);
  assert.match(overview, /alt="Foto PPP de Felipe"/);
  assert.equal(elements['ppp-metric-profiles'].textContent, '1');
  assert.equal(elements['ppp-metric-groups'].textContent, 'Global');
  assert.equal(elements['ppp-metric-matches'].textContent, '0');
  assert.equal(elements['ppp-metric-safety'].textContent, '13–17 / 18+');
  assert.equal(elements['ppp-metric-profile-description'].textContent, 'Cadastro único por número de WhatsApp');
  assert.equal(elements['ppp-metric-reach-description'].textContent, 'Um perfil em toda a Rede PPP');
  assert.equal(elements['ppp-metric-matches-description'].textContent, 'Conexões recíprocas');
  assert.equal(elements['ppp-metric-age-bands-description'].textContent, 'Separação no servidor');
  assert.equal(elements['ppp-overview-privacy'].textContent, 'Somente perfis associados à sua identidade autenticada.');
  assert.match(page, /TicoInteligente\?\.loadPPPPhoto/);
  assert.match(page, /\['custom', 'whatsapp'\]\.includes\(profile\?\.photoType\)/);
  assert.match(page, /querySelectorAll\('img\[data-profile-photo=/);
  assert.match(css, /\.ppp-overview-avatar-image[\s\S]*object-fit:\s*cover/);
});

test('a descoberta usa uma tela dedicada e apresenta apenas um perfil por vez', () => {
  const render = read('assets/js/ppp/ppp-render.js');
  const ui = read('assets/js/ppp/ppp-ui.js');
  const page = read('assets/js/pages/ppp.js');
  assert.match(render, /const profile = state\.discovery\[0\]/);
  assert.doesNotMatch(render, /state\.discovery\.map/);
  assert.match(render, /function renderDiscoveryMessage/);
  assert.match(page, /if \(state\.discovery\.length\) await loadPhotoImages\(\[state\.discovery\[0\]\]\)/);
  assert.match(render, /data-ppp-choice="pega"/);
  assert.match(render, /data-ppp-choice="pensa"/);
  assert.match(render, /data-ppp-choice="passa"/);
  assert.match(ui, /function openDiscovery/);
  assert.match(ui, /function closeDiscovery/);
  assert.match(ui, /discoveryReturnFocus/);
  assert.match(ui, /removeAttribute\('inert'\)/);
  assert.match(ui, /aria/);
  assert.match(render, /data-discovery-retry/);
  assert.match(page, /data-discovery-retry/);
  assert.doesNotMatch(page, /notify\(error\.message, 'error'\);\s*render\.renderDiscoveryMessage/);
  assert.match(page, /state\.discovery = state\.discovery\.filter/);
  assert.match(page, /if \(result\.match\?\.confirmed\)[\s\S]*await window\.TicoPPPMatchCelebration\?\.show\?\.\(result\.match\.name\)/);
  assert.match(html, /id="ppp-match-celebration"/);
  assert.match(html, /id="ppp-create-contact"[\s\S]*?quando os dois perfis autorizarem/);
  assert.match(html, /id="ppp-edit-contact"[\s\S]*?quando os dois perfis autorizarem/);
  assert.doesNotMatch(html, /Permitir partilha do meu contacto com um Match adulto/);
  assert.match(render, /Conhecer perfil completo/);
  assert.match(html, /ppp-match-celebration\.js\?v=20261213-match-animation/);
  const css = read('assets/css/pages/ppp-live.css');
  assert.match(css, /\.ppp-match-celebration-card\s*\{[\s\S]*?background:\s*#0b0b0b/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.ppp-match-heart/);
  assert.match(css, /#ppp-discovery-screen:not\(\[hidden\]\)[\s\S]*position:\s*fixed !important/);
  assert.match(css, /background:\s*rgba\(5,\s*5,\s*5,\s*\.88\) !important/);
  assert.match(css, /backdrop-filter:\s*blur\(14px\)/);
  assert.match(css, /\.ppp-discovery-shell\s*\{[\s\S]*?background:\s*#0b0b0b !important/);
  assert.match(css, /ppp-discovery-open \.tico-floating-nav/);
});

test('a camada de estado usa a API principal local, token Bearer e endpoints PPP', async () => {
  const source = read('assets/js/ppp/ppp-state.js');
  const calls = [];
  const window = {
    TICO_API_MODE: 'local',
    TICO_API_BASE: 'http://127.0.0.1:3101/api',
    sessionStorage: { getItem: key => key === 'piro_jwt' ? 'test-session-token' : null },
    fetch: async (url, options) => {
      calls.push({ url, options });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
        blob: async () => new Blob(['photo'], { type: 'image/webp' }),
      };
    },
    dispatchEvent() {},
  };
  const sandbox = { window, CustomEvent: class CustomEvent {}, URL };
  vm.runInNewContext(source, sandbox, { filename: 'ppp-state.js' });

  const api = window.TicoPPPState;
  assert.equal(api.getSessionState(), 'stored');
  assert.equal(api.getApiBase(), 'http://127.0.0.1:3101/api');
  assert.equal(api.api.groups, undefined);
  await api.api.bootstrap();
  await api.api.createProfile({ nome: 'Teste', idade: 22 });
  await api.api.updateProfile('A1B2C3D4', { nome: 'Teste', idade: 22 });
  await api.api.uploadPhoto('A1B2C3D4', 'data:image/webp;base64,dGVzdGU=');
  const photo = await api.api.photo('A1B2C3D4');
  assert.equal(photo.type, 'image/webp');

  assert.equal(calls.length, 5);
  assert.equal(calls[0].url, 'http://127.0.0.1:3101/api/ppp');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-session-token');
  assert.equal(calls[1].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[1].options.body), { nome: 'Teste', idade: 22 });
  assert.equal(calls[2].options.method, 'PATCH');
  assert.ok(calls[3].url.endsWith('/ppp/profiles/A1B2C3D4/photo'));
  assert.equal(calls[3].options.method, 'POST');
  assert.ok(calls[4].url.endsWith('/ppp/profiles/A1B2C3D4/photo'));
  assert.equal(calls[4].options.method, 'GET');
  assert.equal(calls[4].options.headers.Authorization, 'Bearer test-session-token');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.targetAddressSpace, undefined, 'a configuração central, não o PPP, decide o espaço de rede');
});

test('o formulário monta os campos opcionais e mantém dados adultos condicionados à idade', () => {
  const source = read('assets/js/ppp/ppp-form.js');
  const values = {
    'ppp-create-name': { value: 'Alex' },
    'ppp-create-age': { value: '24' },
    'ppp-create-adult-fields': { hidden: true },
    'ppp-create-bio': { value: 'Cinema, música e leitura.' },
    'ppp-create-sex': { value: 'masculino' },
    'ppp-create-gender': { value: 'outro' },
    'ppp-create-gender-other': { value: 'Identidade própria' },
    'ppp-create-preference': { value: 'mulher' },
    'ppp-create-age-min': { value: '20' },
    'ppp-create-age-max': { value: '30' },
    'ppp-create-photo-type': { value: 'none' },
    'ppp-create-photo-file': { files: [] },
    'ppp-create-orientation': { value: 'bissexual' },
    'ppp-create-contact': { checked: true },
  };
  const window = {};
  const document = { getElementById: id => values[id] || null };
  vm.runInNewContext(source, { window, document });
  window.TicoPPPForm.syncAgeFields('create');
  assert.equal(values['ppp-create-adult-fields'].hidden, false);
  assert.equal(values['ppp-create-age-min'].min, '18');
  assert.equal(values['ppp-create-age-max'].max, '100');
  const result = window.TicoPPPForm.collect('create', { creating: true });
  assert.equal(result.body.bio, 'Cinema, música e leitura.');
  assert.equal(result.body.sexo, 'masculino');
  assert.equal(result.body.generoOutro, 'Identidade própria');
  assert.equal(result.body.idadeBuscaMin, 20);
  assert.equal(result.body.idadeBuscaMax, 30);
  assert.equal(result.body.orientacaoSexual, 'bissexual');
  assert.equal(result.body.permitirContato, true);
  assert.equal(result.body.fotoTipo, 'none');

  values['ppp-create-age'].value = '16';
  values['ppp-create-age-min'].value = '';
  values['ppp-create-age-max'].value = '';
  window.TicoPPPForm.syncAgeFields('create');
  assert.equal(values['ppp-create-adult-fields'].hidden, true);
  assert.equal(values['ppp-create-age-min'].min, '13');
  assert.equal(values['ppp-create-age-max'].max, '17');
  const minor = window.TicoPPPForm.collect('create', { creating: true }).body;
  assert.equal(Object.hasOwn(minor, 'orientacaoSexual'), false);
  assert.equal(minor.permitirContato, true);
  values['ppp-create-age-min'].value = '15';
  values['ppp-create-age-max'].value = '18';
  assert.throws(
    () => window.TicoPPPForm.collect('create', { creating: true }),
    /intervalo procurado/
  );
});

test('a criação PPP não quebra quando campos opcionais não estão montados', () => {
  const source = read('assets/js/ppp/ppp-form.js');
  const values = {
    'ppp-create-name': { value: 'Alex' },
    'ppp-create-age': { value: '24' },
    'ppp-create-adult-fields': { hidden: true },
  };
  const window = {};
  const document = { getElementById: id => values[id] || null };
  vm.runInNewContext(source, { window, document });

  const result = window.TicoPPPForm.collect('create', { creating: true });
  assert.equal(result.body.nome, 'Alex');
  assert.equal(result.body.idade, 24);
  assert.equal(result.body.bio, '');
  assert.equal(result.body.sexo, null);
  assert.equal(result.body.genero, null);
  assert.equal(result.body.preferenciaGenero, 'todos');
  assert.equal(result.body.fotoTipo, 'whatsapp');
  assert.equal(result.body.orientacaoSexual, null);
  assert.equal(result.body.permitirContato, false);

  values['ppp-create-age'].value = '16';
  const minor = window.TicoPPPForm.collect('create', { creating: true }).body;
  assert.equal(minor.idade, 16);
  assert.equal(minor.idadeBuscaMin, null);
  assert.equal(minor.idadeBuscaMax, null);
  assert.equal(Object.hasOwn(minor, 'orientacaoSexual'), false);
  assert.equal(minor.permitirContato, false);

  delete values['ppp-create-name'];
  assert.throws(
    () => window.TicoPPPForm.collect('create', { creating: true }),
    /campo do formulário não foi carregado \(name\)/
  );
});

test('o formulário do PPP aproveita os campos existentes no Tico e respeita as restrições etárias', () => {
  const form = read('assets/js/ppp/ppp-form.js');
  const page = read('assets/js/pages/ppp.js');
  const render = read('assets/js/ppp/ppp-render.js');
  assert.match(form, /sexo/);
  assert.match(form, /generoOutro/);
  assert.match(form, /preferenciaGenero/);
  assert.match(form, /idadeBuscaMin/);
  assert.match(form, /orientacaoSexual/);
  assert.match(form, /permitirContato/);
  assert.match(form, /imageToDataUrl/);
  assert.match(page, /TicoPPPForm\.collect/);
  assert.match(page, /state\.api\.uploadPhoto/);
  assert.match(render, /profile\.orientation/);
  assert.match(render, /profile\.photoType/);
});

test('o cadastro é universal e não depende de grupo selecionado', () => {
  assert.match(html, /Um perfil por número/);
  assert.match(html, /id="ppp-create-limit-notice"/);
  assert.doesNotMatch(html, /ppp-create-group|Grupo de origem/);
  const page = read('assets/js/pages/ppp.js');
  assert.doesNotMatch(page, /groupId|ppp-create-group|state\.api\.groups/);
  const render = read('assets/js/ppp/ppp-render.js');
  assert.match(render, /Perfil ativo/);
  assert.match(render, /createForm\.hidden = hasProfile/);
  assert.doesNotMatch(render, /perfil universal/i);
});

test('a página mantém os módulos organizados abaixo de 400 linhas', () => {
  const files = [
    'assets/js/ppp/ppp-state.js',
    'assets/js/ppp/ppp-ui.js',
    'assets/js/ppp/ppp-form.js',
    'assets/js/ppp/ppp-render.js',
    'assets/js/pages/ppp.js',
    'assets/css/pages/ppp.css',
    'assets/css/pages/ppp-sections.css',
    'assets/css/pages/ppp-live.css',
  ];
  for (const file of files) {
    const lines = read(file).split(/\r?\n/).length;
    assert.ok(lines < 400, file + ' contém ' + lines + ' linhas');
  }
});

test('os cartões escapam dados dinâmicos e não expõem identificadores privados', () => {
  const render = read('assets/js/ppp/ppp-render.js');
  assert.match(render, /escapeHtml/);
  assert.match(render, /profile\.name/);
  assert.match(render, /profile\.age/);
  assert.doesNotMatch(render, /profile\.userJid|profile\.identificadores|profile\.bloqueados|profile\.telefone/);
  const page = read('assets/js/pages/ppp.js');
  assert.match(page, /confirm\(/);
  assert.match(page, /state\.api\.contact/);
  assert.match(page, /state\.api\.action/);
  assert.match(page, /state\.api\.report/);
  assert.match(page, /state\.api\.block/);
});

test('Tico Inteligente pré-carrega e reutiliza os indicadores seguros do PPP', () => {
  const preloader = read('assets/js/core/tico-inteligente.js');
  const state = read('assets/js/ppp/ppp-state.js');
  const page = read('assets/js/pages/ppp.js');
  assert.match(preloader, /getJSON\('\/ppp', \{ force, base: socialApiBase\(\) \}\)/);
  assert.match(preloader, /cacheWrite\('ppp-summary', stats, pppCacheScope\(\)\)/);
  assert.match(preloader, /function getPPPPersonalArea\(/);
  assert.match(preloader, /function loadPPPPersonalArea\(/);
  assert.match(state, /TicoInteligente\?\.getJSON/);
  assert.match(page, /TicoInteligente\?\.getPPPStats\?\./);
  assert.match(page, /cachedPPP\.profiles/);
  assert.match(page, /cachedPPP\.matches/);
  assert.match(page, /cachedPPP\.ageBands\.join/);
  assert.match(page, /cachePPPStats\?\.\(/);
  const renderer = read('assets/js/ppp/ppp-render.js');
  assert.match(renderer, /TicoInteligente\?\.getPPPPersonalArea/);
  assert.match(renderer, /personalArea\.privacyNote/);
  assert.match(renderer, /personalArea\.actionLabel/);
});

test('a navegação continua acessível por teclado e com áreas de segurança', () => {
  const ui = read('assets/js/ppp/ppp-ui.js');
  assert.match(ui, /ArrowRight/);
  assert.match(ui, /ArrowLeft/);
  assert.match(ui, /aria-selected/);
  assert.match(ui, /Home/);
  assert.match(ui, /End/);
  const css = read('assets/css/pages/ppp-live.css');
  assert.match(css, /focus/);
  assert.match(css, /max-width:\s*560px/);
});
